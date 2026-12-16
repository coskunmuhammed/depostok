import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { MovementType } from '@prisma/client';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';

// Damaged stock waits on a quarantine shelf and the till never sells it, so it must neither hide a store's shortage
// nor be offered as transfer stock from the main warehouse. Either quarantine column marks such a shelf, as in the
// return lookup, the overview and the stock screen.
function isSaleShelf(location: { isSellable: boolean; isQuarantine: boolean; locationPurpose: string }) {
  return location.isSellable && !location.isQuarantine && location.locationPurpose !== 'QUARANTINE';
}

export interface ReplenishmentSuggestion {
  variantId: string;
  variantSku: string;
  productName: string;
  size: string;
  color: string;
  categoryName: string;
  brandName: string;
  storeAvailableStock: number;
  warehouseAvailableStock: number;
  minStock: number;
  targetStock: number;
  reorderPoint: number;
  salesVelocity7Days: number;
  salesVelocity30Days: number;
  estimatedDaysToDepletion: number;
  incomingTransfers: number;
  suggestedTransferQty: number;
  status: 'REPLENISHMENT_NEEDED' | 'CRITICAL_STOCKOUT' | 'ADEQUATE' | 'WAREHOUSE_DEFICIT';
}

/**
 * Calculate Replenishment Suggestions from Main Warehouse to Store Branch
 */
export async function calculateReplenishmentSuggestions(
  auth: AuthContext,
  branchId: string,
  warehouseId?: string
): Promise<ReplenishmentSuggestion[]> {
  // 1. Identify store warehouse for branch.
  // A branch can also own the main warehouse, so the STORE type has to win; otherwise
  // main stock is read as store stock and nothing ever needs replenishing.
  const storeWarehouse =
    (await prisma.warehouse.findFirst({
      where: { tenantId: auth.tenantId, branchId, type: 'STORE' },
    })) ??
    (await prisma.warehouse.findFirst({
      where: { tenantId: auth.tenantId, branchId },
    }));

  if (!storeWarehouse) {
    throw new AppError('Şubeye bağlı mağaza deposu bulunamadı.');
  }

  // Identify main warehouse if not supplied
  let mainWarehouseId = warehouseId;
  if (!mainWarehouseId) {
    const mainWh = await prisma.warehouse.findFirst({
      where: { tenantId: auth.tenantId, type: 'MAIN_WAREHOUSE' },
    });
    mainWarehouseId = mainWh?.id || storeWarehouse.id;
  }

  // 2. Fetch all active ProductVariants
  const variants = await prisma.productVariant.findMany({
    where: { tenantId: auth.tenantId, status: 'ACTIVE' },
    include: {
      product: {
        include: { category: true, brand: true },
      },
      stockBalances: {
        include: { location: true },
      },
      replenishmentPolicies: {
        where: { branchId },
      },
    },
  });

  // 3. Fetch sales in last 30 days for velocity calculation
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentSaleItems = await prisma.saleItem.groupBy({
    by: ['variantId'],
    where: {
      tenantId: auth.tenantId,
      sale: {
        branchId,
        status: 'COMPLETED',
        createdAt: { gte: thirtyDaysAgo },
      },
    },
    _sum: { quantity: true },
  });

  const salesMap30 = new Map<string, number>();
  recentSaleItems.forEach((si) => salesMap30.set(si.variantId, si._sum.quantity || 0));

  const recent7SaleItems = await prisma.saleItem.groupBy({
    by: ['variantId'],
    where: {
      tenantId: auth.tenantId,
      sale: {
        branchId,
        status: 'COMPLETED',
        createdAt: { gte: sevenDaysAgo },
      },
    },
    _sum: { quantity: true },
  });

  const salesMap7 = new Map<string, number>();
  recent7SaleItems.forEach((si) => salesMap7.set(si.variantId, si._sum.quantity || 0));

  // 4. Fetch incoming pending transfers to store warehouse
  const incomingTransfers = await prisma.stockMovementItem.groupBy({
    by: ['variantId'],
    where: {
      tenantId: auth.tenantId,
      movement: {
        targetWarehouseId: storeWarehouse.id,
        status: 'PENDING',
      },
    },
    _sum: { quantity: true },
  });

  const incomingMap = new Map<string, number>();
  incomingTransfers.forEach((it) => incomingMap.set(it.variantId, it._sum.quantity || 0));

  const results: ReplenishmentSuggestion[] = [];

  for (const v of variants) {
    // Calculate store available stock
    const saleBalances = v.stockBalances.filter((b) => isSaleShelf(b.location));
    const storeBalances = saleBalances.filter((b) => b.location.warehouseId === storeWarehouse.id);
    const storeAvailable = storeBalances.reduce((acc, b) => acc + Math.max(0, b.quantity - b.reservedQty), 0);

    // Calculate main warehouse available stock
    const mainBalances = saleBalances.filter((b) => b.location.warehouseId === mainWarehouseId);
    const warehouseAvailable = mainBalances.reduce((acc, b) => acc + Math.max(0, b.quantity - b.reservedQty), 0);

    // Determine replenishment policy
    const policy = v.replenishmentPolicies[0] || {
      minStock: 5,
      targetStock: 30,
      reorderPoint: 10,
    };

    const minStock = policy.minStock;
    const targetStock = policy.targetStock;
    const reorderPoint = policy.reorderPoint;

    const sales7 = salesMap7.get(v.id) || 0;
    const sales30 = salesMap30.get(v.id) || 0;
    const dailyVelocity = sales30 > 0 ? sales30 / 30 : 0.1;
    const daysToDepletion = Math.round(storeAvailable / dailyVelocity);
    const incomingQty = incomingMap.get(v.id) || 0;

    // Replenishment Formula: targetNeed = targetStock - storeAvailable - incomingTransfers
    const rawNeed = Math.max(0, targetStock - storeAvailable - incomingQty);
    let suggestedTransferQty = 0;

    if (storeAvailable <= reorderPoint) {
      suggestedTransferQty = Math.min(rawNeed, warehouseAvailable);
    }

    let status: ReplenishmentSuggestion['status'] = 'ADEQUATE';
    if (storeAvailable === 0) {
      status = 'CRITICAL_STOCKOUT';
    } else if (storeAvailable <= reorderPoint && suggestedTransferQty > 0) {
      status = 'REPLENISHMENT_NEEDED';
    } else if (storeAvailable <= reorderPoint && warehouseAvailable === 0) {
      status = 'WAREHOUSE_DEFICIT';
    }

    if (suggestedTransferQty > 0 || storeAvailable <= reorderPoint) {
      results.push({
        variantId: v.id,
        variantSku: v.variantSku,
        productName: v.product.name,
        size: v.size,
        color: v.color,
        categoryName: v.product.category?.name || '',
        brandName: v.product.brand?.name || '',
        storeAvailableStock: storeAvailable,
        warehouseAvailableStock: warehouseAvailable,
        minStock,
        targetStock,
        reorderPoint,
        salesVelocity7Days: sales7,
        salesVelocity30Days: sales30,
        estimatedDaysToDepletion: daysToDepletion,
        incomingTransfers: incomingQty,
        suggestedTransferQty,
        status,
      });
    }
  }

  return results.sort((a, b) => a.storeAvailableStock - b.storeAvailableStock);
}

/**
 * Create DRAFT Transfer StockMovement from Replenishment Suggestions (Requires Manager Approval)
 */
export async function createDraftTransferFromReplenishment(
  auth: AuthContext,
  input: {
    sourceWarehouseId: string;
    targetWarehouseId: string;
    items: { variantId: string; quantity: number }[];
    notes?: string;
  }
) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions?.includes('REPLENISHMENT_CREATE')) {
    throw new AppError('Transfer önerisi taslağı oluşturma yetkiniz bulunmamaktadır.', 403);
  }

  if (input.items.length === 0) {
    throw new AppError('En az bir varyant seçilmelidir.');
  }

  return await prisma.$transaction(async (tx) => {
    await requireTenantRows(tx, auth.tenantId, 'warehouse', [input.sourceWarehouseId, input.targetWarehouseId]);
    await requireTenantRows(tx, auth.tenantId, 'productVariant', input.items.map((i) => i.variantId));

    const documentNo = await getNextDocumentNumber(tx, auth.tenantId, 'TRN' as any);

    const movement = await tx.stockMovement.create({
      data: {
        tenantId: auth.tenantId,
        movementNumber: documentNo,
        documentNo,
        type: MovementType.DEPO_TO_MAGAZA,
        status: 'PENDING',
        sourceWarehouseId: input.sourceWarehouseId,
        targetWarehouseId: input.targetWarehouseId,
        createdById: auth.userId,
        notes: input.notes || 'Otomatik Mağaza İkmal Önerisinden Oluşturulan Taslak Transfer',
        items: {
          create: input.items.map((i) => ({
            tenantId: auth.tenantId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        },
      },
      include: { items: true },
    });

    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'REPLENISHMENT_DRAFT_TRANSFER_CREATED',
        entity: 'StockMovement',
        entityId: movement.id,
        details: { itemCount: input.items.length, documentNo },
      },
    });

    return movement;
  });
}
