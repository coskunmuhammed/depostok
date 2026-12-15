import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import crypto from 'crypto';
import { AppError } from '@/lib/errors/app-error';
import { GIFT_CARD_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { requireTenantRows } from '@/lib/tenant-references';

/**
 * Generate Secure Non-Predictable Gift Card Code
 * Format: GC-XXXX-XXXX-XXXX
 */
export function generateGiftCardCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = 'GC-';
  for (let i = 0; i < 12; i++) {
    if (i > 0 && i % 4 === 0) code += '-';
    const randByte = crypto.randomBytes(1)[0];
    code += chars[randByte % chars.length];
  }
  return code;
}

/**
 * Issue a New Gift Card / Store Credit
 */
export async function issueGiftCard(
  auth: AuthContext,
  input: {
    amount: number;
    customerId?: string;
    expiresInDays?: number;
    notes?: string;
  }
) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new AppError('Hediye çeki tutarı 0’dan büyük olmalıdır.');
  }

  const code = generateGiftCardCode();
  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  return await prisma.$transaction(async (tx) => {
    await requireTenantRows(tx, auth.tenantId, 'customer', input.customerId);

    const giftCard = await tx.giftCard.create({
      data: {
        tenantId: auth.tenantId,
        code,
        initialBalance: input.amount,
        currentBalance: input.amount,
        status: 'ACTIVE',
        expiresAt,
        customerId: input.customerId || null,
      },
    });

    const transaction = await tx.giftCardTransaction.create({
      data: {
        tenantId: auth.tenantId,
        giftCardId: giftCard.id,
        type: 'ISSUE',
        amount: input.amount,
        referenceType: 'Manual',
        notes: input.notes || 'Hediye Çeki / Mağaza Kredisi Oluşturuldu',
      },
    });

    return { giftCard, transaction };
  });
}

/** A card code as shown where only its identity is needed: the full code spends the balance. */
export function maskGiftCardCode(code: string): string {
  return `****-${code.slice(-4)}`;
}

/**
 * Takes money off a card inside the caller's transaction. The balance check and the decrement are
 * one statement, so two tills cannot spend the same balance.
 */
export async function redeemGiftCardInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  code: string,
  amountToRedeem: number,
  saleId?: string
) {
  if (!(amountToRedeem > 0)) {
    throw new AppError('Harcanacak bakiye 0’dan büyük olmalıdır.');
  }

  const giftCard = await tx.giftCard.findFirst({ where: { code, tenantId } });

  if (!giftCard) {
    throw new AppError(`Geçersiz veya bulunamayan Hediye Çeki kodu: "${code}"`);
  }

  if (giftCard.status !== 'ACTIVE') {
    throw new AppError(`Hediye Çeki aktif durumda değil (${labelFor(GIFT_CARD_STATUS_LABELS, giftCard.status)}).`);
  }

  if (giftCard.expiresAt && giftCard.expiresAt < new Date()) {
    throw new AppError('Hediye Çekinin son kullanım tarihi dolmuştur.');
  }

  const spent = await tx.giftCard.updateMany({
    where: { id: giftCard.id, status: 'ACTIVE', currentBalance: { gte: amountToRedeem } },
    data: { currentBalance: { decrement: amountToRedeem } },
  });
  if (spent.count !== 1) {
    throw new AppError(`Hediye Çekinde yetersiz bakiye. Mevcut bakiye: ${Number(giftCard.currentBalance).toFixed(2)} ₺`);
  }

  await tx.giftCard.updateMany({
    where: { id: giftCard.id, currentBalance: 0 },
    data: { status: 'FULLY_REDEEMED' },
  });

  const transaction = await tx.giftCardTransaction.create({
    data: {
      tenantId,
      giftCardId: giftCard.id,
      type: 'REDEEM',
      amount: -amountToRedeem,
      referenceType: saleId ? 'Sale' : 'Manual',
      referenceId: saleId || null,
      notes: 'Kasa ödemesinde Hediye Çeki kullanımı',
    },
  });

  const updatedGiftCard = await tx.giftCard.findUniqueOrThrow({ where: { id: giftCard.id } });

  return { updatedGiftCard, transaction };
}

/** Puts money back on a card. A card emptied by spending is usable again; one cancelled or expired stays so. */
async function putBackOnCard(
  tx: Prisma.TransactionClient,
  tenantId: string,
  giftCardId: string,
  amount: Prisma.Decimal | number,
  reference: { type: 'Sale' | 'SalesReturn'; id: string },
  notes: string
) {
  await tx.giftCard.update({ where: { id: giftCardId }, data: { currentBalance: { increment: amount } } });
  await tx.giftCard.updateMany({ where: { id: giftCardId, status: 'FULLY_REDEEMED' }, data: { status: 'ACTIVE' } });
  await tx.giftCardTransaction.create({
    data: { tenantId, giftCardId, type: 'REFUND', amount, referenceType: reference.type, referenceId: reference.id, notes },
  });
}

/** Puts back what a sale spent from gift cards when that sale is taken back before it completes. */
export async function restoreGiftCardsInTx(tx: Prisma.TransactionClient, tenantId: string, saleId: string) {
  const spent = await tx.giftCardTransaction.findMany({
    where: { tenantId, type: 'REDEEM', referenceType: 'Sale', referenceId: saleId },
  });
  for (const { giftCardId, amount } of spent) {
    await putBackOnCard(tx, tenantId, giftCardId, amount.negated(), { type: 'Sale', id: saleId }, 'Fişi kesilmeyen satışın iptali');
  }
}

/** Puts a return's share of what the sale spent from a card back on that card. */
export async function refundGiftCardInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  giftCardId: string,
  amount: number,
  salesReturnId: string,
  notes: string
) {
  await putBackOnCard(tx, tenantId, giftCardId, amount, { type: 'SalesReturn', id: salesReturnId }, notes);
}

/**
 * Redeem Gift Card at POS Counter
 */
export async function redeemGiftCard(
  auth: AuthContext,
  code: string,
  amountToRedeem: number,
  saleId?: string
) {
  return prisma.$transaction((tx) => redeemGiftCardInTx(tx, auth.tenantId, code, amountToRedeem, saleId));
}

/**
 * Refund Sales Return to Store Credit (Issue or Top-Up Customer Store Credit)
 */
export async function refundToStoreCredit(
  auth: AuthContext,
  customerId: string,
  refundAmount: number,
  salesReturnId?: string
) {
  if (refundAmount <= 0) {
    throw new AppError('Mağaza kredisine aktarılacak tutar 0’dan büyük olmalıdır.');
  }

  // Find existing active gift card / store credit for customer or issue a new one
  const existing = await prisma.giftCard.findFirst({
    where: {
      tenantId: auth.tenantId,
      customerId,
      status: 'ACTIVE',
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    return await prisma.$transaction(async (tx) => {
      const transaction = await tx.giftCardTransaction.create({
        data: {
          tenantId: auth.tenantId,
          giftCardId: existing.id,
          type: 'REFUND',
          amount: refundAmount,
          referenceType: 'SalesReturn',
          referenceId: salesReturnId || null,
          notes: 'Satış İadesi Mağaza Kredisi yüklemesi',
        },
      });

      const updated = await tx.giftCard.update({
        where: { id: existing.id },
        data: {
          currentBalance: { increment: refundAmount },
        },
      });

      return { giftCard: updated, transaction };
    });
  }

  return await issueGiftCard(auth, {
    amount: refundAmount,
    customerId,
    notes: `Satış iadesinden oluşturulan mağaza kredisi (İade ID: ${salesReturnId || '-'})`,
  });
}
