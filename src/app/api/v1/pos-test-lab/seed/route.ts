import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
import { prisma } from '@/lib/prisma';
import { seedPosTestData, resetPosTestData } from '@/lib/services/pos-test-seed-service';

// Both write stock straight into balances, which a live store must never have done to it.
function refuseInProduction() {
  if (process.env.NODE_ENV === 'production') {
    throw new AppError('Test verisi işlemleri canlı ortamda kapalıdır.', 403);
  }
}

export const GET = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  const { tenantId } = auth;

  // Fetch test tagged products & barcodes
  const testProducts = await prisma.productVariant.findMany({
    where: {
      tenantId,
      barcodes: { some: { code: { startsWith: 'TEST-' } } },
    },
    include: {
      product: { include: { category: true, brand: true } },
      barcodes: true,
      stockBalances: { include: { location: true } },
    },
    orderBy: { variantSku: 'asc' },
  });

  const data = testProducts.map((v) => {
    const sellableBalance = v.stockBalances.find((b) => b.location.locationPurpose === 'SELLABLE');
    const quarantineBalance = v.stockBalances.find((b) => b.location.locationPurpose === 'QUARANTINE');

    let purpose = 'Normal Satış';
    if (v.variantSku === 'DKX-TS-BLK-M') purpose = 'Normal / Kampanyalı Satış (%20 Tişört Kampanyası)';
    else if (v.variantSku === 'DKX-JKT-BLK-M') purpose = 'Kritik Stok Test Ürünü (Stok: 2)';
    else if (v.variantSku === 'DKX-LAST-001') purpose = 'Eşzamanlı Kasa (Concurrency) Testi (Son 1 Adet)';
    else if (v.variantSku === 'DKX-OOS-001') purpose = 'Stoksuz Ürün Testi (Stok: 0)';
    else if (v.variantSku === 'DKX-QUA-001') purpose = 'Karantina Ürünü (Satışa Uygun Değil)';
    else if (v.variantSku === 'DKX-SOCK-001') purpose = 'Çoklu Alım Kampanyası (3 Adet 299.90 ₺)';

    return {
      variantId: v.id,
      barcode: v.barcodes[0]?.code || '-',
      productName: v.product.name,
      variantSku: v.variantSku,
      color: v.color,
      size: v.size,
      category: v.product.category?.name || '-',
      brand: v.product.brand?.name || '-',
      price: Number(v.salePrice || 0),
      sellableStock: sellableBalance?.quantity || 0,
      quarantineStock: quarantineBalance?.quantity || 0,
      testPurpose: purpose,
    };
  });

  return NextResponse.json({ success: true, data });
});

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  refuseInProduction();
  const { tenantId } = auth;
  const summary = await seedPosTestData(tenantId);
  return NextResponse.json({ success: true, message: 'POS Test Veri Seti Başarıyla Oluşturuldu!', data: summary });
});

export const DELETE = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  refuseInProduction();
  const { tenantId } = auth;
  const result = await resetPosTestData(tenantId);
  return NextResponse.json({ success: true, data: result });
});
