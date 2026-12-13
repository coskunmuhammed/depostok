import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';

export const POST = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  const { tenantId } = auth;
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { success: false, error: 'Kasa Test verisi sıfırlama production ortamında KESİNLİKLE YASAKTIR!' },
      { status: 403 }
    );
  }

  // Only allow resetting PosTestRun and test tagged records
  const deletedRuns = await prisma.posTestRun.deleteMany({
    where: { tenantId },
  });

  return NextResponse.json({
    success: true,
    message: 'Test kayıtları ve simülasyon koşturum verileri başarıyla temizlendi.',
    deletedCount: deletedRuns.count,
  });
});
