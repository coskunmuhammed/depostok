import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { Gender, ProductStatus, BarcodeType } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';

export interface CreateProductInput {
  tenantId: string;
  userId: string;
  name: string;
  mainSku: string;
  description?: string;
  brandId?: string;
  categoryId?: string;
  supplierId?: string;
  season?: string;
  gender?: Gender;
  purchasePrice: number | string;
  salePrice: number | string;
  vatRate?: number | string;
  criticalStockLevel?: number;
  mainImageUrl?: string;
}

export interface GenerateVariantsInput {
  tenantId: string;
  userId: string;
  productId: string;
  sizes: string[]; // e.g. ['S', 'M', 'L', 'XL']
  colors: string[]; // e.g. ['Siyah', 'Beyaz']
}

/**
 * Generate EAN-13 Checksum digit
 */
export function calculateEan13Checksum(code12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(code12[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export async function createProduct(input: CreateProductInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // 1. Cross-Tenant Brand Verification
    if (input.brandId) {
      const brand = await tx.brand.findFirst({
        where: { id: input.brandId, tenantId: input.tenantId },
      });
      if (!brand) {
        throw new AppError('Geçersiz marka veya başka tenant markası bağlanamaz.');
      }
    }

    // 2. Cross-Tenant Category Verification
    if (input.categoryId) {
      const category = await tx.category.findFirst({
        where: { id: input.categoryId, tenantId: input.tenantId },
      });
      if (!category) {
        throw new AppError('Geçersiz kategori veya başka tenant kategorisi bağlanamaz.');
      }
    }

    await requireTenantRows(tx, input.tenantId, 'supplier', input.supplierId);

    // 3. Duplicate Main SKU Check
    const existing = await tx.product.findUnique({
      where: { tenantId_mainSku: { tenantId: input.tenantId, mainSku: input.mainSku } },
    });
    if (existing) {
      throw new AppError(`'${input.mainSku}' stok kodlu ürün bu firmada zaten mevcut.`);
    }

    const product = await tx.product.create({
      data: {
        tenantId: input.tenantId,
        name: input.name,
        mainSku: input.mainSku,
        description: input.description,
        brandId: input.brandId,
        categoryId: input.categoryId,
        supplierId: input.supplierId,
        season: input.season,
        gender: input.gender || Gender.UNISEX,
        purchasePrice: input.purchasePrice,
        salePrice: input.salePrice,
        vatRate: input.vatRate ?? 20.0,
        criticalStockLevel: input.criticalStockLevel ?? 5,
        mainImageUrl: input.mainImageUrl,
        status: ProductStatus.ACTIVE,
        isDeleted: false,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'PRODUCT_CREATE',
      entity: 'Product',
      entityId: product.id,
      details: { name: product.name, mainSku: product.mainSku },
    });

    return product;
  });
}

/**
 * Automated Beden x Renk Matrix Variant Generator
 */
export async function generateProductVariants(input: GenerateVariantsInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // 1. Verify Product Ownership
    const product = await tx.product.findFirst({
      where: { id: input.productId, tenantId: input.tenantId, isDeleted: false },
    });
    if (!product) {
      throw new AppError('Ürün bulunamadı veya silinmiş.');
    }

    const createdVariants = [];
    let counter = 1;

    for (const color of input.colors) {
      for (const size of input.sizes) {
        // Variant SKU: MAINS KU - COLOR_CODE - SIZE
        const colorCode = color.substring(0, 3).toUpperCase();
        const variantSku = `${product.mainSku}-${colorCode}-${size}`;

        // Check if size+color combination already exists
        const existingComb = await tx.productVariant.findUnique({
          where: { productId_size_color: { productId: product.id, size, color } },
        });
        if (existingComb) {
          continue; // Skip duplicate combination
        }

        const variant = await tx.productVariant.create({
          data: {
            tenantId: input.tenantId,
            productId: product.id,
            variantSku,
            size,
            color,
            status: ProductStatus.ACTIVE,
          },
        });

        // Generate EAN-13 Barcode: 869 (Country) + 6-digit random/seq + 3-digit seq + Checksum
        const base12 = `869${String(Date.now()).slice(-6)}${String(counter).padStart(3, '0')}`;
        const checksum = calculateEan13Checksum(base12);
        const barcodeCode = `${base12}${checksum}`;

        await tx.barcode.create({
          data: {
            tenantId: input.tenantId,
            variantId: variant.id,
            code: barcodeCode,
            type: BarcodeType.EAN13,
            isPrimary: true,
          },
        });

        createdVariants.push(variant);
        counter++;
      }
    }

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'VARIANTS_GENERATE',
      entity: 'Product',
      entityId: product.id,
      details: { count: createdVariants.length, mainSku: product.mainSku },
    });

    return createdVariants;
  });
}

export async function softDeleteProduct(tenantId: string, userId: string, productId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    const product = await tx.product.update({
      where: { id: productId },
      data: { isDeleted: true, status: ProductStatus.PASSIVE },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'PRODUCT_SOFT_DELETE',
      entity: 'Product',
      entityId: productId,
      details: { mainSku: product.mainSku },
    });

    return product;
  });
}

export async function listProducts(tenantId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.product.findMany({
      where: { tenantId, isDeleted: false },
      include: {
        brand: true,
        category: true,
        variants: {
          include: {
            barcodes: true,
            stockBalances: {
              include: {
                location: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  });
}
