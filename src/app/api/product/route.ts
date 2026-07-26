import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createProduct, listProducts, softDeleteProduct } from '@/lib/services/product-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_VIEW');
    const products = await listProducts(auth.tenantId);
    return NextResponse.json({ success: true, data: products });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_CREATE');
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'PRODUCT_DELETE');
    const productId = request.nextUrl.searchParams.get('id');
    if (!productId) {
      return NextResponse.json({ error: 'id parametresi gereklidir.' }, { status: 400 });
    }

    const product = await softDeleteProduct(auth.tenantId, auth.userId, productId);
    return NextResponse.json({ success: true, data: product });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}
