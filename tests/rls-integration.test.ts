import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, MovementType, MovementStatus } from '@prisma/client';

// Superuser client used ONLY to setup and teardown test data
const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5434/didim_depo_stok?schema=public',
    },
  },
});

// App client connected as NON-SUPERUSER (didim_app_user) for strict RLS enforcement
const appPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.RUNTIME_DATABASE_URL || 'postgresql://didim_app_user:DidimSecureAppPass2026_Rotated32Chars@localhost:5434/didim_depo_stok?schema=public',
    },
  },
});

describe('PostgreSQL Real RLS & Security Integration Test Suite', () => {
  let tenantAId: string;
  let tenantBId: string;
  let warehouseAId: string;
  let warehouseBId: string;
  let locationAId: string;
  let userAId: string;
  let productAId: string;
  let variantAId: string;

  beforeAll(async () => {
    // 1. Create Tenant A & B using superuser
    const tenantA = await superuserPrisma.tenant.create({
      data: { name: 'Test Tenant A', code: 'TEST-TENANT-A-' + Date.now() },
    });
    tenantAId = tenantA.id;

    const tenantB = await superuserPrisma.tenant.create({
      data: { name: 'Test Tenant B', code: 'TEST-TENANT-B-' + Date.now() },
    });
    tenantBId = tenantB.id;

    // 2. Create Companies, Branches, Warehouses
    const companyA = await superuserPrisma.company.create({
      data: { tenantId: tenantAId, name: 'Company A' },
    });
    const branchA = await superuserPrisma.branch.create({
      data: { tenantId: tenantAId, companyId: companyA.id, name: 'Branch A', code: 'SUBE-A-' + Date.now() },
    });
    const warehouseA = await superuserPrisma.warehouse.create({
      data: { tenantId: tenantAId, branchId: branchA.id, name: 'Warehouse A', code: 'WH-A-' + Date.now() },
    });
    warehouseAId = warehouseA.id;

    const companyB = await superuserPrisma.company.create({
      data: { tenantId: tenantBId, name: 'Company B' },
    });
    const branchB = await superuserPrisma.branch.create({
      data: { tenantId: tenantBId, companyId: companyB.id, name: 'Branch B', code: 'SUBE-B-' + Date.now() },
    });
    const warehouseB = await superuserPrisma.warehouse.create({
      data: { tenantId: tenantBId, branchId: branchB.id, name: 'Warehouse B', code: 'WH-B-' + Date.now() },
    });
    warehouseBId = warehouseB.id;

    const locA = await superuserPrisma.location.create({
      data: {
        tenantId: tenantAId,
        warehouseId: warehouseAId,
        zone: 'A', aisle: '01', rack: '01', shelf: '01', code: 'A-01', barcode: 'LOC-TEST-A-' + Date.now(),
      },
    });
    locationAId = locA.id;

    const userA = await superuserPrisma.user.create({
      data: {
        tenantId: tenantAId,
        name: 'User A',
        email: 'usera_' + Date.now() + '@test.com',
        passwordHash: 'hash',
      },
    });
    userAId = userA.id;

    const prodA = await superuserPrisma.product.create({
      data: {
        tenantId: tenantAId,
        name: 'Product A',
        mainSku: 'PROD-A-' + Date.now(),
        purchasePrice: 100,
        salePrice: 200,
      },
    });
    productAId = prodA.id;

    const varA = await superuserPrisma.productVariant.create({
      data: {
        tenantId: tenantAId,
        productId: productAId,
        variantSku: 'VAR-A-' + Date.now(),
        size: 'S',
        color: 'Red',
      },
    });
    variantAId = varA.id;
  });

  afterAll(async () => {
    if (tenantAId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" DISABLE TRIGGER trg_protect_stock_movement_update;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantAId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "StockMovement" ENABLE TRIGGER trg_protect_stock_movement_update;`);
    }
    if (tenantBId) {
      await superuserPrisma.tenant.delete({ where: { id: tenantBId } });
    }
    await superuserPrisma.$disconnect();
    await appPrisma.$disconnect();
  });

  it('1. Should return NO records from RLS protected tables when app.current_tenant_id is NOT set', async () => {
    const products = await appPrisma.$transaction(async (tx) => {
      return tx.product.findMany({ where: { id: productAId } });
    });
    expect(products.length).toBe(0);
  });

  it('2. Should return Tenant A records when SET LOCAL app.current_tenant_id = Tenant A', async () => {
    const products = await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
      return tx.product.findMany({ where: { id: productAId } });
    });
    expect(products.length).toBe(1);
    expect(products[0].name).toBe('Product A');
  });

  it('3. Should NOT return Tenant A records when SET LOCAL app.current_tenant_id = Tenant B', async () => {
    const products = await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantBId}';`);
      return tx.product.findMany({ where: { id: productAId } });
    });
    expect(products.length).toBe(0);
  });

  it('4. Should block INSERT with mismatched tenantId under RLS WITH CHECK policy', async () => {
    await expect(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
        return tx.product.create({
          data: {
            tenantId: tenantBId,
            name: 'Malicious Product',
            mainSku: 'MAL-' + Date.now(),
            purchasePrice: 10,
            salePrice: 20,
          },
        });
      })
    ).rejects.toThrow();
  });

  it('5. Should block UPDATE moving a record to another tenant', async () => {
    await expect(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
        return tx.product.update({
          where: { id: productAId },
          data: { tenantId: tenantBId },
        });
      })
    ).rejects.toThrow();
  });

  it('6. Should enforce PostgreSQL trigger blocking UPDATE or DELETE on COMPLETED StockMovement', async () => {
    const movement = await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
      return tx.stockMovement.create({
        data: {
          tenantId: tenantAId,
          movementNumber: 'MOV-TEST-COMPLETED-' + Date.now(),
          type: MovementType.MAL_KABUL,
          targetWarehouseId: warehouseAId,
          createdById: userAId,
          status: MovementStatus.COMPLETED,
        },
      });
    });

    await expect(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
        return tx.stockMovement.update({
          where: { id: movement.id },
          data: { notes: 'Attempting illegal update on completed movement' },
        });
      })
    ).rejects.toThrow(/COMPLETED/);

    await expect(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
        return tx.stockMovement.delete({
          where: { id: movement.id },
        });
      })
    ).rejects.toThrow(/COMPLETED/);
  });

  it('7. Should pass 50 parallel concurrent requests without tenant context leakage', async () => {
    const promises = Array.from({ length: 50 }).map(async (_, index) => {
      const isTenantA = index % 2 === 0;
      const targetTenantId = isTenantA ? tenantAId : tenantBId;

      return appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${targetTenantId}';`);
        const foundProducts = await tx.product.findMany();

        if (isTenantA) {
          expect(foundProducts.some((p) => p.id === productAId)).toBe(true);
        } else {
          expect(foundProducts.some((p) => p.id === productAId)).toBe(false);
        }
      });
    });

    await Promise.all(promises);
  });

  it('8. Should enforce composite unique constraint for tenantId + email across tenants', async () => {
    const sharedEmail = 'shared_' + Date.now() + '@test.com';

    // Tenant A creates user
    await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
      await tx.user.create({
        data: {
          tenantId: tenantAId,
          name: 'User A',
          email: sharedEmail,
          passwordHash: 'hash',
        },
      });
    });

    // Tenant B can create user with same email
    const userB = await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantBId}';`);
      return tx.user.create({
        data: {
          tenantId: tenantBId,
          name: 'User B with same email',
          email: sharedEmail,
          passwordHash: 'hash',
        },
      });
    });
    expect(userB.email).toBe(sharedEmail);

    // Duplicate email within Tenant A must fail
    await expect(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantAId}';`);
        return tx.user.create({
          data: {
            tenantId: tenantAId,
            name: 'User A Duplicate',
            email: sharedEmail,
            passwordHash: 'hash',
          },
        });
      })
    ).rejects.toThrow();
  });
});
