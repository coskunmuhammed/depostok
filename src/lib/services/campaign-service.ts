import { prisma } from '@/lib/prisma';
import { CampaignType, CampaignStatus } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';

export interface CartItemInput {
  variantId: string;
  quantity: number;
  manualDiscountAmount?: number;
  sourceLocationId?: string;
}

export interface CalculatedCartLine {
  variantId: string;
  barcode: string;
  productName: string;
  variantSku: string;
  size?: string;
  color?: string;
  quantity: number;
  originalUnitPrice: number;
  effectiveUnitPrice: number;
  discountAmount: number;
  campaignDiscountAmount: number;
  manualDiscountAmount: number;
  campaignId?: string;
  campaignName?: string;
  vatRate: number;
  vatAmount: number;
  lineTotal: number;
  costPrice?: number;
  sourceLocationId?: string;
}

export interface CartCalculationResult {
  subtotal: number;
  totalCampaignDiscount: number;
  totalManualDiscount: number;
  totalDiscount: number;
  vatAmount: number;
  finalAmount: number;
  items: CalculatedCartLine[];
  appliedCampaigns: Array<{ id: string; name: string; discount: number }>;
}

/**
 * Server-side Source of Truth for retail cart & campaign promotion calculations
 */
export async function calculateRetailCart(
  tenantId: string,
  cartItems: CartItemInput[]
): Promise<CartCalculationResult> {
  if (!cartItems || cartItems.length === 0) {
    return {
      subtotal: 0,
      totalCampaignDiscount: 0,
      totalManualDiscount: 0,
      totalDiscount: 0,
      vatAmount: 0,
      finalAmount: 0,
      items: [],
      appliedCampaigns: [],
    };
  }

  // 1. Fetch Variants with Products, Categories & Brands
  const variantIds = cartItems.map((i) => i.variantId);
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds }, tenantId, status: 'ACTIVE' },
    include: {
      product: {
        include: {
          category: true,
          brand: true,
        },
      },
    },
  });

  const variantMap = new Map(variants.map((v) => [v.id, v]));

  // 2. Fetch Active Campaigns sorted by priority DESC
  const now = new Date();
  const activeCampaigns = await prisma.campaign.findMany({
    where: {
      tenantId,
      status: CampaignStatus.ACTIVE,
      startAt: { lte: now },
      OR: [{ endAt: null }, { endAt: { gte: now } }],
    },
    orderBy: { priority: 'desc' },
  });

  // 3. Initialize Line Calculations
  const lines: CalculatedCartLine[] = [];
  let rawSubtotal = 0;

  for (const item of cartItems) {
    const v = variantMap.get(item.variantId);
    if (!v || !v.product || v.product.isDeleted) {
      throw new AppError(`Geçersiz veya silinmiş ürün/varyant (ID: ${item.variantId})`);
    }

    const unitPrice = Number(v.salePrice || 0);
    const lineSubtotal = unitPrice * item.quantity;
    rawSubtotal += lineSubtotal;

    lines.push({
      variantId: v.id,
      barcode: v.variantSku,
      productName: v.product.name,
      variantSku: v.variantSku,
      size: v.size || undefined,
      color: v.color || undefined,
      quantity: item.quantity,
      originalUnitPrice: unitPrice,
      effectiveUnitPrice: unitPrice,
      discountAmount: 0,
      campaignDiscountAmount: 0,
      manualDiscountAmount: item.manualDiscountAmount || 0,
      vatRate: Number(v.product.vatRate || 20),
      vatAmount: 0,
      lineTotal: lineSubtotal,
      costPrice: v.costPrice ? Number(v.costPrice) : undefined,
      sourceLocationId: item.sourceLocationId,
    });
  }

  // 4. Apply Campaigns
  const appliedCampaignsMap = new Map<string, { id: string; name: string; discount: number }>();

  for (const campaign of activeCampaigns) {
    const rules = (campaign.rules || {}) as any;
    const actions = (campaign.actions || {}) as any;

    if (campaign.type === CampaignType.PERCENT_DISCOUNT) {
      const percent = Number(actions.discountPercent || 0);
      if (percent > 0) {
        for (const line of lines) {
          if (!line.campaignId || campaign.stackable) {
            const lineDisc = (line.lineTotal * percent) / 100;
            line.campaignDiscountAmount += lineDisc;
            line.campaignId = campaign.id;
            line.campaignName = campaign.name;

            const currentApplied = appliedCampaignsMap.get(campaign.id) || {
              id: campaign.id,
              name: campaign.name,
              discount: 0,
            };
            currentApplied.discount += lineDisc;
            appliedCampaignsMap.set(campaign.id, currentApplied);
          }
        }
      }
    } else if (campaign.type === CampaignType.CART_THRESHOLD_DISCOUNT) {
      const threshold = Number(rules.minCartTotal || 0);
      const discountVal = Number(actions.discountAmount || 0);
      if (rawSubtotal >= threshold && discountVal > 0) {
        appliedCampaignsMap.set(campaign.id, {
          id: campaign.id,
          name: campaign.name,
          discount: discountVal,
        });

        // Distribute proportionally across lines
        for (const line of lines) {
          const ratio = line.lineTotal / (rawSubtotal || 1);
          line.campaignDiscountAmount += discountVal * ratio;
          line.campaignId = campaign.id;
          line.campaignName = campaign.name;
        }
      }
    } else if (campaign.type === CampaignType.BUY_X_GET_Y) {
      const buyQty = Number(rules.buyQuantity || 2);
      const getQty = Number(rules.getQuantity || 1);
      for (const line of lines) {
        if (line.quantity >= buyQty + getQty) {
          const freeUnits = Math.floor(line.quantity / (buyQty + getQty)) * getQty;
          const disc = freeUnits * line.originalUnitPrice;
          line.campaignDiscountAmount += disc;
          line.campaignId = campaign.id;
          line.campaignName = campaign.name;
          appliedCampaignsMap.set(campaign.id, {
            id: campaign.id,
            name: campaign.name,
            discount: disc,
          });
        }
      }
    } else if (campaign.type === CampaignType.CATEGORY_DISCOUNT) {
      const targetCatId = rules.categoryId;
      const percent = Number(actions.discountPercent || 0);
      if (targetCatId && percent > 0) {
        for (const line of lines) {
          const v = variantMap.get(line.variantId);
          if (v?.product.categoryId === targetCatId) {
            const lineDisc = (line.lineTotal * percent) / 100;
            line.campaignDiscountAmount += lineDisc;
            line.campaignId = campaign.id;
            line.campaignName = campaign.name;
            const currentApplied = appliedCampaignsMap.get(campaign.id) || {
              id: campaign.id,
              name: campaign.name,
              discount: 0,
            };
            currentApplied.discount += lineDisc;
            appliedCampaignsMap.set(campaign.id, currentApplied);
          }
        }
      }
    } else if (campaign.type === CampaignType.BRAND_DISCOUNT) {
      const targetBrandId = rules.brandId;
      const percent = Number(actions.discountPercent || 0);
      if (targetBrandId && percent > 0) {
        for (const line of lines) {
          const v = variantMap.get(line.variantId);
          if (v?.product.brandId === targetBrandId) {
            const lineDisc = (line.lineTotal * percent) / 100;
            line.campaignDiscountAmount += lineDisc;
            line.campaignId = campaign.id;
            line.campaignName = campaign.name;
            const currentApplied = appliedCampaignsMap.get(campaign.id) || {
              id: campaign.id,
              name: campaign.name,
              discount: 0,
            };
            currentApplied.discount += lineDisc;
            appliedCampaignsMap.set(campaign.id, currentApplied);
          }
        }
      }
    }
  }

  // 5. Finalize Line Totals & KDV
  let totalCampaignDiscount = 0;
  let totalManualDiscount = 0;
  let totalVatAmount = 0;
  let totalFinalAmount = 0;

  for (const line of lines) {
    line.discountAmount = line.campaignDiscountAmount + line.manualDiscountAmount;
    const discountedLineTotal = Math.max(0, line.lineTotal - line.discountAmount);
    line.effectiveUnitPrice = line.quantity > 0 ? discountedLineTotal / line.quantity : line.originalUnitPrice;
    line.lineTotal = discountedLineTotal;

    // VAT Calculation (Tax Included Formula: Base = Total / (1 + Rate/100))
    const base = discountedLineTotal / (1 + line.vatRate / 100);
    line.vatAmount = discountedLineTotal - base;

    totalCampaignDiscount += line.campaignDiscountAmount;
    totalManualDiscount += line.manualDiscountAmount;
    totalVatAmount += line.vatAmount;
    totalFinalAmount += discountedLineTotal;
  }

  return {
    subtotal: rawSubtotal,
    totalCampaignDiscount,
    totalManualDiscount,
    totalDiscount: totalCampaignDiscount + totalManualDiscount,
    vatAmount: totalVatAmount,
    finalAmount: totalFinalAmount,
    items: lines,
    appliedCampaigns: Array.from(appliedCampaignsMap.values()),
  };
}

/**
 * Manage Campaigns CRUD
 */
export async function createCampaign(tenantId: string, data: any) {
  return await prisma.campaign.create({
    data: {
      tenantId,
      name: data.name,
      code: data.code,
      description: data.description,
      type: data.type,
      status: data.status || CampaignStatus.ACTIVE,
      startAt: data.startAt ? new Date(data.startAt) : new Date(),
      endAt: data.endAt ? new Date(data.endAt) : null,
      priority: data.priority || 1,
      stackable: data.stackable || false,
      rules: data.rules || {},
      actions: data.actions || {},
    },
  });
}

export async function listCampaigns(tenantId: string) {
  return await prisma.campaign.findMany({
    where: { tenantId },
    orderBy: { priority: 'desc' },
  });
}
