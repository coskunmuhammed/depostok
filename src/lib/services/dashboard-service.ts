import { prisma } from '@/lib/prisma';
import { MOVEMENT_LABELS } from '@/lib/movement-labels';
import { labelFor } from '@/lib/status-labels';
import { Decimal } from '@prisma/client/runtime/library';

export interface DashboardSummaryParams {
  tenantId: string;
  warehouseId?: string;
  dateFrom?: string;
  dateTo?: string;
  /** Whether the reader may see cost (COST_VIEW); without it the stock cost total and the cost distributions are left out. */
  costVisible?: boolean;
}

export async function getDashboardSummary({
  tenantId,
  warehouseId,
  dateFrom,
  dateTo,
  costVisible = false,
}: DashboardSummaryParams) {
  const whereWarehouse = warehouseId ? { warehouseId } : {};
  const whereTenant = { tenantId };

  // 1. Stock Balances Aggregation
  const balances = await prisma.stockBalance.findMany({
    where: {
      tenantId,
      ...(warehouseId ? { location: { warehouseId } } : {}),
      variant: { product: { isDeleted: false } },
    },
    include: {
      location: true,
      variant: {
        include: {
          product: {
            include: {
              category: true,
              brand: true,
            },
          },
        },
      },
    },
  });

  let totalPhysicalStock = 0;
  let totalSellableStock = 0;
  let totalReservedStock = 0;
  let totalQuarantineStock = 0;
  let totalStockCost = 0;
  let potentialSalesValue = 0;
  let negativeStockCount = 0;

  const categoryCostMap: Record<string, number> = {};
  const brandCostMap: Record<string, number> = {};

  balances.forEach((bal) => {
    const qty = bal.quantity || 0;
    const reserved = bal.reservedQty || 0;

    totalPhysicalStock += qty;
    totalReservedStock += reserved;

    if (qty < 0) {
      negativeStockCount++;
    }

    if (bal.location?.isQuarantine || bal.location?.locationPurpose === 'QUARANTINE') {
      totalQuarantineStock += qty;
    } else if (bal.location?.isSellable) {
      totalSellableStock += qty;
    }

    const unitCost = Number(bal.variant.costPrice || bal.variant.product.purchasePrice || 0);
    const salePrice = Number(bal.variant.salePrice || bal.variant.product.salePrice || 0);

    const costVal = qty * unitCost;
    const saleVal = qty * salePrice;

    totalStockCost += costVal;
    potentialSalesValue += saleVal;

    const catName = bal.variant.product.category?.name || 'Diğer / Kategorisiz';
    const brandName = bal.variant.product.brand?.name || 'Markasız';

    categoryCostMap[catName] = (categoryCostMap[catName] || 0) + costVal;
    brandCostMap[brandName] = (brandCostMap[brandName] || 0) + costVal;
  });

  // 2. Critical & Out of stock Variants
  const variants = await prisma.productVariant.findMany({
    where: {
      tenantId,
      product: { isDeleted: false },
    },
    include: {
      product: true,
      stockBalances: whereWarehouse ? { where: { location: { warehouseId } } } : true,
    },
  });

  let criticalStockCount = 0;
  let outOfStockCount = 0;

  variants.forEach((v) => {
    const sumQty = v.stockBalances.reduce((acc, sb) => acc + sb.quantity, 0);
    if (sumQty <= 0) {
      outOfStockCount++;
    } else if (sumQty <= (v.product.criticalStockLevel ?? 5)) {
      criticalStockCount++;
    }
  });

  // 3. Operational Pending Counts
  const [
    pendingPO,
    pendingGoodsReceipts,
    pendingCountSessions,
    invoiceMatchErrors,
  ] = await Promise.all([
    prisma.purchaseOrder.count({
      where: {
        tenantId,
        status: { in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT'] },
        ...(warehouseId ? { warehouseId } : {}),
      },
    }),
    prisma.goodsReceipt.count({
      where: {
        tenantId,
        status: { in: ['DRAFT', 'IN_PROGRESS'] },
        ...(warehouseId ? { warehouseId } : {}),
      },
    }),
    prisma.countSession.count({
      where: {
        tenantId,
        status: { in: ['DRAFT', 'IN_PROGRESS', 'PAUSED', 'WAITING_APPROVAL'] },
        ...(warehouseId ? { warehouseId } : {}),
      },
    }),
    prisma.invoiceRecord.count({
      where: {
        tenantId,
        status: { in: ['PRICE_MISMATCH', 'QUANTITY_MISMATCH', 'TAX_MISMATCH', 'MULTIPLE_MISMATCH', 'MANUAL_REVIEW'] },
      },
    }),
  ]);

  // 4. Today In / Out Movements
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayReceipts = await prisma.goodsReceiptItem.aggregate({
    where: {
      tenantId,
      receipt: { createdAt: { gte: todayStart } },
    },
    _sum: { acceptedQuantity: true },
  });

  const todayDispatches = await prisma.stockMovementItem.aggregate({
    where: {
      tenantId,
      movement: {
        createdAt: { gte: todayStart },
        type: { in: ['SATIS', 'TEDARIKCI_IADE', 'DEPO_TO_MAGAZA', 'DISPOSAL'] },
      },
    },
    _sum: { quantity: true },
  });

  // 5. Recent Activity Stream
  const recentMovements = await prisma.stockMovement.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    take: 5,
    include: { createdBy: true },
  });

  const activityStream = recentMovements.map((m) => ({
    id: m.id,
    type: m.type,
    title: `Stok Hareketi: ${labelFor(MOVEMENT_LABELS, m.type)}`,
    description: m.notes || `Belge No: ${m.movementNumber}`,
    user: m.createdBy?.name || 'Sistem',
    date: m.createdAt,
    documentNo: m.movementNumber,
    linkHref: '/stock-control',
    severity: m.type === 'MAL_KABUL' ? 'success' : 'info',
  }));

  return {
    totalPhysicalStock,
    totalSellableStock,
    totalReservedStock,
    totalQuarantineStock,
    // undefined, so that a JSON answer leaves these keys out.
    totalStockCost: costVisible ? totalStockCost : undefined,
    potentialSalesValue,
    criticalStockCount,
    outOfStockCount,
    negativeStockCount,
    todayReceivedQty: todayReceipts._sum.acceptedQuantity || 0,
    todayDispatchedQty: todayDispatches._sum.quantity || 0,
    pendingPO,
    pendingGoodsReceipts,
    pendingCountSessions,
    invoiceMatchErrors,
    categoryDistribution: costVisible ? Object.entries(categoryCostMap).map(([name, value]) => ({ name, value })) : undefined,
    brandDistribution: costVisible ? Object.entries(brandCostMap).map(([name, value]) => ({ name, value })) : undefined,
    activityStream,
  };
}
