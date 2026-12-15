import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';
import { canViewCost } from '@/lib/cost-visibility';

export async function lookupProductByBarcode(auth: AuthContext, barcodeCode: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const cleanCode = barcodeCode.trim();

    // Find Barcode record
    const barcodeRecord = await tx.barcode.findFirst({
      where: { tenantId: auth.tenantId, code: cleanCode },
      include: {
        variant: {
          include: {
            product: {
              include: {
                brand: true,
                category: true,
                images: true,
              },
            },
            stockBalances: {
              include: {
                location: {
                  include: {
                    warehouse: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!barcodeRecord || !barcodeRecord.variant || barcodeRecord.variant.product.isDeleted) {
      throw new AppError(`'${cleanCode}' barkodlu ürün bulunamadı veya silinmiş.`);
    }

    const variant = barcodeRecord.variant;
    const product = variant.product;

    const canViewPrice = auth.permissions.includes('PRICE_VIEW') || auth.roles.includes('ADMIN');
    const costVisible = canViewCost(auth);

    // Total Stock across warehouses
    const totalStock = variant.stockBalances.reduce((sum, b) => sum + b.quantity, 0);

    // Location & Warehouse Breakdown
    const stockLocations = variant.stockBalances
      .filter((b) => b.quantity > 0)
      .map((b) => ({
        warehouseName: b.location?.warehouse?.name || 'Ana Depo',
        warehouseCode: b.location?.warehouse?.code || 'MAIN',
        shelfCode: b.location?.code || 'RAKSIZ',
        quantity: b.quantity,
        reservedQuantity: b.reservedQty,
      }));

    return {
      barcode: barcodeRecord.code,
      barcodeType: barcodeRecord.type,
      product: {
        id: product.id,
        name: product.name,
        mainSku: product.mainSku,
        brandName: product.brand?.name || 'Markasız',
        categoryName: product.category?.name || 'Kategorisiz',
        imageUrl: product.mainImageUrl || product.images[0]?.url || null,
        salePrice: canViewPrice ? Number(product.salePrice) : null,
        purchasePrice: costVisible ? Number(product.purchasePrice) : null,
        vatRate: Number(product.vatRate),
      },
      variant: {
        id: variant.id,
        sku: variant.variantSku,
        size: variant.size,
        color: variant.color,
        barcode: barcodeRecord.code,
        costPrice: canViewCost && variant.costPrice !== null ? Number(variant.costPrice) : null,
      },
      stock: {
        total: totalStock,
        locations: stockLocations,
      },
      permissions: {
        canViewPrice,
        canViewCost: costVisible,
      },
    };
  });
}
