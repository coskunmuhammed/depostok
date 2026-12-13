import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createVariantBarcodeAtomic } from '@/lib/barcode/barcode-engine';

export const POST = apiRoute('BARCODE_MANAGE', async (request, auth, { params }: { params: Promise<{ variantId: string }> }) => {
  const { variantId } = await params;
  const body = await request.json().catch(() => ({}));

  if (!variantId) {
    return NextResponse.json({ error: 'variantId zorunludur.' }, { status: 400 });
  }

  const barcode = await createVariantBarcodeAtomic({
    tenantId: auth.tenantId,
    userId: auth.userId,
    variantId,
    type: body.type,
  });

  return NextResponse.json({
    success: true,
    data: barcode,
  });
});
