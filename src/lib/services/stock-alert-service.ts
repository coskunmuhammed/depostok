import { prisma } from '@/lib/prisma';

export interface SmartAlertItem {
  variantId: string;
  productName: string;
  variantSku: string;
  barcode: string;
  sellableQuantity: number;
  openPoQuantity: number;
  averageDailyOutflow: number;
  daysUntilStockout: number | null;
  reorderPoint: number;
  recommendedOrderQuantity: number;
  alertType: 'CRITICAL_STOCK' | 'DEAD_STOCK' | 'SIZE_IMBALANCE' | 'REORDER_RECOMMENDED';
  explanation: string;
}

export async function calculateSmartStockAlerts(tenantId: string, daysWindow = 30): Promise<SmartAlertItem[]> {
  const windowStartDate = new Date();
  windowStartDate.setDate(windowStartDate.getDate() - daysWindow);

  // 1. Fetch Variants with Sellable Stock and Open POs
  const variants = await prisma.productVariant.findMany({
    where: {
      tenantId,
      product: { isDeleted: false },
    },
    include: {
      product: true,
      barcodes: { take: 1 },
      stockBalances: {
        include: { location: true },
      },
      poItems: {
        where: {
          purchaseOrder: {
            status: { in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT'] },
          },
        },
      },
    },
  });

  const outflows = await prisma.stockMovementItem.groupBy({
    by: ['variantId'],
    where: {
      tenantId,
      variant: { product: { isDeleted: false } },
      movement: {
        createdAt: { gte: windowStartDate },
        type: { in: ['SATIS', 'TEDARIKCI_IADE', 'DEPO_TO_MAGAZA', 'DISPOSAL'] },
      },
    },
    _sum: { quantity: true },
  });
  const outflowByVariant = new Map(outflows.map((o) => [o.variantId, o._sum.quantity || 0]));

  const alerts: SmartAlertItem[] = [];

  for (const variant of variants) {
    // Only count sellable locations (exclude quarantine)
    const sellableQuantity = variant.stockBalances
      .filter((sb) => sb.location?.isSellable && !sb.location?.isQuarantine)
      .reduce((acc, sb) => acc + (sb.quantity || 0), 0);

    const openPoQuantity = variant.poItems.reduce(
      (acc, item) => acc + (item.orderedQuantity - item.receivedQuantity),
      0
    );

    const totalOutflow = outflowByVariant.get(variant.id) || 0;
    const averageDailyOutflow = Math.max(0, totalOutflow / daysWindow);

    let daysUntilStockout: number | null = null;
    if (averageDailyOutflow > 0) {
      daysUntilStockout = Math.round(sellableQuantity / averageDailyOutflow);
    }

    const supplierLeadTimeDays = 7;
    const safetyStock = variant.product.criticalStockLevel ?? 5;
    const targetStock = variant.product.minOrderLevel || 20;

    const reorderPoint = Math.ceil(averageDailyOutflow * supplierLeadTimeDays + safetyStock);
    const rawOrderQty = targetStock - sellableQuantity - openPoQuantity;
    const recommendedOrderQuantity = Math.max(0, rawOrderQty);

    const barcode = variant.barcodes[0]?.code || variant.variantSku;

    // Check conditions for alert generation
    if (sellableQuantity <= safetyStock) {
      const daysText = daysUntilStockout !== null ? `${daysUntilStockout} gün içinde` : 'kısa sürede';
      alerts.push({
        variantId: variant.id,
        productName: variant.product.name,
        variantSku: variant.variantSku,
        barcode,
        sellableQuantity,
        openPoQuantity,
        averageDailyOutflow: Number(averageDailyOutflow.toFixed(2)),
        daysUntilStockout,
        reorderPoint,
        recommendedOrderQuantity,
        alertType: 'CRITICAL_STOCK',
        explanation: `Veri tabanlı öneri: Son ${daysWindow} gündeki çıkış hızına (${averageDailyOutflow.toFixed(1)} adet/gün) göre ${daysText} tükenecek. Yeniden sipariş önerisi: ${recommendedOrderQuantity} adet.`,
      });
    } else if (totalOutflow === 0 && sellableQuantity > 10) {
      alerts.push({
        variantId: variant.id,
        productName: variant.product.name,
        variantSku: variant.variantSku,
        barcode,
        sellableQuantity,
        openPoQuantity,
        averageDailyOutflow: 0,
        daysUntilStockout: null,
        reorderPoint,
        recommendedOrderQuantity: 0,
        alertType: 'DEAD_STOCK',
        explanation: `Veri tabanlı öneri: Bu ürün son ${daysWindow} gündür hareket görmedi (Ölü Stok). Miktar: ${sellableQuantity} adet.`,
      });
    }
  }

  return alerts;
}
