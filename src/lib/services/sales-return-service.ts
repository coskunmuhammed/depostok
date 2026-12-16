import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { earnedPointsToReverse, refundPointsInTx, reversePointsInTx } from '@/lib/services/loyalty-service';
import { maskGiftCardCode, refundGiftCardInTx } from '@/lib/services/gift-card-service';
import { MovementType, Prisma, SaleStatus } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { invoiceLines, isBusinessBuyer, queueCardRefund, receiptRequest } from '@/lib/services/fiscal-service';
import { splitLastRefund } from '@/lib/refund-split';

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

/** How one way the sale was paid gets its share of a return back. */
export interface ReturnRefundLine {
  /** CASH, GIFT_CARD, LOYALTY_POINTS, or the card or transfer payment type the money goes back to. */
  paymentType: string;
  amount: number;
  /** GIFT_CARD: the card's masked code, or null when the sale has no record of the card it spent. */
  cardCode?: string | null;
  /** GIFT_CARD: false when the card is cancelled or expired, so the balance put back on it cannot be spent. */
  cardUsable?: boolean;
  /** LOYALTY_POINTS: the points put back on the customer's account. */
  points?: number;
}

export interface ReturnRefund {
  total: number;
  lines: ReturnRefundLine[];
  /** The returned share of the points the sale earned, taken off the customer's account. */
  pointsTakenBack: number;
}

type Tx = Prisma.TransactionClient;

/** Checks a return against its sale and prices it; writes nothing. */
async function priceSalesReturn(tx: Tx, auth: AuthContext, input: ProcessSalesReturnInput) {
  if (!input.items || input.items.length === 0) {
    throw new AppError('İade edilecek en az bir ürün seçilmelidir.');
  }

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

  // Calculate previous return totals per saleItemId
  const previousReturnedQtyMap: Record<string, number> = {};
  for (const ret of sale.returns) {
    for (const retItem of ret.items) {
      // match by variantId if saleItemId relation isn't stored directly
      previousReturnedQtyMap[retItem.variantId] =
        (previousReturnedQtyMap[retItem.variantId] || 0) + retItem.quantity;
    }
  }

  // A return gives back only what was paid for a line: its price less its own discount and its share of the cart
  // discount, to the kuruş, split as the receipt or invoice of a fiscal sale splits it. A till without a fiscal
  // device pays out the same, so the drawer never hands back more than it took.
  const paidLines = invoiceLines(receiptRequest({ ...sale, payments: [], eInvoice: null }));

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

    const linePaid = Math.round(paidLines[sale.items.indexOf(saleItem)].paid * 100);
    // Counted cumulatively, so returns in any number of steps add up to exactly what the line cost.
    const upTo = (pieces: number) => Math.round((linePaid * pieces) / saleItem.quantity);
    const kurus = upTo(previouslyReturned + itemInput.quantity) - upTo(previouslyReturned);
    const unit = Math.floor(kurus / itemInput.quantity);
    const extra = kurus - unit * itemInput.quantity;
    // One [quantity, unit price] per distinct price: a line's kuruş do not always divide evenly by its pieces.
    const priced: Array<[number, number]> = [
      [itemInput.quantity - extra, unit / 100],
      [extra, (unit + 1) / 100],
    ];

    let targetLocationId = targetSellableLocationId;
    if (itemInput.isDamaged) {
      // Damaged goods never fall back to the sellable shelf, where the till would sell them again.
      if (!quarantineLocation) {
        throw new AppError(
          `Hasarlı ürün iadesi alınamaz: «${sale.warehouse.name}» deposunda karantina lokasyonu yok ve hasarlı ürün satılabilir stoğa yazılmaz. ` +
            'Ürün sağlamsa «Hasarlı» işaretini kaldırın; değilse iadeyi depoya karantina lokasyonu tanımlandıktan sonra alın.'
        );
      }
      targetLocationId = quarantineLocation.id;
    }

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

  return { sale, totalRefundAmount, validatedReturnItems, stockMovementItems, previousReturnedQtyMap };
}

type PricedSale = Awaited<ReturnType<typeof priceSalesReturn>>['sale'];

const STORED_VALUE = ['GIFT_CARD', 'LOYALTY_POINTS'];

/**
 * Splits a return's refund over the ways the sale was paid, in proportion to what each paid. Cash
 * leaves the drawer, a card or transfer is paid back through the bank, and what was spent from a gift
 * card or from points goes back on that card or account.
 */
async function splitReturnRefund(tx: Tx, tenantId: string, sale: PricedSale, refundAmount: number) {
  const cardSpends = await tx.giftCardTransaction.findMany({
    where: { tenantId, type: 'REDEEM', referenceType: 'Sale', referenceId: sale.id },
    include: { giftCard: true },
    orderBy: { createdAt: 'asc' },
  });
  const pointSpends = await tx.loyaltyTransaction.findMany({
    where: { tenantId, type: 'REDEEM', referenceType: 'Sale', referenceId: sale.id },
  });

  const paidBy = (type: string) =>
    sale.payments.filter((p) => p.paymentType === type).reduce((sum, p) => sum + Number(p.amount), 0);
  const parts: Array<{ key: string; amount: number; line: ReturnRefundLine; giftCardId?: string }> = [];
  for (const type of new Set(sale.payments.map((p) => p.paymentType as string))) {
    if (!STORED_VALUE.includes(type)) parts.push({ key: type, amount: paidBy(type), line: { paymentType: type, amount: 0 } });
  }
  for (const { giftCard: card, amount } of cardSpends) {
    const known = parts.find((p) => p.giftCardId === card.id);
    if (known) {
      known.amount -= Number(amount);
      continue;
    }
    const usable = ['ACTIVE', 'FULLY_REDEEMED'].includes(card.status) && !(card.expiresAt && card.expiresAt < new Date());
    parts.push({
      key: `GIFT_CARD:${card.id}`,
      amount: -Number(amount),
      giftCardId: card.id,
      line: { paymentType: 'GIFT_CARD', amount: 0, cardCode: maskGiftCardCode(card.code), cardUsable: usable },
    });
  }
  // A sale taken before the sale itself charged the gift card has a gift card payment and no card spend
  // to put it back on.
  const unrecorded = Math.round((paidBy('GIFT_CARD') + cardSpends.reduce((sum, t) => sum + Number(t.amount), 0)) * 100) / 100;
  if (unrecorded > 0) {
    parts.push({ key: 'GIFT_CARD', amount: unrecorded, line: { paymentType: 'GIFT_CARD', amount: 0, cardCode: null } });
  }
  const paidInPoints = paidBy('LOYALTY_POINTS');
  if (paidInPoints > 0) {
    parts.push({ key: 'LOYALTY_POINTS', amount: paidInPoints, line: { paymentType: 'LOYALTY_POINTS', amount: 0 } });
  }

  // A refund larger than what the sale was paid (a sale's payments may fall a kuruş short of its total) goes to
  // the largest money part, so a gift card or points get more than they paid only when the sale took no money.
  const money = parts.filter((p) => !STORED_VALUE.includes(p.line.paymentType));
  const overflow = [...(money.length ? money : parts)].sort((a, b) => b.amount - a.amount)[0]?.key ?? '';
  const earlier = [...sale.returns]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.returnNumber.localeCompare(b.returnNumber))
    .map((r) => Number(r.refundAmount));
  const shares = splitLastRefund(parts, [...earlier, refundAmount], overflow);
  parts.forEach((part, i) => (part.line.amount = shares[i].amount));

  // Points go back in the proportion they were spent, counted on the running total like the money.
  const pointsSpent = pointSpends.reduce((sum, t) => sum - Number(t.points), 0);
  const pointsPart = parts.findIndex((p) => p.key === 'LOYALTY_POINTS');
  let pointsBack = 0;
  if (pointsPart >= 0) {
    const { amount, before } = shares[pointsPart];
    const upTo = (refunded: number) => Math.round((pointsSpent * refunded * 100) / paidInPoints) / 100;
    pointsBack = Math.round((upTo(before + amount) - upTo(before)) * 100) / 100;
    parts[pointsPart].line.points = pointsBack;
  }

  const taken = await earnedPointsToReverse(tx, tenantId, sale, refundAmount);
  const sum = (list: typeof parts) => Math.round(list.reduce((total, p) => total + p.line.amount, 0) * 100) / 100;

  return {
    refund: {
      total: refundAmount,
      lines: parts.map((p) => p.line).filter((line) => line.amount > 0),
      pointsTakenBack: taken?.points ?? 0,
    } satisfies ReturnRefund,
    cash: sum(parts.filter((p) => p.key === 'CASH')),
    bank: sum(money.filter((p) => p.key !== 'CASH')),
    giftCards: parts.filter((p) => p.giftCardId && p.line.amount > 0).map((p) => ({ giftCardId: p.giftCardId!, amount: p.line.amount })),
    points: pointsBack > 0 ? { loyaltyAccountId: pointSpends[0].loyaltyAccountId, points: pointsBack } : null,
  };
}

/** What a return would give back and how, without taking it. */
export async function previewSalesReturn(auth: AuthContext, input: ProcessSalesReturnInput): Promise<ReturnRefund> {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const { sale, totalRefundAmount } = await priceSalesReturn(tx, auth, input);
    return (await splitReturnRefund(tx, auth.tenantId, sale, totalRefundAmount)).refund;
  });
}

export async function processSalesReturn(auth: AuthContext, input: ProcessSalesReturnInput) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const { sale, totalRefundAmount, validatedReturnItems, stockMovementItems, previousReturnedQtyMap } =
      await priceSalesReturn(tx, auth, input);

    const buyerInvoiceNo = isBusinessBuyer(sale.eInvoice) ? String(input.buyerInvoiceNo ?? '').trim() : null;
    if (buyerInvoiceNo === '') {
      throw new AppError('Alıcı VKN’li bir işletme: iade için alıcının kestiği iade faturasının numarasını girin.');
    }

    const split = await splitReturnRefund(tx, auth.tenantId, sale, totalRefundAmount);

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

    const note = `İade ${returnNumber} (${sale.saleNumber})`;
    // The cash part of the refund leaves the drawer of the till that takes the return, or of the sale's
    // register when that till has no open session; without this entry the expected cash still counts
    // money the customer took back.
    const cashRefund = split.cash;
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
          reason: note,
          referenceType: 'SalesReturn',
          referenceId: salesReturn.id,
          createdById: auth.userId,
        },
      });
    }

    for (const { giftCardId, amount } of split.giftCards) {
      await refundGiftCardInTx(tx, auth.tenantId, giftCardId, amount, salesReturn.id, note);
    }
    if (split.points) {
      await refundPointsInTx(tx, auth.tenantId, split.points.loyaltyAccountId, split.points.points, salesReturn.id, note);
    }

    // The card gets neither the drawer's share of the refund nor the share paid by gift card or points.
    await queueCardRefund(tx, auth, sale.id, salesReturn.id, split.bank);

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
          refund: split.refund.lines,
        },
      },
      tx
    );

    const taken = await tx.salesReturn.findUniqueOrThrow({
      where: { id: salesReturn.id },
      include: {
        items: true,
        sale: true,
      },
    });
    return { ...taken, refund: split.refund };
  });
}
