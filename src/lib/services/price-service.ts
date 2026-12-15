import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';

export interface ResolvePriceInput {
  tenantId: string;
  variantId: string;
  branchId?: string;
  customerId?: string;
  customerGroupId?: string;
  date?: Date;
}

export interface ResolvedPriceResult {
  variantId: string;
  resolvedPrice: number;
  compareAtPrice: number | null;
  priceListId: string | null;
  priceListName: string | null;
  source: 'CUSTOMER_GROUP' | 'BRANCH' | 'TENANT_DEFAULT' | 'VARIANT_DEFAULT';
  currency: string;
}

/**
 * Server-side Source of Truth for Resolving Retail Price
 * Hierarchy:
 * 1. Customer / CustomerGroup Price List (if assigned and active)
 * 2. Branch Specific Price List (if assigned and active)
 * 3. Tenant Default Price List (branchId = null, customerGroupId = null, status = ACTIVE)
 * 4. ProductVariant Default salePrice
 */
export async function resolveRetailPrice(input: ResolvePriceInput): Promise<ResolvedPriceResult> {
  const targetDate = input.date || new Date();

  // 1. Fetch ProductVariant default
  const variant = await prisma.productVariant.findUnique({
    where: { id: input.variantId },
    include: { product: true },
  });

  if (!variant) {
    throw new AppError(`Varyant bulunamadı: "${input.variantId}"`);
  }

  const defaultVariantPrice = Number(variant.salePrice ?? variant.product.salePrice ?? 0);

  // Determine Customer Group if customerId is provided but customerGroupId is missing
  let resolvedGroupId = input.customerGroupId;
  if (!resolvedGroupId && input.customerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: input.customerId },
      select: { customerGroupId: true },
    });
    if (customer?.customerGroupId) {
      resolvedGroupId = customer.customerGroupId;
    }
  }

  // 2. Query all candidate active price lists for this tenant
  const activePriceLists = await prisma.priceList.findMany({
    where: {
      tenantId: input.tenantId,
      status: 'ACTIVE',
      OR: [
        { startAt: null, endAt: null },
        { startAt: { lte: targetDate }, endAt: { gte: targetDate } },
        { startAt: { lte: targetDate }, endAt: null },
        { startAt: null, endAt: { gte: targetDate } },
      ],
    },
    include: {
      items: {
        where: {
          variantId: input.variantId,
          OR: [
            { validFrom: null, validTo: null },
            { validFrom: { lte: targetDate }, validTo: { gte: targetDate } },
            { validFrom: { lte: targetDate }, validTo: null },
            { validFrom: null, validTo: { gte: targetDate } },
          ],
        },
      },
    },
    orderBy: { priority: 'desc' },
  });

  // Priority 1: Customer Group Price List
  if (resolvedGroupId) {
    const groupPrice = (
      await customerGroupPrices(prisma, {
        tenantId: input.tenantId,
        customerGroupId: resolvedGroupId,
        branchId: input.branchId ?? null,
        variantIds: [input.variantId],
        date: targetDate,
      })
    ).get(input.variantId);
    if (groupPrice) {
      return {
        variantId: input.variantId,
        resolvedPrice: groupPrice.price,
        compareAtPrice: groupPrice.compareAtPrice,
        priceListId: groupPrice.priceListId,
        priceListName: groupPrice.priceListName,
        source: 'CUSTOMER_GROUP',
        currency: groupPrice.currency,
      };
    }
  }

  // Priority 2: Branch Specific Price List
  if (input.branchId) {
    const branchList = activePriceLists.find((pl) => pl.branchId === input.branchId && pl.items.length > 0);
    if (branchList && branchList.items[0]) {
      const item = branchList.items[0];
      return {
        variantId: input.variantId,
        resolvedPrice: Number(item.price),
        compareAtPrice: item.compareAtPrice ? Number(item.compareAtPrice) : null,
        priceListId: branchList.id,
        priceListName: branchList.name,
        source: 'BRANCH',
        currency: branchList.currency,
      };
    }
  }

  // Priority 3: Tenant Default Price List (no branch, no group)
  const defaultList = activePriceLists.find(
    (pl) => !pl.branchId && !pl.customerGroupId && pl.items.length > 0
  );
  if (defaultList && defaultList.items[0]) {
    const item = defaultList.items[0];
    return {
      variantId: input.variantId,
      resolvedPrice: Number(item.price),
      compareAtPrice: item.compareAtPrice ? Number(item.compareAtPrice) : null,
      priceListId: defaultList.id,
      priceListName: defaultList.name,
      source: 'TENANT_DEFAULT',
      currency: defaultList.currency,
    };
  }

  // Priority 4: Fallback to ProductVariant default salePrice
  return {
    variantId: input.variantId,
    resolvedPrice: defaultVariantPrice,
    compareAtPrice: null,
    priceListId: null,
    priceListName: null,
    source: 'VARIANT_DEFAULT',
    currency: 'TRY',
  };
}

export interface GroupListPrice {
  price: number;
  compareAtPrice: number | null;
  priceListId: string;
  priceListName: string;
  currency: string;
}

/**
 * The price each variant takes from a customer group's price lists: an ACTIVE list of the group whose dates
 * cover `date`, holding an item whose own dates cover it. A list bound to a branch prices only at `branchId`;
 * with `branchId` null, no branch-bound list prices. Where several lists price a variant, the highest
 * priority wins, then the newest list. A variant no list prices is left out of the map.
 */
export async function customerGroupPrices(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    customerGroupId: string;
    branchId: string | null;
    variantIds: string[];
    date?: Date;
    currency?: string;
  }
): Promise<Map<string, GroupListPrice>> {
  const date = input.date ?? new Date();
  const items = await db.priceListItem.findMany({
    where: {
      variantId: { in: input.variantIds },
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
        { OR: [{ validTo: null }, { validTo: { gte: date } }] },
      ],
      // PriceListItem has no row level security, so the tenant is held through the list.
      priceList: {
        tenantId: input.tenantId,
        customerGroupId: input.customerGroupId,
        status: 'ACTIVE',
        currency: input.currency,
        // The branch goes in only when known: Prisma reads `branchId: undefined` as no condition, every branch.
        OR: [{ branchId: null }, ...(input.branchId ? [{ branchId: input.branchId }] : [])],
        AND: [
          { OR: [{ startAt: null }, { startAt: { lte: date } }] },
          { OR: [{ endAt: null }, { endAt: { gte: date } }] },
        ],
      },
    },
    include: { priceList: { select: { id: true, name: true, currency: true, priority: true, createdAt: true } } },
  });

  items.sort(
    (a, b) =>
      b.priceList.priority - a.priceList.priority || b.priceList.createdAt.getTime() - a.priceList.createdAt.getTime()
  );
  const prices = new Map<string, GroupListPrice>();
  for (const item of items) {
    if (prices.has(item.variantId)) continue;
    prices.set(item.variantId, {
      price: Number(item.price),
      compareAtPrice: item.compareAtPrice ? Number(item.compareAtPrice) : null,
      priceListId: item.priceList.id,
      priceListName: item.priceList.name,
      currency: item.priceList.currency,
    });
  }
  return prices;
}

/**
 * Create or Update PriceList
 */
export async function createPriceList(auth: AuthContext, data: {
  name: string;
  code: string;
  currency?: string;
  priority?: number;
  startAt?: Date;
  endAt?: Date;
  branchId?: string;
  customerGroupId?: string;
  status?: string;
  items?: { variantId: string; price: number; compareAtPrice?: number; validFrom?: Date; validTo?: Date }[];
}) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions?.includes('PRICE_LIST_MANAGE')) {
    throw new AppError('Fiyat listesi oluşturma yetkiniz bulunmamaktadır (PRICE_LIST_MANAGE).', 403);
  }

  if (!data.name?.trim() || !data.code?.trim()) {
    throw new AppError('Fiyat listesi adı ve kodu zorunludur.');
  }
  if (data.items?.some((i) => !Number.isFinite(i.price) || i.price < 0)) {
    throw new AppError('Liste fiyatları 0 veya daha büyük olmalıdır.');
  }
  await requireTenantRows(prisma, auth.tenantId, 'branch', data.branchId);
  await requireTenantRows(prisma, auth.tenantId, 'customerGroup', data.customerGroupId);
  await requireTenantRows(prisma, auth.tenantId, 'productVariant', data.items?.map((i) => i.variantId));

  return await prisma.priceList.create({
    data: {
      tenantId: auth.tenantId,
      name: data.name,
      code: data.code,
      currency: data.currency || 'TRY',
      priority: data.priority || 0,
      startAt: data.startAt || null,
      endAt: data.endAt || null,
      branchId: data.branchId || null,
      customerGroupId: data.customerGroupId || null,
      status: data.status || 'ACTIVE',
      items: data.items
        ? {
            create: data.items.map((i) => ({
              variantId: i.variantId,
              price: i.price,
              compareAtPrice: i.compareAtPrice || null,
              validFrom: i.validFrom || null,
              validTo: i.validTo || null,
            })),
          }
        : undefined,
    },
    include: { items: true },
  });
}

/**
 * Execute Bulk Price Update across variants with Preview and Audit Logging
 */
export interface BulkPriceUpdateInput {
  action: 'PERCENT_INCREASE' | 'PERCENT_DECREASE' | 'FIXED_INCREASE' | 'FIXED_DECREASE' | 'SET_PRICE';
  value: number;
  brandId?: string;
  categoryId?: string;
  season?: string;
  reason: string;
  previewOnly?: boolean;
}

export async function executeBulkPriceUpdate(auth: AuthContext, input: BulkPriceUpdateInput) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions?.includes('PRICE_LIST_MANAGE')) {
    throw new AppError('Toplu fiyat güncelleme yetkiniz bulunmamaktadır.', 403);
  }

  if (!Number.isFinite(input.value) || input.value < 0 || (input.action === 'PERCENT_DECREASE' && input.value > 100)) {
    throw new AppError('Geçersiz değer: fiyat eksiye düşemez.');
  }
  if (!input.previewOnly && !input.reason?.trim()) {
    throw new AppError('Toplu fiyat güncelleme için gerekçe zorunludur.');
  }

  // Build variant filter
  const whereFilter: any = {
    tenantId: auth.tenantId,
    status: 'ACTIVE',
  };

  if (input.brandId || input.categoryId || input.season) {
    whereFilter.product = {};
    if (input.brandId) whereFilter.product.brandId = input.brandId;
    if (input.categoryId) whereFilter.product.categoryId = input.categoryId;
    if (input.season) whereFilter.product.season = input.season;
  }

  const variants = await prisma.productVariant.findMany({
    where: whereFilter,
    include: { product: true },
  });

  const previewItems = variants.map((v) => {
    const currentPrice = Number(v.salePrice ?? v.product.salePrice ?? 0);
    let newPrice = currentPrice;

    if (input.action === 'PERCENT_INCREASE') {
      newPrice = currentPrice * (1 + input.value / 100);
    } else if (input.action === 'PERCENT_DECREASE') {
      newPrice = currentPrice * (1 - input.value / 100);
    } else if (input.action === 'FIXED_INCREASE') {
      newPrice = currentPrice + input.value;
    } else if (input.action === 'FIXED_DECREASE') {
      newPrice = Math.max(0, currentPrice - input.value);
    } else if (input.action === 'SET_PRICE') {
      newPrice = input.value;
    }

    newPrice = Math.round(newPrice * 100) / 100;

    return {
      variantId: v.id,
      variantSku: v.variantSku,
      productName: v.product.name,
      oldPrice: currentPrice,
      newPrice,
      priceDiff: newPrice - currentPrice,
    };
  });

  if (input.previewOnly) {
    return {
      totalAffectedVariants: previewItems.length,
      oldTotalSum: previewItems.reduce((acc, i) => acc + i.oldPrice, 0),
      newTotalSum: previewItems.reduce((acc, i) => acc + i.newPrice, 0),
      previewItems,
    };
  }

  // Execute actual database updates inside a transaction
  return await prisma.$transaction(async (tx) => {
    for (const item of previewItems) {
      await tx.productVariant.update({
        where: { id: item.variantId },
        data: { salePrice: item.newPrice },
      });

      // Log PriceHistory
      await tx.priceHistory.create({
        data: {
          tenantId: auth.tenantId,
          variantId: item.variantId,
          oldPrice: item.oldPrice,
          newPrice: item.newPrice,
          changedById: auth.userId,
          changeReason: input.reason,
        },
      });
    }

    // Create AuditLog
    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'BULK_PRICE_UPDATE',
        entity: 'ProductVariant',
        details: {
          affectedCount: previewItems.length,
          action: input.action,
          value: input.value,
          reason: input.reason,
        },
      },
    });

    return {
      success: true,
      totalUpdatedVariants: previewItems.length,
    };
  });
}
