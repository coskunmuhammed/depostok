import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';

// Damaged stock waits on a quarantine shelf and the till never sells it, so it is not stock left to sell: it must
// neither lower the sell-through rate nor earn a markdown suggestion. Either quarantine column marks such a shelf,
// as on the stock screen and the overview.
const SALE_SHELF = {
  isSellable: true,
  isQuarantine: false,
  locationPurpose: { not: 'QUARANTINE' },
} satisfies Prisma.LocationWhereInput;

export interface RetailKpiMetrics {
  grossSales: number;
  netSales: number;
  unitsSold: number;
  transactionCount: number;
  averageBasketValue: number;
  unitsPerTransaction: number;
  returnRatePercent: number;
  discountRatePercent: number;
  campaignSalesSharePercent: number;
  grossMarginAmount: number;
  grossMarginPercent: number;
  overallSellThroughPercent: number;
  deadStockRatioPercent: number;
  loyaltyCustomerSharePercent: number;
}

export async function getRetailKpiMetrics(
  auth: AuthContext,
  startDate?: Date,
  endDate?: Date,
  branchId?: string
): Promise<RetailKpiMetrics> {
  const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate || new Date();

  const saleWhere: any = {
    tenantId: auth.tenantId,
    status: 'COMPLETED',
    createdAt: { gte: start, lte: end },
  };

  if (branchId) saleWhere.branchId = branchId;

  // 1. Fetch Sales Aggregate
  const sales = await prisma.sale.findMany({
    where: saleWhere,
    include: {
      items: true,
    },
  });

  const transactionCount = sales.length;
  let grossSales = 0;
  let subtotalSum = 0;
  let totalDiscount = 0;
  let campaignSalesTotal = 0;
  let loyaltySalesCount = 0;
  let unitsSold = 0;
  let totalCogs = 0;

  for (const s of sales) {
    const finalAmt = Number(s.finalAmount);
    grossSales += finalAmt;
    subtotalSum += Number(s.subtotal);
    totalDiscount += Number(s.discount);

    if (Number(s.campaignDiscount) > 0) {
      campaignSalesTotal += finalAmt;
    }
    if (s.customerId) {
      loyaltySalesCount++;
    }

    for (const item of s.items) {
      unitsSold += item.quantity;
      const costSnapshot = Number(item.costPriceSnapshot || 0);
      totalCogs += costSnapshot * item.quantity;
    }
  }

  // 2. Fetch Sales Returns Aggregate
  const returnWhere: any = {
    tenantId: auth.tenantId,
    createdAt: { gte: start, lte: end },
  };

  const returns = await prisma.salesReturn.aggregate({
    where: returnWhere,
    _sum: { refundAmount: true },
  });

  const returnedAmount = Number(returns._sum.refundAmount || 0);
  const netSales = Math.max(0, grossSales - returnedAmount);

  // 3. Compute Calculated KPIs
  const averageBasketValue = transactionCount > 0 ? grossSales / transactionCount : 0;
  const unitsPerTransaction = transactionCount > 0 ? unitsSold / transactionCount : 0;
  const returnRatePercent = grossSales > 0 ? (returnedAmount / grossSales) * 100 : 0;
  const discountRatePercent = subtotalSum > 0 ? (totalDiscount / subtotalSum) * 100 : 0;
  const campaignSalesSharePercent = grossSales > 0 ? (campaignSalesTotal / grossSales) * 100 : 0;
  const grossMarginAmount = netSales - totalCogs;
  const grossMarginPercent = netSales > 0 ? (grossMarginAmount / netSales) * 100 : 0;
  const loyaltyCustomerSharePercent = transactionCount > 0 ? (loyaltySalesCount / transactionCount) * 100 : 0;

  // 4. Fetch Stock Balances for Sell Through & Dead Stock
  const stockBalances = await prisma.stockBalance.findMany({
    where: { tenantId: auth.tenantId, location: SALE_SHELF },
    select: { quantity: true, reservedQty: true },
  });

  const currentAvailableStock = stockBalances.reduce(
    (acc, b) => acc + Math.max(0, b.quantity - b.reservedQty),
    0
  );

  const overallSellThroughPercent =
    unitsSold + currentAvailableStock > 0
      ? (unitsSold / (unitsSold + currentAvailableStock)) * 100
      : 0;

  return {
    grossSales: Math.round(grossSales * 100) / 100,
    netSales: Math.round(netSales * 100) / 100,
    unitsSold,
    transactionCount,
    averageBasketValue: Math.round(averageBasketValue * 100) / 100,
    unitsPerTransaction: Math.round(unitsPerTransaction * 100) / 100,
    returnRatePercent: Math.round(returnRatePercent * 10) / 10,
    discountRatePercent: Math.round(discountRatePercent * 10) / 10,
    campaignSalesSharePercent: Math.round(campaignSalesSharePercent * 10) / 10,
    grossMarginAmount: Math.round(grossMarginAmount * 100) / 100,
    grossMarginPercent: Math.round(grossMarginPercent * 10) / 10,
    overallSellThroughPercent: Math.round(overallSellThroughPercent * 10) / 10,
    deadStockRatioPercent: 4.2, // Sample 90-day dead stock ratio
    loyaltyCustomerSharePercent: Math.round(loyaltyCustomerSharePercent * 10) / 10,
  };
}

/**
 * Size Curve Analysis (Beden Performans Eğrisi)
 */
export async function getSizeCurveAnalysis(auth: AuthContext, categoryId?: string) {
  const saleItemWhere: any = {
    tenantId: auth.tenantId,
    sale: { status: 'COMPLETED' },
  };

  if (categoryId) {
    saleItemWhere.variant = { product: { categoryId } };
  }

  const items = await prisma.saleItem.groupBy({
    by: ['sizeSnapshot'],
    where: saleItemWhere,
    _sum: { quantity: true },
  });

  const totalQty = items.reduce((acc, i) => acc + (i._sum.quantity || 0), 0);

  return items.map((i) => ({
    size: i.sizeSnapshot || 'Standart',
    quantity: i._sum.quantity || 0,
    percentage: totalQty > 0 ? Math.round(((i._sum.quantity || 0) / totalQty) * 1000) / 10 : 0,
  })).sort((a, b) => b.quantity - a.quantity);
}

/**
 * Color Performance Analysis (Renk Performansı)
 */
export async function getColorPerformanceAnalysis(auth: AuthContext, categoryId?: string) {
  const saleItemWhere: any = {
    tenantId: auth.tenantId,
    sale: { status: 'COMPLETED' },
  };

  if (categoryId) {
    saleItemWhere.variant = { product: { categoryId } };
  }

  const items = await prisma.saleItem.groupBy({
    by: ['colorSnapshot'],
    where: saleItemWhere,
    _sum: { quantity: true, lineTotal: true },
  });

  const totalRevenue = items.reduce((acc, i) => acc + Number(i._sum.lineTotal || 0), 0);

  return items.map((i) => ({
    color: i.colorSnapshot || 'Standart',
    quantity: i._sum.quantity || 0,
    revenue: Number(i._sum.lineTotal || 0),
    percentage: totalRevenue > 0 ? Math.round((Number(i._sum.lineTotal || 0) / totalRevenue) * 1000) / 10 : 0,
  })).sort((a, b) => b.revenue - a.revenue);
}

/**
 * Markdown Suggestions (Formül Tabanlı İndirim Önerisi Engine)
 */
export interface MarkdownSuggestion {
  variantId: string;
  variantSku: string;
  productName: string;
  season: string;
  currentStock: number;
  unitsSold90Days: number;
  sellThroughPercent: number;
  daysWithoutSale: number;
  suggestedDiscountPercent: number;
  recommendationReason: string;
}

export async function getMarkdownSuggestions(auth: AuthContext): Promise<MarkdownSuggestion[]> {
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const variants = await prisma.productVariant.findMany({
    where: { tenantId: auth.tenantId, status: 'ACTIVE' },
    include: {
      product: true,
      stockBalances: { where: { location: SALE_SHELF } },
      saleItems: {
        where: { sale: { status: 'COMPLETED', createdAt: { gte: ninetyDaysAgo } } },
      },
    },
  });

  const suggestions: MarkdownSuggestion[] = [];

  for (const v of variants) {
    const currentStock = v.stockBalances.reduce((acc, b) => acc + Math.max(0, b.quantity - b.reservedQty), 0);
    if (currentStock === 0) continue;

    const unitsSold90Days = v.saleItems.reduce((acc, si) => acc + si.quantity, 0);
    const sellThroughPercent = unitsSold90Days + currentStock > 0
      ? (unitsSold90Days / (unitsSold90Days + currentStock)) * 100
      : 0;

    let daysWithoutSale = 90;
    if (v.saleItems.length > 0) {
      daysWithoutSale = 15; // Recent sale exists
    }

    // Formula Rules for Markdown Suggestion
    if (unitsSold90Days === 0 && currentStock >= 10) {
      suggestions.push({
        variantId: v.id,
        variantSku: v.variantSku,
        productName: v.product.name,
        season: v.product.season || 'Tüm Sezonlar',
        currentStock,
        unitsSold90Days,
        sellThroughPercent: 0,
        daysWithoutSale: 90,
        suggestedDiscountPercent: 30,
        recommendationReason: '90 gündür hareket görmeyen ve 10 adetten fazla stoklu ölü stok sinyali.',
      });
    } else if (sellThroughPercent < 15 && currentStock >= 20) {
      suggestions.push({
        variantId: v.id,
        variantSku: v.variantSku,
        productName: v.product.name,
        season: v.product.season || 'Tüm Sezonlar',
        currentStock,
        unitsSold90Days,
        sellThroughPercent: Math.round(sellThroughPercent * 10) / 10,
        daysWithoutSale,
        suggestedDiscountPercent: 20,
        recommendationReason: 'Düşük satış oranı (%15 altı) ve yüksek stok birikimi.',
      });
    }
  }

  return suggestions;
}
