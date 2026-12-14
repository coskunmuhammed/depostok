import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { reversePointsInTx } from '@/lib/services/loyalty-service';
import { MovementType, SaleStatus } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { invoiceLines, isBusinessBuyer, queueCardRefund, receiptRequest } from '@/lib/services/fiscal-service';

export interface SalesReturnItemInput {
  saleItemId: string;
  variantId: string;
  quantity: number;
  isDamaged?: boolean;
  reason?: string;
}

export interface ProcessSalesReturnInput {
  saleId: string;
  registerId?: string;
  items: SalesReturnItemInput[];
  reason?: string;
  refundPaymentType?: string;
  /** The business buyer's return invoice. */
  buyerInvoiceNo?: string;
  idempotencyKey?: string;
}

export async function processSalesReturn(auth: AuthContext, input: ProcessSalesReturnInput) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('İade edilecek en az bir ürün seçilmelidir.');
  }

  return withTenantTransaction(auth.tenantId, async (tx) => {
    // 1. Permission Check
    const canReturn =
      auth.roles.includes('ADMIN') ||
      auth.permissions.includes('RETAIL_SALE_RETURN') ||
      auth.permissions.includes('SALE_RETURN');
    if (!canReturn) {
      throw new AppError("Satış iadesi yapmak için 'RETAIL_SALE_RETURN' yetkisi gereklidir.", 403);
    }

    // 2. Fetch original Sale with items & previous returns
    const sale = await tx.sale.findFirst({
      where: { id: input.saleId, tenantId: auth.tenantId },
      include: {
        items: true,
        payments: true,
        returns: { include: { items: true } },
        register: true,
        warehouse: true,
        eInvoice: true,
      },
    });

    if (!sale) {
      throw new AppError('İade edilecek satış kaydı bulunamadı.');
    }

    if (sale.status === SaleStatus.CANCELLED || sale.status === SaleStatus.RETURNED) {
      throw new AppError('Bu satış zaten tamamen iptal veya iade edilmiş.');
    }

    if (sale.status !== SaleStatus.COMPLETED && sale.status !== SaleStatus.PARTIALLY_RETURNED) {
      throw new AppError('Yalnız tamamlanmış satış iade alınabilir.');
    }

    const buyerInvoiceNo = isBusinessBuyer(sale.eInvoice) ? String(input.buyerInvoiceNo ?? '').trim() : null;
    if (buyerInvoiceNo === '') {
      throw new AppError('Alıcı VKN’li bir işletme: iade için alıcının kestiği iade faturasının numarasını girin.');
    }

    // 3. Find default location & quarantine location
    const defaultLocationId = sale.register?.defaultLocationId;
    let targetSellableLocationId = defaultLocationId;

    if (!targetSellableLocationId) {
      const defaultLoc = await tx.location.findFirst({
        where: { warehouseId: sale.warehouseId, isSellable: true, isQuarantine: false },
      });
      targetSellableLocationId = defaultLoc?.id;
    }

    if (!targetSellableLocationId) {
      throw new AppError('İade için uygun satılabilir lokasyon bulunamadı.');
    }

    // Find Quarantine Location for Damaged items
    const quarantineLocation = await tx.location.findFirst({
      where: {
        warehouseId: sale.warehouseId,
        OR: [{ isQuarantine: true }, { locationPurpose: 'QUARANTINE' }],
      },
    });

    const targetQuarantineLocationId = quarantineLocation?.id || targetSellableLocationId;

    // Calculate previous return totals per saleItemId
    const previousReturnedQtyMap: Record<string, number> = {};
    for (const ret of sale.returns) {
      for (const retItem of ret.items) {
        // match by variantId if saleItemId relation isn't stored directly
        previousReturnedQtyMap[retItem.variantId] =
          (previousReturnedQtyMap[retItem.variantId] || 0) + retItem.quantity;
      }
    }

    // The receipt or invoice of a fiscal sale carries the cart discount, so a return gives back only what was paid:
    // each line's share of it, to the kuruş, as the invoice splits it.
    const fiscal = await tx.fiscalJob.count({ where: { saleId: sale.id } });
    const paidLines = fiscal ? invoiceLines(receiptRequest({ ...sale, payments: [], eInvoice: null })) : null;

    let totalRefundAmount = 0;
    const validatedReturnItems: any[] = [];
    const stockMovementItems: any[] = [];

    for (const itemInput of input.items) {
      if (itemInput.quantity <= 0) {
        throw new AppError('İade miktarı 1 veya daha fazla olmalıdır.');
      }

      const saleItem = sale.items.find((i) => i.id === itemInput.saleItemId || i.variantId === itemInput.variantId);
      if (!saleItem) {
        throw new AppError(`Satış kalemlerinde seçilen ürün (ID: ${itemInput.variantId}) bulunamadı.`);
      }

      const previouslyReturned = previousReturnedQtyMap[saleItem.variantId] || 0;
      const maxReturnable = saleItem.quantity - previouslyReturned;

      if (itemInput.quantity > maxReturnable) {
        throw new AppError(
          `İade miktarı (${itemInput.quantity}), kalan iade edilebilir miktarı (${maxReturnable}) aşamaz.`
        );
      }

      const listRefundPrice = Number(saleItem.unitPrice) - Number(saleItem.discountAmount) / saleItem.quantity;
      // One [quantity, unit price] per distinct price: a line's kuruş do not always divide evenly by its pieces.
      let priced: Array<[number, number]> = [[itemInput.quantity, listRefundPrice]];
      if (paidLines) {
        const linePaid = Math.round(paidLines[sale.items.indexOf(saleItem)].paid * 100);
        // Counted cumulatively, so returns in any number of steps add up to exactly what the line cost.
        const upTo = (pieces: number) => Math.round((linePaid * pieces) / saleItem.quantity);
        const kurus = upTo(previouslyReturned + itemInput.quantity) - upTo(previouslyReturned);
        const unit = Math.floor(kurus / itemInput.quantity);
        const extra = kurus - unit * itemInput.quantity;
        priced = [
          [itemInput.quantity - extra, unit / 100],
          [extra, (unit + 1) / 100],
        ];
      }

      const targetLocationId = itemInput.isDamaged ? targetQuarantineLocationId : targetSellableLocationId;

      for (const [quantity, refundPrice] of priced) {
        if (!quantity) continue;
        totalRefundAmount = Math.round((totalRefundAmount + refundPrice * quantity) * 100) / 100;
        validatedReturnItems.push({
          variantId: saleItem.variantId,
          quantity,
          refundPrice,
          isDamaged: itemInput.isDamaged || false,
          reason: itemInput.reason || input.reason || null,
          targetLocationId,
        });
      }

      stockMovementItems.push({
        variantId: saleItem.variantId,
        targetLocationId,
        quantity: itemInput.quantity,
        unitPrice: priced[0][1],
      });
    }

    // 4. Generate Return Document Number
    const returnNumber = await getNextDocumentNumber(tx, auth.tenantId, 'RET');

    // 5. Create SalesReturn Record
    const salesReturn = await tx.salesReturn.create({
      data: {
        tenantId: auth.tenantId,
        saleId: sale.id,
        returnNumber,
        refundAmount: totalRefundAmount,
        reason: input.reason || 'Müşteri İadesi',
        buyerInvoiceNo,
      },
    });

    // 6. Execute Stock Movement for SATIS_IADE (Adds stock back to target location)
    const idempotencyKey = input.idempotencyKey || `RET_MOV_${sale.id}_${Date.now()}`;
    await executeStockMovement(tx, {
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: MovementType.SATIS_IADE,
      targetWarehouseId: sale.warehouseId,
      documentNo: returnNumber,
      notes: `Satış İadesi (${sale.saleNumber} -> ${returnNumber})`,
      idempotencyKey,
      salesReturnId: salesReturn.id,
      items: stockMovementItems,
    });

    // 7. Create SalesReturnItems
    for (const item of validatedReturnItems) {
      await tx.salesReturnItem.create({
        data: {
          tenantId: auth.tenantId,
          returnId: salesReturn.id,
          variantId: item.variantId,
          quantity: item.quantity,
          refundPrice: item.refundPrice,
          isDamaged: item.isDamaged,
        },
      });
    }

    // 8. Update Sale Status
    const totalSoldQty = sale.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalReturnedQtySoFar = Object.values(previousReturnedQtyMap).reduce((sum, q) => sum + q, 0) +
      validatedReturnItems.reduce((sum, i) => sum + i.quantity, 0);

    const newSaleStatus = totalReturnedQtySoFar >= totalSoldQty ? SaleStatus.RETURNED : SaleStatus.PARTIALLY_RETURNED;

    await tx.sale.update({
      where: { id: sale.id },
      data: { status: newSaleStatus },
    });

    await reversePointsInTx(tx, auth.tenantId, salesReturn.id, totalRefundAmount);

    // The cash part of the refund leaves the drawer of the till that takes the return, or of the sale's
    // register when that till has no open session; without this entry the expected cash still counts
    // money the customer took back.
    const paid = sale.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const refundShare = (...types: string[]) => {
      const part = sale.payments
        .filter((p) => types.includes(p.paymentType))
        .reduce((sum, p) => sum + Number(p.amount), 0);
      return paid > 0 ? Math.round(((totalRefundAmount * part) / paid) * 100) / 100 : 0;
    };
    const cashRefund = refundShare('CASH');
    let openSession = null;
    for (const registerId of [input.registerId, sale.registerId]) {
      if (cashRefund > 0 && registerId && !openSession) {
        openSession = await tx.registerSession.findFirst({
          where: { tenantId: auth.tenantId, registerId, status: 'OPEN' },
        });
      }
    }
    if (openSession) {
      await tx.cashMovement.create({
        data: {
          tenantId: auth.tenantId,
          registerSessionId: openSession.id,
          type: 'RETURN_CASH_OUT',
          amount: cashRefund,
          reason: `İade ${returnNumber} (${sale.saleNumber})`,
          referenceType: 'SalesReturn',
          referenceId: salesReturn.id,
          createdById: auth.userId,
        },
      });
    }

    // The card gets neither the drawer's share of the refund nor the share paid by gift card or points.
    const storedShare = refundShare('GIFT_CARD', 'LOYALTY_POINTS');
    await queueCardRefund(tx, auth, sale.id, salesReturn.id, totalRefundAmount - cashRefund - storedShare);

    // 9. Audit Log
    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'RETAIL_SALE_RETURN',
        entity: 'SalesReturn',
        entityId: salesReturn.id,
        details: {
          returnNumber,
          saleNumber: sale.saleNumber,
          refundAmount: totalRefundAmount,
          itemCount: validatedReturnItems.length,
        },
      },
      tx
    );

    return tx.salesReturn.findUnique({
      where: { id: salesReturn.id },
      include: {
        items: true,
        sale: true,
      },
    });
  });
}
