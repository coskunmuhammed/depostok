import { PrismaClient, WarehouseType, Gender, ProductStatus, BarcodeType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from '../src/lib/permissions';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Didim Kıyı Export Seed...');

  // 1. Create System Permissions
  console.log('🔑 Seeding Permissions...');
  const permissionEntries = Object.keys(PERMISSIONS).map((code) => ({
    code,
    name: code.replace(/_/g, ' '),
    category: code.split('_')[0],
    description: `${code} yetkisi`,
  }));

  for (const perm of permissionEntries) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { name: perm.name, category: perm.category },
      create: perm,
    });
  }

  // 2. Create Initial Tenant
  console.log('🏢 Seeding Tenant...');
  const tenant = await prisma.tenant.upsert({
    where: { code: 'DIDIM-001' },
    update: { name: 'Didim Kıyı Export' },
    create: {
      name: 'Didim Kıyı Export',
      code: 'DIDIM-001',
      status: 'ACTIVE',
    },
  });

  // 3. Create Company
  console.log('🏬 Seeding Company & Branch...');
  let company = await prisma.company.findFirst({ where: { tenantId: tenant.id } });
  if (!company) {
    company = await prisma.company.create({
      data: {
        tenantId: tenant.id,
        name: 'Didim Kıyı Export Giyim A.Ş.',
        taxOffice: 'Didim V.D.',
        taxNumber: '1234567890',
        phone: '0256 811 00 00',
        email: 'info@didimkiyi.com',
        address: 'Atatürk Bulvarı No:45 Didim / Aydın',
      },
    });
  }

  // 4. Create Branch
  const branch = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'SUBE-DIDIM' } },
    update: { name: 'Didim Merkez Şube' },
    create: {
      tenantId: tenant.id,
      companyId: company.id,
      name: 'Didim Merkez Şube',
      code: 'SUBE-DIDIM',
      address: 'Atatürk Bulvarı No:45 Didim / Aydın',
    },
  });

  // 5. Create Warehouses
  console.log('📦 Seeding Warehouses & Shelf Locations...');
  const mainWarehouse = await prisma.warehouse.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'DEPO-MAIN' } },
    update: { name: 'Didim Ana Depo' },
    create: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: 'Didim Ana Depo',
      code: 'DEPO-MAIN',
      type: WarehouseType.MAIN_WAREHOUSE,
      address: 'Sanayi Sitesi 3. Blok No:12 Didim',
    },
  });

  const storeWarehouse = await prisma.warehouse.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'DEPO-STORE' } },
    update: { name: 'Didim Mağaza Stok Deposu' },
    create: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: 'Didim Mağaza Stok Deposu',
      code: 'DEPO-STORE',
      type: WarehouseType.STORE,
      address: 'Mağaza Arka Depo Atatürk Bulvarı No:45',
    },
  });

  // 6. Create Default Shelf Locations for Main Warehouse
  const defaultLocation = await prisma.location.upsert({
    where: { warehouseId_code: { warehouseId: mainWarehouse.id, code: 'A-01-01-01' } },
    update: { barcode: 'LOC-A010101' },
    create: {
      tenantId: tenant.id,
      warehouseId: mainWarehouse.id,
      zone: 'A',
      aisle: '01',
      rack: '01',
      shelf: '01',
      code: 'A-01-01-01',
      barcode: 'LOC-A010101',
    },
  });

  const storeLocation = await prisma.location.upsert({
    where: { warehouseId_code: { warehouseId: storeWarehouse.id, code: 'M-01-01-01' } },
    update: { barcode: 'LOC-M010101' },
    create: {
      tenantId: tenant.id,
      warehouseId: storeWarehouse.id,
      zone: 'M',
      aisle: '01',
      rack: '01',
      shelf: '01',
      code: 'M-01-01-01',
      barcode: 'LOC-M010101',
    },
  });

  // Default POS register on the store warehouse, so the terminal can open a session on a fresh install.
  await prisma.cashRegister.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'KASA-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      branchId: branch.id,
      warehouseId: storeWarehouse.id,
      defaultLocationId: storeLocation.id,
      code: 'KASA-01',
      name: 'Kasa 1',
    },
  });

  // 7. Create Roles & Attach Permissions
  console.log('🛡️ Seeding System Roles & Permissions...');
  const allPermissions = await prisma.permission.findMany();
  const permMap = new Map(allPermissions.map((p) => [p.code, p.id]));

  for (const [roleName, permCodes] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: roleName } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: roleName,
        description: `${roleName} rolü ve yetkileri`,
        isSystem: true,
      },
    });

    const rolePermData = permCodes
      .map((code) => permMap.get(code))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({
        roleId: role.id,
        permissionId,
      }));

    for (const rp of rolePermData) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: rp },
        update: {},
        create: rp,
      });
    }
  }

  // 8. Create Default Admin User
  console.log('👤 Seeding Default Admin User...');
  const adminRole = await prisma.role.findFirst({
    where: { tenantId: tenant.id, name: 'ADMIN' },
  });

  const adminPassword = process.env.ADMIN_SEED_PASSWORD;
  if (!adminPassword) {
    throw new Error('ADMIN_SEED_PASSWORD is not set. Set it in .env (scripts/setup-local.sh generates one).');
  }
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'admin@didimkiyi.com' } },
    // Seeding again must not bring the seed password back over the one chosen at first sign-in.
    update: { name: 'Didim Sistem Yöneticisi' },
    create: {
      tenantId: tenant.id,
      name: 'Didim Sistem Yöneticisi',
      email: 'admin@didimkiyi.com',
      passwordHash,
      mustChangePassword: true,
      status: 'ACTIVE',
    },
  });

  if (adminRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: adminUser.id, roleId: adminRole.id } },
      update: {},
      create: {
        userId: adminUser.id,
        roleId: adminRole.id,
      },
    });
  }

  // Authorize User for all warehouses
  await prisma.userLocationAccess.upsert({
    where: { userId_warehouseId: { userId: adminUser.id, warehouseId: mainWarehouse.id } },
    update: {},
    create: { userId: adminUser.id, warehouseId: mainWarehouse.id },
  });

  await prisma.userLocationAccess.upsert({
    where: { userId_warehouseId: { userId: adminUser.id, warehouseId: storeWarehouse.id } },
    update: {},
    create: { userId: adminUser.id, warehouseId: storeWarehouse.id },
  });

  // 9. Create Sample Category & Brand for Verification
  console.log('🏷️ Seeding Initial Category & Brand...');
  const category = await prisma.category.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'KAT-TSHIRT' } },
    update: { name: 'T-Shirt & Üst Giyim' },
    create: {
      tenantId: tenant.id,
      name: 'T-Shirt & Üst Giyim',
      code: 'KAT-TSHIRT',
    },
  });

  const brand = await prisma.brand.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: 'Kıyı Export Collection' } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Kıyı Export Collection',
    },
  });

  // Sample Product & Variant
  const product = await prisma.product.upsert({
    where: { tenantId_mainSku: { tenantId: tenant.id, mainSku: 'TSH-2026-001' } },
    update: { name: 'Oversize Baskılı Pamuk T-Shirt' },
    create: {
      tenantId: tenant.id,
      name: 'Oversize Baskılı Pamuk T-Shirt',
      mainSku: 'TSH-2026-001',
      description: '%100 Pamuk Premum Yazlık T-Shirt',
      brandId: brand.id,
      categoryId: category.id,
      season: '2026-YAZ',
      gender: Gender.UNISEX,
      purchasePrice: 180.0,
      salePrice: 450.0,
      vatRate: 20.0,
      criticalStockLevel: 5,
      status: ProductStatus.ACTIVE,
    },
  });

  const variantS = await prisma.productVariant.upsert({
    where: { tenantId_variantSku: { tenantId: tenant.id, variantSku: 'TSH-2026-001-BLK-S' } },
    update: {},
    create: {
      tenantId: tenant.id,
      productId: product.id,
      variantSku: 'TSH-2026-001-BLK-S',
      size: 'S',
      color: 'Siyah',
      status: ProductStatus.ACTIVE,
    },
  });

  const variantM = await prisma.productVariant.upsert({
    where: { tenantId_variantSku: { tenantId: tenant.id, variantSku: 'TSH-2026-001-BLK-M' } },
    update: {},
    create: {
      tenantId: tenant.id,
      productId: product.id,
      variantSku: 'TSH-2026-001-BLK-M',
      size: 'M',
      color: 'Siyah',
      status: ProductStatus.ACTIVE,
    },
  });

  // Barcodes
  await prisma.barcode.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: '8690001001011' } },
    update: {},
    create: {
      tenantId: tenant.id,
      variantId: variantS.id,
      code: '8690001001011',
      type: BarcodeType.EAN13,
      isPrimary: true,
    },
  });

  await prisma.barcode.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: '8690001001028' } },
    update: {},
    create: {
      tenantId: tenant.id,
      variantId: variantM.id,
      code: '8690001001028',
      type: BarcodeType.EAN13,
      isPrimary: true,
    },
  });

  // Initial Stock Balance
  await prisma.stockBalance.upsert({
    where: { locationId_variantId: { locationId: defaultLocation.id, variantId: variantS.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      locationId: defaultLocation.id,
      variantId: variantS.id,
      quantity: 25,
    },
  });

  await prisma.stockBalance.upsert({
    where: { locationId_variantId: { locationId: defaultLocation.id, variantId: variantM.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      locationId: defaultLocation.id,
      variantId: variantM.id,
      quantity: 40,
    },
  });

  console.log('✅ Seed completed successfully!');
  console.log('👤 Admin Email: admin@didimkiyi.com');
  console.log('🔑 Yeni hesabın ilk şifresi ADMIN_SEED_PASSWORD değeridir; ilk girişte değiştirmeniz istenir.');
}

main()
  .catch((e) => {
    console.error('❌ Seed Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
