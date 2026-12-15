import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { DEFAULT_LOYALTY_POLICY, type LoyaltyPolicyConfig } from '@/lib/loyalty-policy';
import { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';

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
 * Earns the points of a completed sale, once. Points paid with earn nothing.
 * Runs inside the caller's transaction, so a sale and its points commit together.
 */
export async function earnPointsInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  saleId: string,
  policy: LoyaltyPolicyConfig = DEFAULT_LOYALTY_POLICY
) {
  const sale = await tx.sale.findFirst({ where: { id: saleId, tenantId }, include: { payments: true } });

  if (!sale || !sale.customerId || sale.status !== 'COMPLETED') {
    return null;
  }

  const paidInPoints = sale.payments
    .filter((p) => p.paymentType === 'LOYALTY_POINTS')
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const netSpend = Number(sale.finalAmount) - paidInPoints;
  const earnedPoints = Math.floor(netSpend * policy.earnRate * 100) / 100;

  if (earnedPoints <= 0) return null;

  const account = await tx.loyaltyAccount.upsert({
    where: { customerId: sale.customerId },
    update: {},
    create: { tenantId, customerId: sale.customerId },
  });

  const already = await tx.loyaltyTransaction.findFirst({
    where: { tenantId, type: 'EARN', referenceType: 'Sale', referenceId: sale.id },
  });
  if (already) return null;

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
}

export async function earnLoyaltyPointsForSale(
  tenantId: string,
  saleId: string,
  policy: LoyaltyPolicyConfig = DEFAULT_LOYALTY_POLICY
) {
  return prisma.$transaction((tx) => earnPointsInTx(tx, tenantId, saleId, policy));
}

/** Takes points off a customer's balance; the balance check and the decrement are one statement. */
export async function redeemPointsInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  customerId: string,
  pointsToRedeem: number,
  saleId?: string
) {
  if (!(pointsToRedeem > 0)) {
    throw new AppError('Kullanılacak puan 0 veya daha küçük olamaz.');
  }

  const spent = await tx.loyaltyAccount.updateMany({
    where: { customerId, tenantId, pointsBalance: { gte: pointsToRedeem } },
    data: {
      pointsBalance: { decrement: pointsToRedeem },
      lifetimeSpent: { increment: pointsToRedeem },
    },
  });
  const account = await tx.loyaltyAccount.findFirst({ where: { customerId, tenantId } });
  if (spent.count !== 1 || !account) {
    throw new AppError(`Yetersiz puan bakiyesi. Mevcut: ${account ? Number(account.pointsBalance) : 0}`);
  }

  const transaction = await tx.loyaltyTransaction.create({
    data: {
      tenantId,
      loyaltyAccountId: account.id,
      type: 'REDEEM',
      points: -pointsToRedeem,
      referenceType: saleId ? 'Sale' : 'Manual',
      referenceId: saleId || null,
      notes: 'Kasa alışverişinde puan kullanımı',
    },
  });

  return { transaction, updatedAccount: account };
}

/** Puts spent points back on an account and takes them off what it has spent. */
async function putBackPoints(
  tx: Prisma.TransactionClient,
  tenantId: string,
  loyaltyAccountId: string,
  points: Prisma.Decimal | number,
  transaction: { type: 'ADJUSTMENT' | 'REFUND'; referenceType: 'Sale' | 'SalesReturn'; referenceId: string; notes: string }
) {
  await tx.loyaltyAccount.update({
    where: { id: loyaltyAccountId },
    data: { pointsBalance: { increment: points }, lifetimeSpent: { decrement: points } },
  });
  await tx.loyaltyTransaction.create({ data: { tenantId, loyaltyAccountId, points, ...transaction } });
}

/** Puts back the points a sale spent when that sale is taken back before it completes. */
export async function restorePointsInTx(tx: Prisma.TransactionClient, tenantId: string, saleId: string) {
  const spent = await tx.loyaltyTransaction.findMany({
    where: { tenantId, type: 'REDEEM', referenceType: 'Sale', referenceId: saleId },
  });
  for (const { loyaltyAccountId, points } of spent) {
    await putBackPoints(tx, tenantId, loyaltyAccountId, points.negated(), {
      type: 'ADJUSTMENT',
      referenceType: 'Sale',
      referenceId: saleId,
      notes: 'Fişi kesilmeyen satışın iptali',
    });
  }
}

/** Puts a return's share of the points the sale spent back on the account. */
export async function refundPointsInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  loyaltyAccountId: string,
  points: number,
  salesReturnId: string,
  notes: string
) {
  await putBackPoints(tx, tenantId, loyaltyAccountId, points, {
    type: 'REFUND',
    referenceType: 'SalesReturn',
    referenceId: salesReturnId,
    notes,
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
  return prisma.$transaction((tx) => redeemPointsInTx(tx, auth.tenantId, customerId, pointsToRedeem, saleId));
}

/** What a return of `returnedAmount` takes back of the points the sale earned, and from which account. */
export async function earnedPointsToReverse(
  tx: Prisma.TransactionClient,
  tenantId: string,
  sale: { id: string; customerId: string | null; finalAmount: Prisma.Decimal | number },
  returnedAmount: number
) {
  if (!sale.customerId) return null;

  const earned = await tx.loyaltyTransaction.findFirst({
    where: { tenantId, type: 'EARN', referenceType: 'Sale', referenceId: sale.id },
  });
  const total = Number(sale.finalAmount);
  if (!earned || total <= 0) return null;

  const share = Math.min(1, returnedAmount / total);
  // The small addition keeps a whole share such as 0.29 * 100 from flooring one hundredth short.
  const points = Math.floor(Number(earned.points) * share * 100 + 1e-6) / 100;
  return points > 0 ? { loyaltyAccountId: earned.loyaltyAccountId, points } : null;
}

/** On a return, takes back the returned share of the points that sale earned. */
export async function reversePointsInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  salesReturnId: string,
  returnedAmount: number
) {
  const salesReturn = await tx.salesReturn.findFirst({
    where: { id: salesReturnId, tenantId },
    include: { sale: true },
  });
  if (!salesReturn) return null;

  const reversal = await earnedPointsToReverse(tx, tenantId, salesReturn.sale, returnedAmount);
  if (!reversal) return null;

  const transaction = await tx.loyaltyTransaction.create({
    data: {
      tenantId,
      loyaltyAccountId: reversal.loyaltyAccountId,
      type: 'RETURN_REVERSAL',
      points: -reversal.points,
      referenceType: 'SalesReturn',
      referenceId: salesReturnId,
      notes: `İade işlemi puan geri alma (${salesReturn.returnNumber})`,
    },
  });

  const updatedAccount = await tx.loyaltyAccount.update({
    where: { id: reversal.loyaltyAccountId },
    data: { pointsBalance: { decrement: reversal.points } },
  });

  return { transaction, updatedAccount };
}

export async function reverseLoyaltyPointsOnReturn(tenantId: string, salesReturnId: string, returnedAmount: number) {
  return prisma.$transaction((tx) => reversePointsInTx(tx, tenantId, salesReturnId, returnedAmount));
}
