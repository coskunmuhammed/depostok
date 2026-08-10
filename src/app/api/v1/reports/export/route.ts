import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { hasPermission } from '@/lib/permissions';
import { generateCsvString, createReportJob } from '@/lib/services/export-service';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  try {
    const authCtx = await getAuthContext(req);

    if (!hasPermission('REPORT_EXPORT', authCtx.roles)) {
      return NextResponse.json(
        { success: false, error: 'Rapor dışa aktarma yetkiniz (REPORT_EXPORT) bulunmuyor.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { reportType, format = 'CSV', parameters } = body;

    if (format === 'PDF') {
      const job = await createReportJob({
        tenantId: authCtx.tenantId,
        userId: authCtx.userId,
        reportType,
        format: 'PDF',
        parameters,
      });

      return NextResponse.json({
        success: true,
        message: 'PDF rapor oluşturma işi başlatıldı. Rapor İşleri bölümünden takip edebilirsiniz.',
        job,
      });
    }

    // CSV Export for Stock Balances / Valuation
    const balances = await prisma.stockBalance.findMany({
      where: {
        tenantId: authCtx.tenantId,
        variant: { product: { isDeleted: false } },
      },
      include: {
        location: { include: { warehouse: true } },
        variant: { include: { product: true } },
      },
      take: 5000,
    });

    const headers = [
      'Ürün Adı',
      'Ana SKU',
      'Varyant SKU',
      'Beden',
      'Renk',
      'Depo',
      'Raf Kodu',
      'Miktar',
      'Rezerve Miktar',
      'Birim Maliyet (TL)',
      'Toplam Stok Maliyeti (TL)',
    ];

    const rows = balances.map((b) => {
      const cost = Number(b.variant.costPrice || b.variant.product.purchasePrice || 0);
      return [
        b.variant.product.name,
        b.variant.product.mainSku,
        b.variant.variantSku,
        b.variant.size,
        b.variant.color,
        b.location?.warehouse?.name || 'Depo',
        b.location?.code || '-',
        b.quantity,
        b.reservedQty,
        cost.toFixed(2),
        (b.quantity * cost).toFixed(2),
      ];
    });

    const csvContent = generateCsvString(headers, rows);

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${reportType.toLowerCase()}-${Date.now()}.csv"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
