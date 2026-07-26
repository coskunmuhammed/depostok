import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { generateProductVariants } from '@/lib/services/product-service';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_CREATE');
    const body = await request.json();

    if (!body.productId || !Array.isArray(body.sizes) || !Array.isArray(body.colors)) {
      return NextResponse.json(
        { error: 'productId, sizes array ve colors array zorunludur.' },
        { status: 400 }
      );
    }

    const variants = await generateProductVariants({
      tenantId: auth.tenantId,
      userId: auth.userId,
      productId: body.productId,
      sizes: body.sizes,
      colors: body.colors,
    });

    return NextResponse.json({
      success: true,
      message: `${variants.length} adet varyant ve EAN-13 barkodu üretildi.`,
      data: variants,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}
