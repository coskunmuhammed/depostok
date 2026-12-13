import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createProduct, listProducts, softDeleteProduct } from '@/lib/services/product-service';

export const GET = apiRoute('PRODUCT_VIEW', async (request, auth) => {
  const products = await listProducts(auth.tenantId);
  return NextResponse.json({ success: true, data: products });
});

export const POST = apiRoute('PRODUCT_CREATE', async (request, auth) => {
  const body = await request.json();

  const product = await createProduct({
    tenantId: auth.tenantId,
    userId: auth.userId,
    name: body.name,
    mainSku: body.mainSku,
    description: body.description,
    brandId: body.brandId,
    categoryId: body.categoryId,
    supplierId: body.supplierId,
    season: body.season,
    gender: body.gender,
    purchasePrice: body.purchasePrice,
    salePrice: body.salePrice,
    vatRate: body.vatRate,
    criticalStockLevel: body.criticalStockLevel,
    mainImageUrl: body.mainImageUrl,
  });

  return NextResponse.json({ success: true, data: product });
});

export const DELETE = apiRoute('PRODUCT_DELETE', async (request, auth) => {
  const productId = request.nextUrl.searchParams.get('id');
  if (!productId) {
    return NextResponse.json({ error: 'id parametresi gereklidir.' }, { status: 400 });
  }

  const product = await softDeleteProduct(auth.tenantId, auth.userId, productId);
  return NextResponse.json({ success: true, data: product });
});
