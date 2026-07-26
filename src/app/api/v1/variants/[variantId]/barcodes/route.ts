import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createVariantBarcodeAtomic } from '@/lib/barcode/barcode-engine';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ variantId: string }> }
) {
  try {
    const auth = await requireAuthContext(request, 'BARCODE_MANAGE');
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
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Barkod üretimi sırasında hata oluştu.' },
      { status: error.statusCode || 400 }
    );
  }
}
