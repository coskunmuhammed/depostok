import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { seedPosTestData, resetPosTestData } from '@/lib/services/pos-test-seed-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';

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
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const summary = await seedPosTestData(tenantId);
    return NextResponse.json({ success: true, message: 'POS Test Veri Seti Başarıyla Oluşturuldu!', data: summary });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const result = await resetPosTestData(tenantId);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
