import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';

export interface LoyaltyPolicyConfig {
  earnRate: number; // e.g. 0.01 = 1 point per 100 TRY
  redeemRate: number; // e.g. 1.00 = 1 point = 1 TRY discount
}

export const DEFAULT_LOYALTY_POLICY: LoyaltyPolicyConfig = {
  earnRate: 0.01,
  redeemRate: 1.00,
};

/**
 * Get or Create Customer Loyalty Account
 */
export async function getOrCreateLoyaltyAccount(tenantId: string, customerId: string) {
  let account = await prisma.loyaltyAccount.findUnique({
    where: { customerId },
    include: { customer: true },
  });

  if (!account) {
    account = await prisma.loyaltyAccount.create({
      data: {
        tenantId,
        customerId,
        pointsBalance: 0,
        lifetimeEarned: 0,
        lifetimeSpent: 0,
        tier: 'STANDARD',
      },
      include: { customer: true },
    });
  }

  return account;
}

/**
 * Recalculate and update Loyalty Tier based on 365-day total spend
 */
export async function updateLoyaltyTier(tenantId: string, customerId: string) {
  const account = await getOrCreateLoyaltyAccount(tenantId, customerId);

  const oneYearAgo = new Date();
  oneYearAgo.setDate(oneYearAgo.getDate() - 365);

  const salesAggregate = await prisma.sale.aggregate({
    where: {
      tenantId,
      customerId,
      status: 'COMPLETED',
      createdAt: { gte: oneYearAgo },
    },
    _sum: { finalAmount: true },
  });

  const yearlySpend = Number(salesAggregate._sum.finalAmount || 0);

  let newTier = 'STANDARD';
  if (yearlySpend >= 50000) {
    newTier = 'VIP';
  } else if (yearlySpend >= 20000) {
    newTier = 'GOLD';
  } else if (yearlySpend >= 5000) {
    newTier = 'SILVER';
  }

  if (account.tier !== newTier) {
    await prisma.loyaltyAccount.update({
      where: { id: account.id },
      data: { tier: newTier },
    });
  }

  return newTier;
}

/**
 * Earn Loyalty Points from a Completed Sale (Atomic Transaction & Ledger Record)
 */
export async function earnLoyaltyPointsForSale(
  tenantId: string,
  saleId: string,
  policy: LoyaltyPolicyConfig = DEFAULT_LOYALTY_POLICY
) {
  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
  });

  if (!sale || !sale.customerId || sale.status !== 'COMPLETED') {
    return null;
  }

  const netSpend = Number(sale.finalAmount);
  const earnedPoints = Math.floor(netSpend * policy.earnRate * 100) / 100;

  if (earnedPoints <= 0) return null;

  return await prisma.$transaction(async (tx) => {
    let account = await tx.loyaltyAccount.findUnique({
      where: { customerId: sale.customerId! },
    });

    if (!account) {
      account = await tx.loyaltyAccount.create({
        data: {
          tenantId,
          customerId: sale.customerId!,
          pointsBalance: 0,
          lifetimeEarned: 0,
          lifetimeSpent: 0,
          tier: 'STANDARD',
        },
      });
    }

    const transaction = await tx.loyaltyTransaction.create({
      data: {
        tenantId,
        loyaltyAccountId: account.id,
        type: 'EARN',
        points: earnedPoints,
        referenceType: 'Sale',
        referenceId: sale.id,
        notes: `Satış işlemi kazanılan puan (${sale.saleNumber})`,
      },
    });

    const updatedAccount = await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        pointsBalance: { increment: earnedPoints },
        lifetimeEarned: { increment: earnedPoints },
      },
    });

    return { transaction, updatedAccount };
  });
}

/**
 * Redeem Loyalty Points at POS Counter
 */
export async function redeemLoyaltyPoints(
  auth: AuthContext,
  customerId: string,
  pointsToRedeem: number,
  saleId?: string
) {
  if (pointsToRedeem <= 0) {
    throw new AppError('Kullanılacak puan 0 veya daha küçük olamaz.');
  }

  return await prisma.$transaction(async (tx) => {
    const account = await tx.loyaltyAccount.findUnique({
      where: { customerId },
    });

    if (!account || Number(account.pointsBalance) < pointsToRedeem) {
      throw new AppError(`Yetersiz puan bakiyesi. Mevcut: ${account ? Number(account.pointsBalance) : 0}`);
    }

    const transaction = await tx.loyaltyTransaction.create({
      data: {
        tenantId: auth.tenantId,
        loyaltyAccountId: account.id,
        type: 'REDEEM',
        points: -pointsToRedeem,
        referenceType: saleId ? 'Sale' : 'Manual',
        referenceId: saleId || null,
        notes: 'Kasa alışverişinde puan kullanımı',
      },
    });

    const updatedAccount = await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        pointsBalance: { decrement: pointsToRedeem },
        lifetimeSpent: { increment: pointsToRedeem },
      },
    });

    return { transaction, updatedAccount };
  });
}

/**
 * Reverse Loyalty Points on Sales Return
 */
export async function reverseLoyaltyPointsOnReturn(
  tenantId: string,
  salesReturnId: string,
  returnedAmount: number,
  policy: LoyaltyPolicyConfig = DEFAULT_LOYALTY_POLICY
) {
  const salesReturn = await prisma.salesReturn.findUnique({
    where: { id: salesReturnId },
    include: { sale: true },
  });

  if (!salesReturn || !salesReturn.sale.customerId) return null;

  const pointsToReverse = Math.floor(returnedAmount * policy.earnRate * 100) / 100;
  if (pointsToReverse <= 0) return null;

  return await prisma.$transaction(async (tx) => {
    const account = await tx.loyaltyAccount.findUnique({
      where: { customerId: salesReturn.sale.customerId! },
    });

    if (!account) return null;

    const transaction = await tx.loyaltyTransaction.create({
      data: {
        tenantId,
        loyaltyAccountId: account.id,
        type: 'RETURN_REVERSAL',
        points: -pointsToReverse,
        referenceType: 'SalesReturn',
        referenceId: salesReturnId,
        notes: `İade işlemi puan geri alma (${salesReturn.returnNumber})`,
      },
    });

    const updatedAccount = await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        pointsBalance: { decrement: pointsToReverse },
      },
    });

    return { transaction, updatedAccount };
  });
}
