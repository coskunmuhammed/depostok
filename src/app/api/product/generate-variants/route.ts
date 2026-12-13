import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { generateProductVariants } from '@/lib/services/product-service';

export const POST = apiRoute('PRODUCT_CREATE', async (request, auth) => {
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
});
