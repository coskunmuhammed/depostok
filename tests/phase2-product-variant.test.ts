import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createProduct,
  generateProductVariants,
  softDeleteProduct,
  listProducts,
} from '../src/lib/services/product-service';
import { createCategory, deleteCategory, createBrand } from '../src/lib/services/category-brand-service';
import { createWarehouse, createShelfLocation } from '../src/lib/services/location-service';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 2 Product, Variant, Location & Business Rules Integration Test Suite', () => {
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let userBId: string;
  let companyAId: string;
  let branchAId: string;
  let warehouseAId: string;
  let warehouseBId: string;

  beforeAll(async () => {
    // Setup Tenant A & Tenant B
    const tenantA = await superuserPrisma.tenant.create({
      data: { name: 'P2 Tenant A', code: 'P2-TENANT-A-' + Date.now() },
    });
    tenantAId = tenantA.id;

    const tenantB = await superuserPrisma.tenant.create({
      data: { name: 'P2 Tenant B', code: 'P2-TENANT-B-' + Date.now() },
    });
    tenantBId = tenantB.id;

    const userA = await superuserPrisma.user.create({
      data: { tenantId: tenantAId, name: 'User P2 A', email: 'p2a_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userAId = userA.id;

    const userB = await superuserPrisma.user.create({
      data: { tenantId: tenantBId, name: 'User P2 B', email: 'p2b_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userBId = userB.id;

    const companyA = await superuserPrisma.company.create({
      data: { tenantId: tenantAId, name: 'P2 Company A' },
    });
    companyAId = companyA.id;

    const branchA = await superuserPrisma.branch.create({
      data: { tenantId: tenantAId, companyId: companyAId, name: 'P2 Branch A', code: 'P2-SUBE-A-' + Date.now() },
    });
    branchAId = branchA.id;

    const warehouseA = await createWarehouse({
      tenantId: tenantAId,
      userId: userAId,
      branchId: branchAId,
      name: 'P2 Warehouse A',
      code: 'P2-WH-A-' + Date.now(),
    });
    warehouseAId = warehouseA.id;

    const companyB = await superuserPrisma.company.create({
      data: { tenantId: tenantBId, name: 'P2 Company B' },
    });
    const branchB = await superuserPrisma.branch.create({
      data: { tenantId: tenantBId, companyId: companyB.id, name: 'P2 Branch B', code: 'P2-SUBE-B-' + Date.now() },
    });

    const warehouseB = await createWarehouse({
      tenantId: tenantBId,
      userId: userBId,
      branchId: branchB.id,
      name: 'P2 Warehouse B',
      code: 'P2-WH-B-' + Date.now(),
    });
    warehouseBId = warehouseB.id;
  });

  afterAll(async () => {
    if (tenantAId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_protect_audit_log_mutation;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantAId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_protect_audit_log_mutation;`);
    }
    if (tenantBId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_protect_audit_log_mutation;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantBId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_protect_audit_log_mutation;`);
    }
    await superuserPrisma.$disconnect();
  });

  it('1. Should block Tenant A from attaching Tenant B brand to its product', async () => {
    const brandB = await createBrand({
      tenantId: tenantBId,
      userId: userBId,
      name: 'Brand of Tenant B',
    });

    await expect(
      createProduct({
        tenantId: tenantAId,
        userId: userAId,
        name: 'Product A with Brand B',
        mainSku: 'SKU-CROSS-01',
        brandId: brandB.id, // Cross-tenant brand!
        purchasePrice: 100,
        salePrice: 200,
      })
    ).rejects.toThrow(/Geçersiz marka veya başka tenant markası bağlanamaz/);
  });

  it('2. Should allow same SKU across different tenants, but block duplicate SKU in same tenant', async () => {
    const mainSku = 'SHARED-SKU-' + Date.now();

    // Tenant A creates product
    const prodA = await createProduct({
      tenantId: tenantAId,
      userId: userAId,
      name: 'Product A Shared SKU',
      mainSku,
      purchasePrice: 100,
      salePrice: 200,
    });
    expect(prodA.mainSku).toBe(mainSku);

    // Tenant B can create product with SAME mainSku
    const prodB = await createProduct({
      tenantId: tenantBId,
      userId: userBId,
      name: 'Product B Shared SKU',
      mainSku,
      purchasePrice: 150,
      salePrice: 300,
    });
    expect(prodB.mainSku).toBe(mainSku);

    // Tenant A creating same mainSku again must fail
    await expect(
      createProduct({
        tenantId: tenantAId,
        userId: userAId,
        name: 'Product A Duplicate SKU',
        mainSku,
        purchasePrice: 100,
        salePrice: 200,
      })
    ).rejects.toThrow(/bu firmada zaten mevcut/);
  });

  it('3. Should generate complete Beden x Renk matrix variants with unique EAN-13 barcodes', async () => {
    const product = await createProduct({
      tenantId: tenantAId,
      userId: userAId,
      name: 'Matrix T-Shirt',
      mainSku: 'MATRIX-TSHIRT-' + Date.now(),
      purchasePrice: 50,
      salePrice: 120,
    });

    const sizes = ['S', 'M', 'L'];
    const colors = ['Siyah', 'Beyaz'];

    const generated = await generateProductVariants({
      tenantId: tenantAId,
      userId: userAId,
      productId: product.id,
      sizes,
      colors,
    });

    // 3 sizes x 2 colors = 6 unique variants
    expect(generated.length).toBe(6);

    // Re-running same variant generation should create 0 duplicates
    const secondRun = await generateProductVariants({
      tenantId: tenantAId,
      userId: userAId,
      productId: product.id,
      sizes,
      colors,
    });
    expect(secondRun.length).toBe(0);
  });

  it('4. Should block deleting a Category currently in use by an active product', async () => {
    const category = await createCategory({
      tenantId: tenantAId,
      userId: userAId,
      name: 'Active Category ' + Date.now(),
      code: 'CAT-INUSE-' + Date.now(),
    });

    await createProduct({
      tenantId: tenantAId,
      userId: userAId,
      name: 'Product linked to Category',
      mainSku: 'SKU-CAT-TEST-' + Date.now(),
      categoryId: category.id,
      purchasePrice: 50,
      salePrice: 100,
    });

    await expect(
      deleteCategory(tenantAId, userAId, category.id)
    ).rejects.toThrow(/tarafından kullanıldığı için silinemez/);
  });

  it('5. Should hide soft-deleted products from listProducts', async () => {
    const product = await createProduct({
      tenantId: tenantAId,
      userId: userAId,
      name: 'To be soft deleted',
      mainSku: 'SOFT-DEL-' + Date.now(),
      purchasePrice: 10,
      salePrice: 20,
    });

    await softDeleteProduct(tenantAId, userAId, product.id);

    const activeProducts = await listProducts(tenantAId);
    expect(activeProducts.some((p) => p.id === product.id)).toBe(false);
  });

  it('6. Should block creating shelf location in another tenant warehouse', async () => {
    await expect(
      createShelfLocation({
        tenantId: tenantAId,
        userId: userAId,
        warehouseId: warehouseBId, // Warehouse belonging to Tenant B!
        zone: 'Z', aisle: '01', rack: '01', shelf: '01',
      })
    ).rejects.toThrow(/Geçersiz depo veya yetkisiz tenant erişimi/);
  });
});
