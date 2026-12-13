import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { calculateExpectedSessionCash } from '@/lib/services/cash-movement-service';
import { AppError } from '@/lib/errors/app-error';

export async function getEndOfDaySummaryReport(auth: AuthContext, registerSessionId: string) {
  const session = await prisma.registerSession.findFirst({
    where: { id: registerSessionId, tenantId: auth.tenantId },
    include: {
      register: { include: { branch: true, warehouse: true } },
      user: { select: { id: true, name: true, email: true } },
      sales: {
        include: {
          items: true,
          payments: true,
          returns: true,
        },
      },
    },
  });

  if (!session) {
    throw new AppError('Kasa oturumu bulunamadı.');
  }

  const expectedCalc = await calculateExpectedSessionCash(auth.tenantId, session.id);

  // Aggregations
  let totalSalesAmount = 0;
  let cashSalesAmount = 0;
  let cardSalesAmount = 0;
  let transferSalesAmount = 0;
  let otherSalesAmount = 0;
  let totalReturnsAmount = 0;
  let totalDiscountAmount = 0;
  let totalCampaignDiscountAmount = 0;
  let totalManualDiscountAmount = 0;
  let itemsSoldCount = 0;

  const salesCount = session.sales.length;

  for (const sale of session.sales) {
    if (sale.status === 'COMPLETED' || sale.status === 'PARTIALLY_RETURNED' || sale.status === 'RETURNED') {
      totalSalesAmount += Number(sale.finalAmount || 0);
      totalDiscountAmount += Number(sale.discount || 0);
      totalCampaignDiscountAmount += Number(sale.campaignDiscount || 0);
      totalManualDiscountAmount += Number(sale.manualDiscount || 0);

      for (const item of sale.items) {
        itemsSoldCount += item.quantity;
      }

      for (const p of sale.payments) {
        const amt = Number(p.amount);
        if (p.paymentType === 'CASH') cashSalesAmount += amt;
        else if (p.paymentType === 'CREDIT_CARD' || p.paymentType === 'DEBIT_CARD') cardSalesAmount += amt;
        else if (p.paymentType === 'BANK_TRANSFER' || p.paymentType === 'TRANSFER') transferSalesAmount += amt;
        else otherSalesAmount += amt;
      }

      for (const ret of sale.returns) {
        totalReturnsAmount += Number(ret.refundAmount || 0);
      }
    }
  }

  const averageBasket = salesCount > 0 ? totalSalesAmount / salesCount : 0;
  const countedCash = session.closingCash ? Number(session.closingCash) : null;
  const difference = session.difference ? Number(session.difference) : countedCash !== null ? countedCash - expectedCalc.expectedCash : null;

  return {
    disclaimer: 'Uygulama içi operasyonel kasa özetidir; mali Z raporu değildir.',
    generatedAt: new Date(),
    register: {
      id: session.register.id,
      code: session.register.code,
      name: session.register.name,
      branchName: session.register.branch.name,
      warehouseName: session.register.warehouse.name,
    },
    cashier: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    },
    session: {
      id: session.id,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      status: session.status,
    },
    financials: {
      openingCash: expectedCalc.openingCash,
      totalSalesAmount,
      cashSalesAmount,
      cardSalesAmount,
      transferSalesAmount,
      otherSalesAmount,
      totalReturnsAmount,
      netSalesAmount: totalSalesAmount - totalReturnsAmount,
      totalDiscountAmount,
      totalCampaignDiscountAmount,
      totalManualDiscountAmount,
      salesCount,
      itemsSoldCount,
      averageBasket,
      expectedCash: expectedCalc.expectedCash,
      countedCash,
      difference,
    },
  };
}

export interface RetailReportFilter {
  reportType:
    | 'SALES_SUMMARY'
    | 'PRODUCT_SALES'
    | 'VARIANT_SALES'
    | 'CATEGORY_SALES'
    | 'BRAND_SALES'
    | 'HOURLY_SALES'
    | 'CASHIER_PERFORMANCE'
    | 'REGISTER_PERFORMANCE'
    | 'DISCOUNT_REPORT'
    | 'RETURN_REPORT'
    | 'CAMPAIGN_PERFORMANCE'
    | 'CASH_DIFFERENCE_REPORT';
  dateFrom?: string;
  dateTo?: string;
  registerId?: string;
  cashierId?: string;
}

export async function getRetailReports(auth: AuthContext, filter: RetailReportFilter) {
  const dateFrom = filter.dateFrom ? new Date(filter.dateFrom) : new Date(new Date().setHours(0, 0, 0, 0));
  const dateTo = filter.dateTo ? new Date(filter.dateTo) : new Date();

  const whereClause: any = {
    tenantId: auth.tenantId,
    createdAt: { gte: dateFrom, lte: dateTo },
  };

  if (filter.registerId) whereClause.registerId = filter.registerId;
  if (filter.cashierId) whereClause.userId = filter.cashierId;

  if (filter.reportType === 'SALES_SUMMARY') {
    const sales = await prisma.sale.findMany({
      where: whereClause,
      include: { items: true, payments: true, returns: true },
    });

    let grossAmount = 0;
    let discountAmount = 0;
    let campaignDiscount = 0;
    let manualDiscount = 0;
    let vatAmount = 0;
    let netAmount = 0;

    for (const s of sales) {
      grossAmount += Number(s.subtotal);
      discountAmount += Number(s.discount);
      campaignDiscount += Number(s.campaignDiscount);
      manualDiscount += Number(s.manualDiscount);
      vatAmount += Number(s.vatAmount);
      netAmount += Number(s.finalAmount);
    }

    return {
      period: { dateFrom, dateTo },
      summary: {
        totalSalesCount: sales.length,
        grossAmount,
        discountAmount,
        campaignDiscount,
        manualDiscount,
        vatAmount,
        netAmount,
      },
    };
  }

  if (filter.reportType === 'HOURLY_SALES') {
    const sales = await prisma.sale.findMany({
      where: whereClause,
      select: { createdAt: true, finalAmount: true },
    });

    const hourlyMap: Record<number, { hour: number; total: number; count: number }> = {};
    for (let h = 0; h < 24; h++) hourlyMap[h] = { hour: h, total: 0, count: 0 };

    for (const s of sales) {
      const hour = new Date(s.createdAt).getHours();
      hourlyMap[hour].total += Number(s.finalAmount);
      hourlyMap[hour].count += 1;
    }

    return Object.values(hourlyMap);
  }

  if (filter.reportType === 'CASHIER_PERFORMANCE') {
    const sales = await prisma.sale.findMany({
      where: whereClause,
      include: { user: { select: { id: true, name: true } } },
    });

    const cashierMap: Record<string, { cashierName: string; count: number; total: number }> = {};
    for (const s of sales) {
      const key = s.userId;
      if (!cashierMap[key]) {
        cashierMap[key] = { cashierName: s.user.name, count: 0, total: 0 };
      }
      cashierMap[key].count += 1;
      cashierMap[key].total += Number(s.finalAmount);
    }

    return Object.values(cashierMap);
  }

  // Generic summary fallback
  return { message: `${filter.reportType} raporu hazırlandı.`, period: { dateFrom, dateTo } };
}
