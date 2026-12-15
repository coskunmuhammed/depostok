import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { requireTenantRows } from '@/lib/tenant-references';

export interface CreateCategoryInput {
  tenantId: string;
  userId: string;
  name: string;
  code: string;
  parentId?: string;
}

export interface CreateBrandInput {
  tenantId: string;
  userId: string;
  name: string;
}

export async function createCategory(input: CreateCategoryInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const existing = await tx.category.findUnique({
      where: { tenantId_code: { tenantId: input.tenantId, code: input.code } },
    });
    if (existing) {
      throw new AppError(`'${input.code}' kodlu kategori zaten mevcut.`);
    }
    await requireTenantRows(tx, input.tenantId, 'category', input.parentId);

    const category = await tx.category.create({
      data: {
        tenantId: input.tenantId,
        name: input.name,
        code: input.code,
        parentId: input.parentId,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'CATEGORY_CREATE',
      entity: 'Category',
      entityId: category.id,
      details: { name: category.name, code: category.code },
    });

    return category;
  });
}

export async function deleteCategory(tenantId: string, userId: string, categoryId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    // Check if category is currently used by any active products
    const productCount = await tx.product.count({
      where: { tenantId, categoryId, isDeleted: false },
    });
    if (productCount > 0) {
      throw new AppError(`Bu kategori ${productCount} adet ürün tarafından kullanıldığı için silinemez.`);
    }

    const category = await tx.category.delete({
      where: { id: categoryId },
    });

    await createAuditLog({
      tenantId,
      userId,
      action: 'CATEGORY_DELETE',
      entity: 'Category',
      entityId: categoryId,
      details: { name: category.name },
    });

    return category;
  });
}

export async function createBrand(input: CreateBrandInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const existing = await tx.brand.findUnique({
      where: { tenantId_name: { tenantId: input.tenantId, name: input.name } },
    });
    if (existing) {
      throw new AppError(`'${input.name}' isimli marka zaten mevcut.`);
    }

    const brand = await tx.brand.create({
      data: {
        tenantId: input.tenantId,
        name: input.name,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'BRAND_CREATE',
      entity: 'Brand',
      entityId: brand.id,
      details: { name: brand.name },
    });

    return brand;
  });
}
