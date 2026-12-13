import { prisma } from '@/lib/prisma';
import { createNotification } from '@/lib/services/notification-service';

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
        // No DEPO_TO_MAGAZA: stock moved to a shop is still ours, and its sale would count it a second time.
        type: { in: ['SATIS', 'TEDARIKCI_IADE', 'DISPOSAL'] },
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
    } else if (sellableQuantity + openPoQuantity <= reorderPoint) {
      // Open orders count here so that a variant already ordered in sufficient quantity stays quiet.
      // Ordering up to one week of sales above the point, so that following the advice ends the alert.
      // Multiplied before dividing: a rounded daily average would push Math.ceil one unit too high.
      const weekOfSales = Math.ceil((totalOutflow * supplierLeadTimeDays) / daysWindow);
      const reorderQuantity = reorderPoint + weekOfSales - sellableQuantity - openPoQuantity;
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
        recommendedOrderQuantity: reorderQuantity,
        alertType: 'REORDER_RECOMMENDED',
        explanation: `Veri tabanlı öneri: Son ${daysWindow} gündeki çıkış hızına (${averageDailyOutflow.toFixed(1)} adet/gün) göre eldeki ve siparişteki toplam ${sellableQuantity + openPoQuantity} adet, yeniden sipariş noktasında veya altında (${reorderPoint} adet). Yeniden sipariş önerisi: ${reorderQuantity} adet.`,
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

  await notifyStockAlerts(tenantId, alerts);

  return alerts;
}

// One notification per variant and alert type for as long as the alert lasts. Once a variant leaves the
// alert, its old notification gives up the key, so the next drop is announced again.
async function notifyStockAlerts(tenantId: string, alerts: SmartAlertItem[]) {
  const pending = alerts
    .filter((a) => a.alertType === 'CRITICAL_STOCK' || a.alertType === 'REORDER_RECOMMENDED')
    .map((alert) => ({ alert, deduplicationKey: `SMART_STOCK_${alert.alertType}_${alert.variantId}` }));
  const keys = pending.map((p) => p.deduplicationKey);
  await prisma.notification.updateMany({
    where: { tenantId, deduplicationKey: { startsWith: 'SMART_STOCK_', notIn: keys } },
    data: { deduplicationKey: null },
  });
  if (pending.length === 0) return;

  // This runs on every stock screen load, so already announced variants are skipped with one query.
  const existing = await prisma.notification.findMany({
    where: { tenantId, deduplicationKey: { in: keys } },
    select: { deduplicationKey: true },
  });
  const announced = new Set(existing.map((n) => n.deduplicationKey));

  for (const { alert, deduplicationKey } of pending) {
    if (announced.has(deduplicationKey)) continue;
    const outOfStock = alert.sellableQuantity <= 0;
    await createNotification({
      tenantId,
      type: alert.alertType,
      severity: outOfStock ? 'CRITICAL' : 'WARNING',
      title:
        alert.alertType === 'REORDER_RECOMMENDED'
          ? 'YENİDEN SİPARİŞ ÖNERİSİ'
          : outOfStock ? 'STOK TÜKENDİ' : 'DÜŞÜK STOK UYARISI',
      message: `${alert.productName} (${alert.variantSku}): ${alert.explanation}`,
      entityType: 'ProductVariant',
      entityId: alert.variantId,
      deduplicationKey,
    });
  }
}
