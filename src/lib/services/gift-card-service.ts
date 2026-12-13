import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import crypto from 'crypto';
import { AppError } from '@/lib/errors/app-error';
import { GIFT_CARD_STATUS_LABELS, labelFor } from '@/lib/status-labels';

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
  if (input.amount <= 0) {
    throw new AppError('Hediye çeki tutarı 0’dan büyük olmalıdır.');
  }

  const code = generateGiftCardCode();
  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  return await prisma.$transaction(async (tx) => {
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

/**
 * Redeem Gift Card at POS Counter
 */
export async function redeemGiftCard(
  auth: AuthContext,
  code: string,
  amountToRedeem: number,
  saleId?: string
) {
  if (amountToRedeem <= 0) {
    throw new AppError('Harcanacak bakiye 0’dan büyük olmalıdır.');
  }

  return await prisma.$transaction(async (tx) => {
    const giftCard = await tx.giftCard.findUnique({
      where: { code },
    });

    if (!giftCard || giftCard.tenantId !== auth.tenantId) {
      throw new AppError(`Geçersiz veya bulunamayan Hediye Çeki kodu: "${code}"`);
    }

    if (giftCard.status !== 'ACTIVE') {
      throw new AppError(`Hediye Çeki aktif durumda değil (${labelFor(GIFT_CARD_STATUS_LABELS, giftCard.status)}).`);
    }

    if (giftCard.expiresAt && giftCard.expiresAt < new Date()) {
      await tx.giftCard.update({
        where: { id: giftCard.id },
        data: { status: 'EXPIRED' },
      });
      throw new AppError('Hediye Çekinin son kullanım tarihi dolmuştur.');
    }

    const available = Number(giftCard.currentBalance);
    if (available < amountToRedeem) {
      throw new AppError(`Hediye Çekinde yetersiz bakiye. Mevcut bakiye: ${available.toFixed(2)} ₺`);
    }

    const newBalance = available - amountToRedeem;
    const newStatus = newBalance === 0 ? 'FULLY_REDEEMED' : 'ACTIVE';

    const transaction = await tx.giftCardTransaction.create({
      data: {
        tenantId: auth.tenantId,
        giftCardId: giftCard.id,
        type: 'REDEEM',
        amount: -amountToRedeem,
        referenceType: saleId ? 'Sale' : 'Manual',
        referenceId: saleId || null,
        notes: 'Kasa ödemesinde Hediye Çeki kullanımı',
      },
    });

    const updatedGiftCard = await tx.giftCard.update({
      where: { id: giftCard.id },
      data: {
        currentBalance: newBalance,
        status: newStatus,
      },
    });

    return { updatedGiftCard, transaction };
  });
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
