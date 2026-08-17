import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  try {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { success: false, error: 'Kasa Test verisi sıfırlama production ortamında KESİNLİKLE YASAKTIR!' },
        { status: 403 }
      );
    }

    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';

    // Only allow resetting PosTestRun and test tagged records
    const deletedRuns = await prisma.posTestRun.deleteMany({
      where: { tenantId },
    });

    return NextResponse.json({
      success: true,
      message: 'Test kayıtları ve simülasyon koşturum verileri başarıyla temizlendi.',
      deletedCount: deletedRuns.count,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
