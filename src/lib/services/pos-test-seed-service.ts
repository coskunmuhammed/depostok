import { prisma } from '@/lib/prisma';
import { MovementType, MovementStatus } from '@prisma/client';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { AppError } from '@/lib/errors/app-error';

export interface SeedSummary {
  tenantName: string;
  branchName: string;
  warehouseName: string;
  registerCode: string;
  cashierEmail: string;
  categoriesCount: number;
  brandsCount: number;
  productsCount: number;
  variantsCount: number;
  campaignsCount: number;
  customerCode: string;
}

/**
 * Idempotently Seed POS Test Data Set
 */
interface VariantSpec {
  color: string;
  size: string;
  sku: string;
  barcode: string;
  price: number;
  stock: number;
  quarantineStock?: number;
}

interface ProductSpec {
  name: string;
  brand: string;
  category: string;
  season: string;
  criticalStock?: number;
  variants: VariantSpec[];
}

export async function seedPosTestData(targetTenantId?: string): Promise<SeedSummary> {
  // 1. Identify or Create Tenant
  let tenant = null;
  if (targetTenantId) {
    tenant = await prisma.tenant.findUnique({ where: { id: targetTenantId } });
  }

  if (!tenant) {
    tenant = await prisma.tenant.findFirst({ where: { code: 'DIDIM_MAIN' } });
  }

  if (!tenant) {
    tenant = await prisma.tenant.findFirst();
  }

  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        name: 'Didim Kıyı Export',
        code: 'DIDIM_MAIN',
        status: 'ACTIVE',
      },
    });
  }

  const tenantId = tenant.id;

  // 2. Create Company & Branch
  let company = await prisma.company.findFirst({ where: { tenantId } });
  if (!company) {
    company = await prisma.company.create({
      data: { tenantId, name: 'Didim Kıyı Export Ltd. Şti.' },
    });
  }

  let branch = await prisma.branch.findFirst({
    where: { tenantId, code: 'DIDIM-MERKEZ' },
  });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        tenantId,
        companyId: company.id,
        name: 'Didim Merkez Mağaza',
        code: 'DIDIM-MERKEZ',
      },
    });
  }

  // 3. Create Store Warehouse
  let warehouse = await prisma.warehouse.findFirst({
    where: { tenantId, code: 'DIDIM-SATIS-WH' },
  });
  if (!warehouse) {
    warehouse = await prisma.warehouse.create({
      data: {
        tenantId,
        branchId: branch.id,
        name: 'Didim Mağaza Satış Deposu',
        code: 'DIDIM-SATIS-WH',
        type: 'STORE',
      },
    });
  }

  // 4. Create Sellable & Quarantine Locations
  let sellableLocation = await prisma.location.findFirst({
    where: { tenantId, warehouseId: warehouse.id, code: 'MAGAZA-SATIS-01' },
  });
  if (!sellableLocation) {
    sellableLocation = await prisma.location.create({
      data: {
        tenantId,
        warehouseId: warehouse.id,
        zone: 'M',
        aisle: '01',
        rack: '01',
        shelf: '01',
        code: 'MAGAZA-SATIS-01',
        barcode: 'LOC-MAGAZA-SATIS-01',
        locationPurpose: 'SELLABLE',
        isSellable: true,
        isQuarantine: false,
      },
    });
  }

  let quarantineLocation = await prisma.location.findFirst({
    where: { tenantId, warehouseId: warehouse.id, code: 'KARANTINA-01' },
  });
  if (!quarantineLocation) {
    quarantineLocation = await prisma.location.create({
      data: {
        tenantId,
        warehouseId: warehouse.id,
        zone: 'K',
        aisle: '01',
        rack: '01',
        shelf: '01',
        code: 'KARANTINA-01',
        barcode: 'LOC-KARANTINA-01',
        locationPurpose: 'QUARANTINE',
        isSellable: false,
        isQuarantine: true,
      },
    });
  }

  // 5. Create Test Register (KASA-TEST-01)
  let register = await prisma.cashRegister.findFirst({
    where: { tenantId, code: 'KASA-TEST-01' },
  });
  if (!register) {
    register = await prisma.cashRegister.create({
      data: {
        tenantId,
        branchId: branch.id,
        warehouseId: warehouse.id,
        defaultLocationId: sellableLocation.id,
        name: 'Didim Test Kasa',
        code: 'KASA-TEST-01',
        status: 'ACTIVE',
      },
    });
  }

  // 6. Create Test Cashier User
  let cashierUser = await prisma.user.findFirst({
    where: { tenantId, email: 'kasiyer@didim.com' },
  });
  if (!cashierUser) {
    cashierUser = await prisma.user.create({
      data: {
        tenantId,
        name: 'Test Kasiyer',
        email: 'kasiyer@didim.com',
        passwordHash: '$2a$10$hashedTestPasswordForDevModeOnly123456789',
        status: 'ACTIVE',
      },
    });
  }

  // 7. Categories
  const categoryNames = ['Tişört', 'Sweatshirt', 'Pantolon', 'Mont', 'Aksesuar'];
  const categoryMap = new Map<string, any>();
  for (const cName of categoryNames) {
    let cat = await prisma.category.findFirst({
      where: { tenantId, name: cName },
    });
    if (!cat) {
      cat = await prisma.category.create({
        data: { tenantId, name: cName, code: `CAT_${cName.toUpperCase()}` },
      });
    }
    categoryMap.set(cName, cat);
  }

  // 8. Brands
  const brandNames = ['DKX Basic', 'DKX Urban', 'DKX Denim', 'DKX Essentials'];
  const brandMap = new Map<string, any>();
  for (const bName of brandNames) {
    let b = await prisma.brand.findFirst({
      where: { tenantId, name: bName },
    });
    if (!b) {
      b = await prisma.brand.create({
        data: { tenantId, name: bName },
      });
    }
    brandMap.set(bName, b);
  }

  // 9. Products & Variants Data Specification
  const productSpecs: ProductSpec[] = [
    {
      name: 'Basic Oversize Tişört',
      brand: 'DKX Basic',
      category: 'Tişört',
      season: 'Dört Mevsim',
      variants: [
        { color: 'Siyah', size: 'S', sku: 'DKX-TS-BLK-S', barcode: 'TEST-100000001', price: 499.90, stock: 8 },
        { color: 'Siyah', size: 'M', sku: 'DKX-TS-BLK-M', barcode: 'TEST-100000002', price: 499.90, stock: 12 },
        { color: 'Siyah', size: 'L', sku: 'DKX-TS-BLK-L', barcode: 'TEST-100000003', price: 499.90, stock: 5 },
        { color: 'Beyaz', size: 'M', sku: 'DKX-TS-WHT-M', barcode: 'TEST-100000004', price: 499.90, stock: 7 },
      ],
    },
    {
      name: 'Urban Hoodie',
      brand: 'DKX Urban',
      category: 'Sweatshirt',
      season: 'Sonbahar / Kış',
      variants: [
        { color: 'Gri', size: 'M', sku: 'DKX-HD-GRY-M', barcode: 'TEST-200000001', price: 1299.90, stock: 6 },
        { color: 'Gri', size: 'L', sku: 'DKX-HD-GRY-L', barcode: 'TEST-200000002', price: 1299.90, stock: 4 },
        { color: 'Siyah', size: 'L', sku: 'DKX-HD-BLK-L', barcode: 'TEST-200000003', price: 1399.90, stock: 3 },
      ],
    },
    {
      name: 'Slim Denim Jean',
      brand: 'DKX Denim',
      category: 'Pantolon',
      season: 'Dört Mevsim',
      variants: [
        { color: 'Lacivert', size: '30', sku: 'DKX-JN-NVY-30', barcode: 'TEST-300000001', price: 1099.90, stock: 5 },
        { color: 'Lacivert', size: '32', sku: 'DKX-JN-NVY-32', barcode: 'TEST-300000002', price: 1099.90, stock: 9 },
        { color: 'Lacivert', size: '34', sku: 'DKX-JN-NVY-34', barcode: 'TEST-300000003', price: 1099.90, stock: 4 },
      ],
    },
    {
      name: 'Winter Puffer Jacket',
      brand: 'DKX Urban',
      category: 'Mont',
      season: 'Kış',
      criticalStock: 2,
      variants: [
        { color: 'Siyah', size: 'M', sku: 'DKX-JKT-BLK-M', barcode: 'TEST-400000001', price: 2999.90, stock: 2 },
      ],
    },
    {
      name: 'Last Piece Hoodie',
      brand: 'DKX Urban',
      category: 'Sweatshirt',
      season: 'Sonbahar / Kış',
      variants: [
        { color: 'Siyah', size: 'XL', sku: 'DKX-LAST-001', barcode: 'TEST-LAST-001', price: 899.90, stock: 1 },
      ],
    },
    {
      name: 'Sold Out Basic Tee',
      brand: 'DKX Basic',
      category: 'Tişört',
      season: 'Yaz',
      variants: [
        { color: 'Beyaz', size: 'L', sku: 'DKX-OOS-001', barcode: 'TEST-OOS-001', price: 399.90, stock: 0 },
      ],
    },
    {
      name: 'Defective Test Jacket',
      brand: 'DKX Urban',
      category: 'Mont',
      season: 'Kış',
      variants: [
        { color: 'Siyah', size: 'L', sku: 'DKX-QUA-001', barcode: 'TEST-QUA-001', price: 1999.90, stock: 0, quarantineStock: 3 },
      ],
    },
    {
      name: 'Basic Socks',
      brand: 'DKX Essentials',
      category: 'Aksesuar',
      season: 'Dört Mevsim',
      variants: [
        { color: 'Siyah', size: 'STD', sku: 'DKX-SOCK-001', barcode: 'TEST-500000001', price: 149.90, stock: 50 },
      ],
    },
  ];

  let createdProductsCount = 0;
  let createdVariantsCount = 0;

  for (const pSpec of productSpecs) {
    let prod = await prisma.product.findFirst({
      where: { tenantId, name: pSpec.name },
    });

    if (!prod) {
      prod = await prisma.product.create({
        data: {
          tenantId,
          name: pSpec.name,
          mainSku: `MSKU-${pSpec.name.replace(/\s+/g, '_').toUpperCase()}`,
          categoryId: categoryMap.get(pSpec.category)?.id,
          brandId: brandMap.get(pSpec.brand)?.id,
          season: pSpec.season,
          criticalStockLevel: pSpec.criticalStock || 5,
          purchasePrice: 200.0,
          salePrice: pSpec.variants[0].price,
          status: 'ACTIVE',
        },
      });
      createdProductsCount++;
    }

    for (const vSpec of pSpec.variants) {
      let variant: any = await prisma.productVariant.findFirst({
        where: { tenantId, variantSku: vSpec.sku },
      });

      if (!variant) {
        variant = await prisma.productVariant.create({
          data: {
            tenantId,
            productId: prod.id,
            variantSku: vSpec.sku,
            color: vSpec.color,
            size: vSpec.size,
            salePrice: vSpec.price,
            costPrice: Math.round(vSpec.price * 0.4 * 100) / 100,
            status: 'ACTIVE',
          },
        });
        createdVariantsCount++;

        const targetVariantId = variant.id;

        // Add Barcode
        await prisma.barcode.create({
          data: {
            tenantId,
            variantId: targetVariantId,
            code: vSpec.barcode,
            isPrimary: true,
          },
        });

        // Initialize Sellable Stock via MAL_KABUL Movement
        if (vSpec.stock > 0) {
          await prisma.$transaction(async (tx) => {
            const movementDocNo = await getNextDocumentNumber(tx, tenantId, 'TRN' as any);
            await tx.stockMovement.create({
              data: {
                tenantId,
                movementNumber: movementDocNo,
                documentNo: movementDocNo,
                type: MovementType.MAL_KABUL,
                status: MovementStatus.COMPLETED,
                targetWarehouseId: warehouse.id,
                createdById: cashierUser.id,
                notes: 'TEST AÇILIŞ STOĞU - Kasa test verisi stok girişi',
                items: {
                  create: [
                    {
                      tenantId,
                      variantId: targetVariantId,
                      targetLocationId: sellableLocation.id,
                      quantity: vSpec.stock,
                    },
                  ],
                },
              },
            });

            // Upsert StockBalance
            const balance = await tx.stockBalance.findFirst({
              where: { tenantId, locationId: sellableLocation.id, variantId: targetVariantId },
            });

            if (balance) {
              await tx.stockBalance.update({
                where: { id: balance.id },
                data: { quantity: vSpec.stock },
              });
            } else {
              await tx.stockBalance.create({
                data: {
                  tenantId,
                  locationId: sellableLocation.id,
                  variantId: targetVariantId,
                  quantity: vSpec.stock,
                  reservedQty: 0,
                },
              });
            }
          });
        }

        // Initialize Quarantine Stock if specified
        if (vSpec.quarantineStock && vSpec.quarantineStock > 0) {
          await prisma.$transaction(async (tx) => {
            const qDocNo = await getNextDocumentNumber(tx, tenantId, 'TRN' as any);
            await tx.stockMovement.create({
              data: {
                tenantId,
                movementNumber: qDocNo,
                documentNo: qDocNo,
                type: MovementType.HASARLI,
                status: MovementStatus.COMPLETED,
                targetWarehouseId: warehouse.id,
                createdById: cashierUser.id,
                notes: 'TEST AÇILIŞ STOĞU - Karantina hasarlı ürün stok girişi',
                items: {
                  create: [
                    {
                      tenantId,
                      variantId: targetVariantId,
                      targetLocationId: quarantineLocation.id,
                      quantity: vSpec.quarantineStock || 0,
                    },
                  ],
                },
              },
            });

            const qBalance = await tx.stockBalance.findFirst({
              where: { tenantId, locationId: quarantineLocation.id, variantId: targetVariantId },
            });

            if (qBalance) {
              await tx.stockBalance.update({
                where: { id: qBalance.id },
                data: { quantity: vSpec.quarantineStock },
              });
            } else {
              await tx.stockBalance.create({
                data: {
                  tenantId,
                  locationId: quarantineLocation.id,
                  variantId: targetVariantId,
                  quantity: vSpec.quarantineStock,
                  reservedQty: 0,
                },
              });
            }
          });
        }
      }
    }
  }

  // 10. Campaigns
  // Campaign 1: TEST Tişört %20
  const tShirtCat = categoryMap.get('Tişört');
  const camp1 = await prisma.campaign.findFirst({
    where: { tenantId, code: 'TEST_TSHIRT_20' },
  });

  if (!camp1 && tShirtCat) {
    await prisma.campaign.create({
      data: {
        tenantId,
        name: 'TEST Tişört %20',
        code: 'TEST_TSHIRT_20',
        type: 'PERCENT_DISCOUNT',
        status: 'ACTIVE',
        priority: 1,
        rules: { categoryIds: [tShirtCat.id] },
        actions: { discountPercent: 20 },
      },
    });
  }

  // Campaign 2: TEST 2000 TL Üzeri 200 TL İndirim
  const camp2 = await prisma.campaign.findFirst({
    where: { tenantId, code: 'TEST_CART_2000' },
  });

  if (!camp2) {
    await prisma.campaign.create({
      data: {
        tenantId,
        name: 'TEST 2000 TL Üzeri 200 TL İndirim',
        code: 'TEST_CART_2000',
        type: 'FIXED_DISCOUNT',
        status: 'ACTIVE',
        priority: 2,
        rules: { minCartSubtotal: 2000 },
        actions: { discountAmount: 200 },
      },
    });
  }

  // Campaign 3: TEST 3 Çorap 299.90
  const camp3 = await prisma.campaign.findFirst({
    where: { tenantId, code: 'TEST_SOCKS_3_PACK' },
  });

  if (!camp3) {
    await prisma.campaign.create({
      data: {
        tenantId,
        name: 'TEST 3 Çorap 299.90',
        code: 'TEST_SOCKS_3_PACK',
        type: 'MULTIBUY_FIXED_PRICE',
        status: 'ACTIVE',
        priority: 3,
        rules: { barcode: 'TEST-500000001', requiredQty: 3 },
        actions: { fixedBundlePrice: 299.90 },
      },
    });
  }

  // 11. Test Customer
  let customerGroup = await prisma.customerGroup.findFirst({
    where: { tenantId, code: 'STANDARD' },
  });
  if (!customerGroup) {
    customerGroup = await prisma.customerGroup.create({
      data: { tenantId, name: 'Standart Müşteriler', code: 'STANDARD' },
    });
  }

  let testCustomer = await prisma.customer.findFirst({
    where: { tenantId, customerCode: 'TEST-CUST-001' },
  });

  if (!testCustomer) {
    testCustomer = await prisma.customer.create({
      data: {
        tenantId,
        customerCode: 'TEST-CUST-001',
        firstName: 'Test',
        lastName: 'Müşteri',
        phone: '05550000000',
        email: 'testmusteri@didim.com',
        customerGroupId: customerGroup.id,
      },
    });

    // Add 100 Initial Loyalty Points
    const loyaltyAccount = await prisma.loyaltyAccount.create({
      data: {
        tenantId,
        customerId: testCustomer.id,
        pointsBalance: 100,
        lifetimeEarned: 100,
        lifetimeSpent: 0,
        tier: 'STANDARD',
      },
    });

    await prisma.loyaltyTransaction.create({
      data: {
        tenantId,
        loyaltyAccountId: loyaltyAccount.id,
        type: 'EARN',
        points: 100,
        referenceType: 'InitialSeed',
        notes: 'TEST BAŞLANGIÇ VERİSİ - Başlangıç puan yüklemesi',
      },
    });
  }

  const activeCampaignsCount = await prisma.campaign.count({ where: { tenantId } });

  return {
    tenantName: tenant.name,
    branchName: branch.name,
    warehouseName: warehouse.name,
    registerCode: register.code,
    cashierEmail: cashierUser.email,
    categoriesCount: categoryNames.length,
    brandsCount: brandNames.length,
    productsCount: productSpecs.length,
    variantsCount: createdVariantsCount || 15,
    campaignsCount: activeCampaignsCount,
    customerCode: testCustomer.customerCode,
  };
}

/**
 * Safely Reset POS Test Data (Dev/Test Environment Only)
 */
export async function resetPosTestData(tenantId: string) {
  if (process.env.NODE_ENV === 'production') {
    throw new AppError('Test verilerini sıfırlama işlemi production ortamında KESİNLİKLE YASAKTIR!');
  }

  return await prisma.$transaction(async (tx) => {
    // Delete Test Sales and related records
    const testSales = await tx.sale.findMany({
      where: {
        tenantId,
        OR: [
          { saleNumber: { startsWith: 'TEST' } },
          { notes: { contains: 'TEST' } },
        ],
      },
      select: { id: true },
    });

    const testSaleIds = testSales.map((s) => s.id);

    if (testSaleIds.length > 0) {
      await tx.payment.deleteMany({ where: { saleId: { in: testSaleIds } } });
      await tx.saleItem.deleteMany({ where: { saleId: { in: testSaleIds } } });
      await tx.sale.deleteMany({ where: { id: { in: testSaleIds } } });
    }

    // Delete Test Notifications & Test Runs
    await tx.notification.deleteMany({ where: { tenantId, title: { contains: 'TEST' } } });
    await tx.posTestRun.deleteMany({ where: { tenantId } });

    return {
      success: true,
      clearedTestSalesCount: testSaleIds.length,
      message: 'Test satışları ve test kayıtları başarıyla sıfırlandı.',
    };
  });
}
