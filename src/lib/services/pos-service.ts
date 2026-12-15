import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { isManager } from '@/lib/manager';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { maskGiftCardCode, redeemGiftCardInTx } from '@/lib/services/gift-card-service';
import { earnPointsInTx, redeemPointsInTx } from '@/lib/services/loyalty-service';
import { DEFAULT_LOYALTY_POLICY } from '@/lib/loyalty-policy';
import { customerGroupPrices, type GroupListPrice } from '@/lib/services/price-service';
import { Prisma, SaleStatus, MovementType, RegisterSessionStatus, PaymentType } from '@prisma/client';
import crypto from 'crypto';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';
import { einvoiceProvider } from '@/lib/einvoice';
import type { InvoiceCustomer } from '@/lib/einvoice/types';
import { assertInvoiceable, assertNoWaitingSale, assertSellableOnDevice, findActiveDevice, isBusinessBuyer, refuseEInvoiceUser } from '@/lib/services/fiscal-service';
import { NAMED_PERSON } from '@/lib/person-fields';

const DISCOUNT_APPROVAL_TTL_MS = 15 * 60 * 1000;

export interface PosItemInput {
  variantId: string;
  quantity: number;
  unitPrice?: number;
  discountAmount?: number;
  sourceLocationId?: string;
}

export interface PosPaymentInput {
  paymentType: PaymentType;
  amount: number;
  referenceNo?: string;
  referenceNote?: string;
}

export interface CompleteSaleInput {
  registerId: string;
  registerSessionId: string;
  items: PosItemInput[];
  payments: PosPaymentInput[];
  cartDiscount?: number;
  customerId?: string;
  notes?: string;
  idempotencyKey: string;
  /** Id of a MAX_DISCOUNT_OVERRIDE approval from the manager-override endpoint. */
  managerApprovalId?: string;
  /** The customer asked for an invoice: an e-Arşiv is issued before the money is recorded on the device. */
  invoice?: InvoiceCustomer;
  /** Saved on a register with a fiscal device without being sent to it; needs RETAIL_SALE_WITHOUT_DEVICE. */
  withoutDevice?: boolean;
  /** The number of the receipt or invoice written elsewhere for a sale saved without the device. */
  externalDocumentNo?: string;
}

const EXTERNAL_DOCUMENT_NO_MAX = 64;

export interface HoldSaleInput {
  registerId: string;
  registerSessionId?: string;
  items: PosItemInput[];
  cartDiscount?: number;
  notes?: string;
}

/**
 * The price lists of the customer's group, by variant: the till of `branchId` charges these instead of the
 * variant's own price. Empty without a customer or when the customer is in no group.
 */
async function customerListPrices(
  tx: Prisma.TransactionClient,
  tenantId: string,
  customerId: string | undefined,
  branchId: string | null,
  variantIds: string[]
): Promise<Map<string, GroupListPrice>> {
  if (!customerId) return new Map();
  // Checked against the tenant here: row level security does not check a sale's foreign key to its customer.
  const customer = await tx.customer.findFirst({
    where: { id: customerId, tenantId },
    select: { customerGroupId: true },
  });
  if (!customer) throw new AppError('Müşteri bulunamadı.', 404);
  if (!customer.customerGroupId) return new Map();
  // Sales are in lira: a list kept in another currency prices nothing at the till.
  return customerGroupPrices(tx, {
    tenantId,
    customerGroupId: customer.customerGroupId,
    branchId,
    variantIds,
    currency: 'TRY',
  });
}

function tillPrice(
  variant: { id: string; salePrice: Prisma.Decimal | null; product: { salePrice: Prisma.Decimal } },
  listPrices: Map<string, GroupListPrice>
) {
  const regularPrice = Number(variant.salePrice ?? variant.product.salePrice);
  const listPrice = listPrices.get(variant.id);
  return {
    unitPrice: listPrice?.price ?? regularPrice,
    regularPrice,
    priceListName: listPrice?.priceListName ?? null,
  };
}

/**
 * Product lookup for POS barcode scanner and fast product search, priced for the customer when one is given
 */
export async function lookupPosProduct(auth: AuthContext, query: string, registerId?: string, customerId?: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];

    let targetLocationId: string | undefined;
    let branchId: string | null = null;

    if (registerId) {
      const reg = await tx.cashRegister.findFirst({
        where: { id: registerId, tenantId: auth.tenantId },
      });
      if (reg) {
        targetLocationId = reg.defaultLocationId;
        branchId = reg.branchId;
      }
    }

    // 1. Exact Barcode Match
    const barcodeRecord = await tx.barcode.findFirst({
      where: { tenantId: auth.tenantId, code: cleanQuery },
      include: {
        variant: {
          include: {
            product: {
              include: { brand: true, category: true, images: true },
            },
            stockBalances: {
              include: { location: { include: { warehouse: true } } },
            },
          },
        },
      },
    });

    let variantsToProcess: any[] = [];

    if (barcodeRecord && barcodeRecord.variant && !barcodeRecord.variant.product.isDeleted) {
      variantsToProcess.push({ variant: barcodeRecord.variant, matchedBarcode: barcodeRecord.code });
    } else {
      // 2. Fallback: Search by SKU, variantSku, or product name
      const matchedVariants = await tx.productVariant.findMany({
        where: {
          tenantId: auth.tenantId,
          status: 'ACTIVE',
          product: { isDeleted: false },
          OR: [
            { variantSku: { contains: cleanQuery, mode: 'insensitive' } },
            { product: { name: { contains: cleanQuery, mode: 'insensitive' } } },
            { product: { mainSku: { contains: cleanQuery, mode: 'insensitive' } } },
            { barcodes: { some: { code: { contains: cleanQuery, mode: 'insensitive' } } } },
          ],
        },
        include: {
          product: {
            include: { brand: true, category: true, images: true },
          },
          barcodes: true,
          stockBalances: {
            include: { location: { include: { warehouse: true } } },
          },
        },
        take: 20,
      });

      variantsToProcess = matchedVariants.map((v) => ({
        variant: v,
        matchedBarcode: v.barcodes.find((b) => b.isPrimary)?.code || v.barcodes[0]?.code || v.variantSku,
      }));
    }

    const listPrices = await customerListPrices(
      tx,
      auth.tenantId,
      customerId,
      branchId,
      variantsToProcess.map(({ variant }) => variant.id)
    );

    return variantsToProcess.map(({ variant, matchedBarcode }) => {
      const product = variant.product;
      const purchasePrice = Number(variant.costPrice ?? product.purchasePrice);
      const vatRate = Number(product.vatRate);

      // Stock at default register location
      let activeLocationStock = 0;
      if (targetLocationId) {
        const bal = variant.stockBalances.find((b: any) => b.locationId === targetLocationId);
        if (bal) {
          activeLocationStock = Math.max(0, bal.quantity - bal.reservedQty);
        }
      }

      // Total available stock across sellable locations
      const totalAvailableStock = variant.stockBalances.reduce((sum: number, b: any) => {
        if (b.location?.isSellable && !b.location?.isQuarantine) {
          return sum + Math.max(0, b.quantity - b.reservedQty);
        }
        return sum;
      }, 0);

      const canViewCost = auth.permissions.includes('COST_VIEW') || auth.roles.includes('ADMIN');

      return {
        variantId: variant.id,
        productId: product.id,
        productName: product.name,
        brandName: product.brand?.name || '',
        categoryName: product.category?.name || '',
        mainSku: product.mainSku,
        variantSku: variant.variantSku,
        size: variant.size,
        color: variant.color,
        barcode: matchedBarcode,
        ...tillPrice(variant, listPrices),
        costPrice: canViewCost ? purchasePrice : null,
        vatRate,
        imageUrl: variant.imageUrl || product.mainImageUrl || product.images[0]?.url || null,
        activeLocationStock,
        totalAvailableStock,
      };
    });
  });
}

/**
 * Complete a Sale in a Single Atomic Transaction
 */
export async function completeSale(auth: AuthContext, input: CompleteSaleInput) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('Sepette en az bir ürün bulunmalıdır.');
  }

  if (!input.payments || input.payments.length === 0) {
    throw new AppError('Satış için en az bir ödeme yöntemi girilmelidir.');
  }

  if (!input.idempotencyKey) {
    throw new AppError('İşlem için Idempotency Key zorunludur.');
  }

  // Refused before anything is read or written, whatever the register is.
  if (input.withoutDevice !== undefined && typeof input.withoutDevice !== 'boolean') {
    throw new AppError('Yazar kasaya göndermeden kaydetme seçimi anlaşılmadı.');
  }
  const withoutDevice = input.withoutDevice === true;
  const externalDocumentNo = String(input.externalDocumentNo ?? '').trim() || null;
  if (withoutDevice) {
    if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_SALE_WITHOUT_DEVICE')) {
      throw new AppError("Satışı yazar kasaya göndermeden kaydetmek için 'RETAIL_SALE_WITHOUT_DEVICE' yetkisi gereklidir.", 403);
    }
    // The e-Arşiv collection goes through the device, so the two cannot be asked together.
    if (input.invoice) throw new AppError('Yazar kasaya göndermeden kaydedilen satışa e-Arşiv faturası kesilemez.');
    if (externalDocumentNo && externalDocumentNo.length > EXTERNAL_DOCUMENT_NO_MAX) {
      throw new AppError(`Belge no en çok ${EXTERNAL_DOCUMENT_NO_MAX} karakter olabilir.`);
    }
  } else if (externalDocumentNo) {
    throw new AppError('Belge no yalnız yazar kasaya göndermeden kaydedilen satışta girilir.');
  }

  // The flags join the hash only when set, so a retry of an ordinary sale keeps the hash it was stored with.
  const payloadHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        tenantId: auth.tenantId,
        items: input.items,
        payments: input.payments,
        invoice: input.invoice,
        ...(withoutDevice ? { withoutDevice, externalDocumentNo } : {}),
      })
    )
    .digest('hex');

  // Outside the transaction: the integrator can take longer than one may stay open.
  if (input.invoice) await refuseEInvoiceUser(input.invoice.taxNumber);

  return withTenantTransaction(auth.tenantId, async (tx) => {
    // 1. Permission Check
    const canCreateSale =
      auth.roles.includes('ADMIN') ||
      auth.permissions.includes('RETAIL_SALE_CREATE') ||
      auth.permissions.includes('SALE_CREATE');
    if (!canCreateSale) {
      throw new AppError("Satış yapmak için 'RETAIL_SALE_CREATE' yetkisi gereklidir.", 403);
    }

    // 2. Idempotency Check
    const existingSale = await tx.sale.findFirst({
      where: { tenantId: auth.tenantId, idempotencyKey: input.idempotencyKey },
      include: {
        items: true,
        payments: true,
        register: true,
        user: NAMED_PERSON,
        customer: { select: { firstName: true, lastName: true } },
      },
    });

    if (existingSale) {
      if (existingSale.payloadHash && existingSale.payloadHash !== payloadHash) {
        throw new AppError(
          `Sepet değişmiş. Önceki basış ${existingSale.saleNumber} numaralı satışı kaydetti; onu kontrol edin, sonra sepeti temizleyip yalnız kalan ürünleri satın.`,
          409,
          'IDEMPOTENCY_PAYLOAD_MISMATCH'
        );
      }
      return existingSale;
    }

    // 3. Register Session Verification
    const session = await tx.registerSession.findFirst({
      where: {
        id: input.registerSessionId,
        tenantId: auth.tenantId,
        registerId: input.registerId,
        status: RegisterSessionStatus.OPEN,
      },
      include: { register: true },
    });

    if (!session) {
      throw new AppError('Aktif ve açık bir kasa oturumu bulunamadı. Lütfen önce kasayı açın.');
    }

    const register = session.register;

    // 4. Item and Price Verification & Calculation
    let calculatedSubtotal = 0;
    let calculatedDiscountTotal = 0;
    let calculatedVatTotal = 0;

    const validatedItems: any[] = [];
    const stockMovementItemsCommand: any[] = [];

    const canOverridePrice =
      auth.roles.includes('ADMIN') || auth.permissions.includes('RETAIL_PRICE_OVERRIDE');
    const canDiscountLine =
      auth.roles.includes('ADMIN') || auth.permissions.includes('RETAIL_DISCOUNT_LINE');
    const canDiscountCart =
      auth.roles.includes('ADMIN') || auth.permissions.includes('RETAIL_DISCOUNT_CART');

    const listPrices = await customerListPrices(
      tx,
      auth.tenantId,
      input.customerId,
      register.branchId,
      input.items.map((i) => i.variantId)
    );

    for (const item of input.items) {
      if (item.quantity <= 0) {
        throw new AppError('Satış kalem miktarı 1 veya daha büyük olmalıdır.');
      }

      const variant = await tx.productVariant.findFirst({
        where: { id: item.variantId, tenantId: auth.tenantId },
        include: {
          product: true,
          barcodes: { where: { isPrimary: true }, take: 1 },
        },
      });

      if (!variant || variant.product.isDeleted) {
        throw new AppError(`Varyant (ID: ${item.variantId}) bulunamadı veya pasif.`);
      }

      // The customer's list price is their standard price, not a discount: it needs no override or approval.
      const { unitPrice: standardPrice, regularPrice } = tillPrice(variant, listPrices);
      const dbCostPrice = Number(variant.costPrice ?? variant.product.purchasePrice);
      const dbVatRate = Number(variant.product.vatRate);

      let unitPrice = standardPrice;
      if (item.unitPrice !== undefined && item.unitPrice !== standardPrice) {
        if (!canOverridePrice) {
          throw new AppError(`Fiyat değiştirme yetkiniz yok! Standart fiyat: ${standardPrice} ₺.`, 403);
        }
        unitPrice = item.unitPrice;
      }

      const lineDiscount = item.discountAmount || 0;
      if (lineDiscount > 0 && !canDiscountLine) {
        throw new AppError('Satır indirimi uygulama yetkiniz bulunmamaktadır.', 403);
      }

      if (lineDiscount > unitPrice * item.quantity) {
        throw new AppError('İndirim tutarı satır toplamını aşamaz.');
      }

      const lineGrossTotal = unitPrice * item.quantity;
      const lineNetTotal = lineGrossTotal - lineDiscount;
      const lineVatAmount = lineNetTotal - lineNetTotal / (1 + dbVatRate / 100);

      calculatedSubtotal += lineGrossTotal;
      calculatedDiscountTotal += lineDiscount;
      calculatedVatTotal += lineVatAmount;

      const sourceLocationId = item.sourceLocationId || register.defaultLocationId;

      validatedItems.push({
        variantId: variant.id,
        sourceLocationId,
        barcodeSnapshot: variant.barcodes[0]?.code || variant.variantSku,
        productNameSnapshot: variant.product.name,
        variantSkuSnapshot: variant.variantSku,
        sizeSnapshot: variant.size,
        colorSnapshot: variant.color,
        quantity: item.quantity,
        unitPrice,
        originalUnitPrice: regularPrice,
        discountAmount: lineDiscount,
        vatRate: dbVatRate,
        vatAmount: lineVatAmount,
        lineTotal: lineNetTotal,
        costPriceSnapshot: dbCostPrice,
      });

      stockMovementItemsCommand.push({
        variantId: variant.id,
        sourceLocationId,
        quantity: item.quantity,
        unitPrice,
      });
    }

    // Process Cart Level Discount
    const cartDiscount = input.cartDiscount || 0;
    if (cartDiscount > 0) {
      if (!canDiscountCart) {
        throw new AppError('Sepet indirimi uygulama yetkiniz bulunmamaktadır.', 403);
      }
      calculatedDiscountTotal += cartDiscount;
    }

    const calculatedGrandTotal = calculatedSubtotal - calculatedDiscountTotal;

    if (calculatedGrandTotal < 0) {
      throw new AppError('Satış genel toplamı negatif olamaz.');
    }

    // Validate Cashier Discount Limit (e.g. Max 10% without Manager Approval)
    const maxCashierDiscountPercent = 10;
    const totalOriginalAmount = calculatedSubtotal;
    const discountPercent = totalOriginalAmount > 0 ? (calculatedDiscountTotal / totalOriginalAmount) * 100 : 0;

    let spentApprovalId: string | null = null;
    if (discountPercent > maxCashierDiscountPercent && !isManager(auth.roles, auth.permissions)) {
      const approval = input.managerApprovalId
        ? await tx.managerApproval.findFirst({
            where: {
              id: String(input.managerApprovalId),
              tenantId: auth.tenantId,
              actionType: 'MAX_DISCOUNT_OVERRIDE',
              requestedById: auth.userId,
              consumedAt: null,
              createdAt: { gte: new Date(Date.now() - DISCOUNT_APPROVAL_TTL_MS) },
            },
          })
        : null;
      const approvedPercent = Number((approval?.metadata as { discountPercent?: unknown } | null)?.discountPercent);
      // 0.005 percentage points of slack for an approved percentage that was rounded to two decimals.
      if (!approval || !(discountPercent <= approvedPercent + 0.005)) {
        throw new AppError(
          `Uygulanan indirim (%${discountPercent.toFixed(1)}) kasiyer indirim limitini (%${maxCashierDiscountPercent}) aşmaktadır. Yönetici onayı gereklidir.`,
          400,
          'MANAGER_APPROVAL_REQUIRED'
        );
      }
      spentApprovalId = approval.id;
    }

    // 5. Payment Total Verification
    let totalPaymentsAmount = 0;
    for (const payment of input.payments) {
      if (!Object.values(PaymentType).includes(payment.paymentType)) {
        throw new AppError('Geçersiz ödeme yöntemi.');
      }
      if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
        throw new AppError('Ödeme tutarı 0’dan büyük olmalıdır.');
      }
      totalPaymentsAmount += payment.amount;
    }

    if (Math.abs(totalPaymentsAmount - calculatedGrandTotal) > 0.01) {
      throw new AppError(
        `Ödeme toplamı (${totalPaymentsAmount.toFixed(2)} ₺) satış genel toplamı (${calculatedGrandTotal.toFixed(2)} ₺) ile eşleşmiyor.`
      );
    }

    const storedValue = input.payments.filter(
      (p) => p.paymentType === PaymentType.GIFT_CARD || p.paymentType === PaymentType.LOYALTY_POINTS
    );
    if (storedValue.length > 0 && !auth.roles.includes('ADMIN') && !auth.permissions.includes('GIFT_CARD_REDEEM')) {
      throw new AppError("Hediye kartı veya puanla ödeme için 'GIFT_CARD_REDEEM' yetkisi gereklidir.", 403);
    }
    for (const payment of storedValue) {
      if (payment.paymentType === PaymentType.GIFT_CARD && !payment.referenceNo?.trim()) {
        throw new AppError('Hediye kartı kodu girilmelidir.');
      }
      if (payment.paymentType === PaymentType.LOYALTY_POINTS && !input.customerId) {
        throw new AppError('Puanla ödeme için müşteri seçilmelidir.');
      }
    }

    const registeredDevice = await findActiveDevice(tx, register.id);
    if (withoutDevice && !registeredDevice) {
      throw new AppError('Bu kasada yazar kasa yok; satış zaten cihaza gönderilmeden tamamlanır.');
    }
    // Skipping the device makes this an ordinary sale from here on: no receipt job, no waiting status, the
    // customer's points at once and the payment types of a register without a device.
    const fiscalDevice = withoutDevice ? null : registeredDevice;
    // The same products could otherwise be saved again while the waiting sale's receipt is still to come out.
    if (withoutDevice) await assertNoWaitingSale(tx, register.id);
    if (fiscalDevice) {
      await assertSellableOnDevice(tx, register.id, input.payments, validatedItems.map((i) => i.vatRate), !!input.invoice);
    }
    const invoiceCustomer = input.invoice ? assertInvoiceable(auth, input.invoice, !!fiscalDevice) : null;

    // 6. Generate Document Number & Receipt Token
    const saleNumber = await getNextDocumentNumber(tx, auth.tenantId, 'SAL');
    const receiptToken = crypto.randomBytes(16).toString('hex');
    const qrCodeUrl = `/receipt/${receiptToken}`;

    // 7. Create Sale Record (DRAFT state so trigger permits SaleItem creation)
    const sale = await tx.sale.create({
      data: {
        tenantId: auth.tenantId,
        saleNumber,
        registerId: input.registerId,
        registerSessionId: input.registerSessionId,
        branchId: register.branchId,
        warehouseId: register.warehouseId,
        userId: auth.userId,
        subtotal: calculatedSubtotal,
        discount: calculatedDiscountTotal,
        campaignDiscount: 0,
        manualDiscount: calculatedDiscountTotal,
        vatAmount: calculatedVatTotal,
        finalAmount: calculatedGrandTotal,
        currency: 'TRY',
        customerId: input.customerId || null,
        receiptToken,
        qrCodeUrl,
        notes: input.notes || null,
        idempotencyKey: input.idempotencyKey,
        payloadHash,
        withoutDevice,
        externalDocumentNo,
        status: SaleStatus.DRAFT,
      },
    });

    // Spent in the sale's own transaction; the consumedAt filter lets only one of two racing sales win.
    if (spentApprovalId) {
      const spent = await tx.managerApproval.updateMany({
        where: { id: spentApprovalId, consumedAt: null },
        data: { consumedAt: new Date(), targetEntity: 'Sale', targetEntityId: sale.id },
      });
      if (spent.count !== 1) {
        throw new AppError('Bu yönetici onayı başka bir satışta kullanıldı.');
      }
    }

    // 8. Execute Stock Deduction via Ledger Service (Atomic Lock, Available Stock Check & Link to Sale)
    await executeStockMovement(tx, {
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: MovementType.SATIS,
      sourceWarehouseId: register.warehouseId,
      documentNo: saleNumber,
      notes: `Mağaza Kasa Satışı (${register.name} - ${saleNumber})`,
      idempotencyKey: `POS_MOV_${input.idempotencyKey}`,
      saleId: sale.id,
      items: stockMovementItemsCommand,
    });

    // 9. Create Sale Items
    for (const item of validatedItems) {
      await tx.saleItem.create({
        data: {
          tenantId: auth.tenantId,
          saleId: sale.id,
          variantId: item.variantId,
          sourceLocationId: item.sourceLocationId,
          barcodeSnapshot: item.barcodeSnapshot,
          productNameSnapshot: item.productNameSnapshot,
          variantSkuSnapshot: item.variantSkuSnapshot,
          sizeSnapshot: item.sizeSnapshot,
          colorSnapshot: item.colorSnapshot,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          originalUnitPrice: item.originalUnitPrice,
          discountAmount: item.discountAmount,
          vatRate: item.vatRate,
          vatAmount: item.vatAmount,
          lineTotal: item.lineTotal,
          costPriceSnapshot: item.costPriceSnapshot,
        },
      });
    }

    // 10. Create Payments. A gift card or point balance is spent in this transaction, so a sale that
    // fails spends nothing and a balance that falls short leaves no sale.
    for (const payment of input.payments) {
      let referenceNo = payment.referenceNo || null;
      if (payment.paymentType === PaymentType.GIFT_CARD) {
        const code = payment.referenceNo!.trim().toUpperCase();
        await redeemGiftCardInTx(tx, auth.tenantId, code, payment.amount, sale.id);
        referenceNo = maskGiftCardCode(code);
      } else if (payment.paymentType === PaymentType.LOYALTY_POINTS) {
        const points = Math.round((payment.amount / DEFAULT_LOYALTY_POLICY.redeemRate) * 100) / 100;
        await redeemPointsInTx(tx, auth.tenantId, input.customerId!, points, sale.id);
      }

      await tx.payment.create({
        data: {
          tenantId: auth.tenantId,
          saleId: sale.id,
          paymentType: payment.paymentType,
          amount: payment.amount,
          referenceNo,
          referenceNote: payment.referenceNote || null,
        },
      });
    }

    // 11. Mark Sale as COMPLETED. With a fiscal device it is not until the device has printed the receipt.
    if (fiscalDevice) {
      await tx.sale.update({ where: { id: sale.id }, data: { status: SaleStatus.AWAITING_FISCAL } });
      await tx.fiscalJob.create({
        data: { tenantId: auth.tenantId, deviceId: fiscalDevice.id, saleId: sale.id, kind: 'SALE' },
      });
      if (invoiceCustomer) {
        await tx.eInvoice.create({
          data: { tenantId: auth.tenantId, saleId: sale.id, provider: einvoiceProvider().name, customer: { ...invoiceCustomer } },
        });
      }
    } else {
      await tx.sale.update({
        where: { id: sale.id },
        data: { status: SaleStatus.COMPLETED, completedAt: new Date() },
      });
    }

    // A sale waiting for its receipt earns when the receipt is out, so a cancelled one earns nothing.
    if (input.customerId && !fiscalDevice) {
      await earnPointsInTx(tx, auth.tenantId, sale.id);
    }

    // 11. Low Stock Alert Notifications Check
    for (const item of validatedItems) {
      const stockBalances = await tx.stockBalance.findMany({
        where: { tenantId: auth.tenantId, variantId: item.variantId },
      });
      const totalWarehouseStock = stockBalances.reduce((sum, b) => sum + b.quantity, 0);

      const variant = await tx.productVariant.findFirst({
        where: { id: item.variantId },
        include: { product: true },
      });

      if (variant) {
        const criticalLevel = variant.product.criticalStockLevel ?? 5;
        if (totalWarehouseStock <= criticalLevel) {
          const title = totalWarehouseStock === 0 ? 'STOK TÜKENDİ' : 'DÜŞÜK STOK UYARISI';
          const severity = totalWarehouseStock === 0 ? 'CRITICAL' : 'WARNING';
          const message = `${variant.product.name} (${variant.size}/${variant.color}) stok seviyesi ${totalWarehouseStock} adede düştü.`;

          await tx.notification.create({
            data: {
              tenantId: auth.tenantId,
              type: 'CRITICAL_STOCK',
              severity,
              title,
              message,
              entityType: 'ProductVariant',
              entityId: variant.id,
              deduplicationKey: `LOW_STOCK_${variant.id}_${Date.now()}`,
            },
          });
        }
      }
    }

    // 12. Create Audit Log
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: withoutDevice
          ? 'RETAIL_SALE_COMPLETE_WITHOUT_DEVICE'
          : fiscalDevice
            ? 'RETAIL_SALE_AWAITING_FISCAL'
            : 'RETAIL_SALE_COMPLETE',
        entity: 'Sale',
        entityId: sale.id,
        details: {
          saleNumber,
          grandTotal: calculatedGrandTotal,
          itemCount: validatedItems.length,
          registerCode: register.code,
          ...(withoutDevice ? { externalDocumentNo } : {}),
        },
      },
      tx
    );

    // Return complete sale record with relations
    return tx.sale.findUnique({
      where: { id: sale.id },
      include: {
        items: true,
        payments: true,
        register: true,
        user: NAMED_PERSON,
        customer: { select: { firstName: true, lastName: true } },
      },
    });
  });
}

/**
 * What the register charges for each variant for this customer, or for no customer: the till reprices its cart
 * with these when the customer or the register changes.
 */
export async function getTillPrices(
  auth: AuthContext,
  registerId: string | undefined,
  customerId: string | undefined,
  variantIds: string[]
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    let branchId: string | null = null;
    if (registerId) {
      const reg = await tx.cashRegister.findFirst({ where: { id: registerId, tenantId: auth.tenantId } });
      if (!reg) throw new AppError('Kasa bulunamadı.', 404);
      branchId = reg.branchId;
    }
    const variants = await tx.productVariant.findMany({
      where: { tenantId: auth.tenantId, id: { in: variantIds } },
      include: { product: true },
    });
    const listPrices = await customerListPrices(tx, auth.tenantId, customerId, branchId, variants.map((v) => v.id));
    return variants.map((variant) => ({ variantId: variant.id, ...tillPrice(variant, listPrices) }));
  });
}

/**
 * Hold a sale draft
 */
export async function holdSale(auth: AuthContext, input: HoldSaleInput) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const saleNumber = await getNextDocumentNumber(tx, auth.tenantId, 'SAL');

    const reg = await tx.cashRegister.findFirst({
      where: { id: input.registerId, tenantId: auth.tenantId },
    });
    if (!reg) throw new AppError('Kasa bulunamadı.');
    if (input.registerSessionId) {
      const session = await tx.registerSession.findFirst({
        where: { id: input.registerSessionId, tenantId: auth.tenantId, registerId: reg.id },
        select: { id: true },
      });
      if (!session) throw new AppError('Kasa oturumu bulunamadı.', 404);
    }
    await requireTenantRows(tx, auth.tenantId, 'location', input.items.map((i) => i.sourceLocationId));

    let subtotal = 0;
    const validatedItems: any[] = [];

    for (const item of input.items) {
      const variant = await tx.productVariant.findFirst({
        where: { id: item.variantId, tenantId: auth.tenantId },
        include: { product: true, barcodes: { where: { isPrimary: true }, take: 1 } },
      });
      if (!variant) continue;

      const unitPrice = item.unitPrice || Number(variant.salePrice ?? variant.product.salePrice);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;

      validatedItems.push({
        variantId: variant.id,
        sourceLocationId: item.sourceLocationId || reg.defaultLocationId,
        barcodeSnapshot: variant.barcodes[0]?.code || variant.variantSku,
        productNameSnapshot: variant.product.name,
        variantSkuSnapshot: variant.variantSku,
        sizeSnapshot: variant.size,
        colorSnapshot: variant.color,
        quantity: item.quantity,
        unitPrice,
        vatRate: Number(variant.product.vatRate),
        vatAmount: lineTotal * (Number(variant.product.vatRate) / 100),
        lineTotal,
      });
    }

    const sale = await tx.sale.create({
      data: {
        tenantId: auth.tenantId,
        saleNumber,
        registerId: input.registerId,
        registerSessionId: input.registerSessionId,
        branchId: reg.branchId,
        warehouseId: reg.warehouseId,
        userId: auth.userId,
        subtotal,
        discount: input.cartDiscount || 0,
        vatAmount: subtotal * 0.2,
        finalAmount: subtotal - (input.cartDiscount || 0),
        status: SaleStatus.HELD,
        notes: input.notes,
      },
    });

    for (const item of validatedItems) {
      await tx.saleItem.create({
        data: {
          tenantId: auth.tenantId,
          saleId: sale.id,
          ...item,
        },
      });
    }

    return tx.sale.findUnique({
      where: { id: sale.id },
      include: { items: true, register: true },
    });
  });
}

/**
 * Get Held Sales List for Active Register
 */
export async function getHeldSales(auth: AuthContext, registerId: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    return tx.sale.findMany({
      where: {
        tenantId: auth.tenantId,
        registerId,
        status: SaleStatus.HELD,
      },
      include: {
        items: true,
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  });
}

/**
 * Cancel a Draft or Held Sale
 */
export async function cancelSale(auth: AuthContext, saleId: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const sale = await tx.sale.findFirst({
      where: { id: saleId, tenantId: auth.tenantId },
    });

    if (!sale) throw new AppError('Satış kaydı bulunamadı.');

    if (sale.status === SaleStatus.COMPLETED) {
      throw new AppError('Tamamlanmış satış doğrudan iptal edilemez. Satış iade modülünü kullanın.');
    }
    if (sale.status !== SaleStatus.DRAFT && sale.status !== SaleStatus.HELD) {
      throw new AppError('Yalnızca bekletilen veya taslak satış iptal edilebilir.');
    }

    const updated = await tx.sale.update({
      where: { id: saleId },
      data: {
        status: SaleStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });

    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'RETAIL_SALE_CANCEL',
        entity: 'Sale',
        entityId: saleId,
        details: { saleNumber: sale.saleNumber },
      },
      tx
    );

    return updated;
  });
}

/**
 * Get Sales History with Filters
 */
export async function getSalesHistory(
  auth: AuthContext,
  params: {
    startDate?: string;
    endDate?: string;
    registerId?: string;
    userId?: string;
    paymentType?: string;
    saleNumber?: string;
    barcode?: string;
    /** true: only the sales saved without the fiscal device. */
    withoutDevice?: boolean;
    page?: number;
    limit?: number;
  }
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const page = params.page || 1;
    const limit = params.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = { tenantId: auth.tenantId };

    if (params.registerId) where.registerId = params.registerId;
    if (params.userId) where.userId = params.userId;
    if (params.withoutDevice) where.withoutDevice = true;
    if (params.saleNumber) where.saleNumber = { contains: params.saleNumber, mode: 'insensitive' };

    if (params.paymentType) {
      where.payments = { some: { paymentType: params.paymentType as any } };
    }

    if (params.barcode) {
      where.items = {
        some: {
          OR: [
            { barcodeSnapshot: { contains: params.barcode, mode: 'insensitive' } },
            { variantSkuSnapshot: { contains: params.barcode, mode: 'insensitive' } },
          ],
        },
      };
    }

    if (params.startDate || params.endDate) {
      where.createdAt = {};
      if (params.startDate) where.createdAt.gte = new Date(params.startDate);
      if (params.endDate) where.createdAt.lte = new Date(params.endDate);
    }

    const [items, total] = await Promise.all([
      tx.sale.findMany({
        where,
        include: {
          register: { select: { id: true, code: true, name: true } },
          user: NAMED_PERSON,
          items: true,
          payments: true,
          returns: { include: { items: true } },
          fiscalDocument: { select: { receiptNo: true } },
          eInvoice: { select: { number: true, status: true, customer: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      tx.sale.count({ where }),
    ]);

    return {
      // The buyer's details stay on the invoice; the till only needs to know whose document a return takes.
      items: items.map(({ eInvoice, ...sale }) => ({
        ...sale,
        eInvoice: eInvoice && { number: eInvoice.number, status: eInvoice.status },
        buyerIssuesReturnInvoice: isBusinessBuyer(eInvoice),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  });
}

/**
 * Get Sale Detail by ID
 */
export async function getSaleDetail(auth: AuthContext, saleId: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const sale = await tx.sale.findFirst({
      where: { id: saleId, tenantId: auth.tenantId },
      include: {
        register: true,
        // Everyone who may view sales reads this, cashiers included; a user row also holds the password and PIN hashes.
        registerSession: { include: { user: { select: { id: true, name: true } } } },
        user: { select: { id: true, name: true } },
        branch: true,
        warehouse: true,
        customer: { select: { firstName: true, lastName: true } },
        items: true,
        payments: true,
        fiscalDocument: { select: { receiptNo: true, createdAt: true } },
        eInvoice: { select: { number: true, status: true } },
        returns: {
          include: {
            items: true,
          },
        },
        movements: {
          include: {
            items: true,
          },
        },
        receiptLogs: {
          include: {
            user: { select: { id: true, name: true } },
          },
          orderBy: { printedAt: 'desc' },
        },
      },
    });

    if (!sale) throw new AppError('Satış kaydı bulunamadı.');

    // Fetch related audit logs
    const auditLogs = await tx.auditLog.findMany({
      where: {
        tenantId: auth.tenantId,
        entity: 'Sale',
        entityId: saleId,
      },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      ...sale,
      auditLogs,
    };
  });
}

/**
 * POS Dashboard Stats Aggregation from Real Sale Data
 */
export async function getPosDashboardStats(
  auth: AuthContext,
  params: { registerId?: string; warehouseId?: string; startDate?: string; endDate?: string }
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const start = params.startDate
      ? new Date(params.startDate)
      : new Date(new Date().setHours(0, 0, 0, 0));
    const end = params.endDate ? new Date(params.endDate) : new Date();

    const where: any = {
      tenantId: auth.tenantId,
      status: { in: [SaleStatus.COMPLETED, SaleStatus.PARTIALLY_RETURNED] },
      createdAt: { gte: start, lte: end },
    };

    if (params.registerId) where.registerId = params.registerId;
    if (params.warehouseId) where.warehouseId = params.warehouseId;

    const sales = await tx.sale.findMany({
      where,
      include: {
        items: true,
        payments: true,
        returns: true,
      },
    });

    let totalSalesAmount = 0;
    let totalDiscountAmount = 0;
    let totalItemsSold = 0;
    let cashSalesTotal = 0;
    let cardSalesTotal = 0;
    let returnTotal = 0;
    let withoutDeviceSaleCount = 0;
    let withoutDeviceSalesAmount = 0;

    const productSalesMap: Record<string, { name: string; size: string; color: string; qty: number; total: number }> = {};
    const hourlySalesMap: Record<number, number> = {};

    for (let h = 0; h < 24; h++) hourlySalesMap[h] = 0;

    for (const sale of sales) {
      totalSalesAmount += Number(sale.finalAmount);
      totalDiscountAmount += Number(sale.discount);
      if (sale.withoutDevice) {
        withoutDeviceSaleCount += 1;
        withoutDeviceSalesAmount += Number(sale.finalAmount);
      }

      const hour = new Date(sale.createdAt).getHours();
      hourlySalesMap[hour] = (hourlySalesMap[hour] || 0) + Number(sale.finalAmount);

      for (const item of sale.items) {
        totalItemsSold += item.quantity;
        const key = `${item.productNameSnapshot}_${item.sizeSnapshot}_${item.colorSnapshot}`;
        if (!productSalesMap[key]) {
          productSalesMap[key] = {
            name: item.productNameSnapshot || 'Bilinmeyen Ürün',
            size: item.sizeSnapshot || '-',
            color: item.colorSnapshot || '-',
            qty: 0,
            total: 0,
          };
        }
        productSalesMap[key].qty += item.quantity;
        productSalesMap[key].total += Number(item.lineTotal);
      }

      for (const p of sale.payments) {
        if (p.paymentType === 'CASH') cashSalesTotal += Number(p.amount);
        if (p.paymentType === 'CREDIT_CARD' || p.paymentType === 'DEBIT_CARD') cardSalesTotal += Number(p.amount);
      }

      for (const ret of sale.returns) {
        returnTotal += Number(ret.refundAmount);
      }
    }

    const saleCount = sales.length;
    const averageCartAmount = saleCount > 0 ? totalSalesAmount / saleCount : 0;

    const topSellingProducts = Object.values(productSalesMap)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10);

    return {
      totalSalesAmount,
      saleCount,
      withoutDeviceSaleCount,
      withoutDeviceSalesAmount,
      averageCartAmount,
      totalItemsSold,
      cashSalesTotal,
      cardSalesTotal,
      returnTotal,
      totalDiscountAmount,
      topSellingProducts,
      hourlySalesChart: Object.entries(hourlySalesMap).map(([hour, amount]) => ({
        hour: `${hour.padStart(2, '0')}:00`,
        amount,
      })),
    };
  });
}

/**
 * Price Lookup Mode (F3 -> Fiyat Gör)
 * Does NOT add to cart; returns variant details, active campaigns, normal vs campaign price, and store stock.
 */
export async function lookupProductPrice(auth: AuthContext, barcode: string, registerId?: string) {
  const products = await lookupPosProduct(auth, barcode, registerId);
  if (!products || products.length === 0) {
    throw new AppError(`Barkod veya ürün bulunamadı: "${barcode}"`);
  }

  const p = products[0];

  return {
    variantId: p.variantId,
    barcode: p.barcode,
    productName: p.productName,
    variantSku: p.variantSku,
    size: p.size,
    color: p.color,
    categoryName: p.categoryName,
    brandName: p.brandName,
    normalUnitPrice: p.unitPrice,
    campaignUnitPrice: p.unitPrice,
    campaignDiscountAmount: 0,
    hasActiveCampaign: false,
    vatRate: p.vatRate,
    activeLocationStock: p.activeLocationStock,
    totalAvailableStock: p.totalAvailableStock,
  };
}
