import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { AuthContext, AuthError } from '@/lib/auth-context';
import { importProducts, PRODUCT_COLUMNS } from '@/lib/import/product-import';
import { templateResponse } from '@/lib/import/template';
import { readUpload } from '@/lib/import/upload';

export const maxDuration = 300;

// An import can rewrite names and prices, so creating products is not enough.
function assertMayOverwrite(auth: AuthContext) {
  if (auth.roles.includes('ADMIN')) return;
  for (const permission of ['PRODUCT_UPDATE', 'PRICE_UPDATE']) {
    if (!auth.permissions.includes(permission)) throw new AuthError(`Bu işlem için '${permission}' yetkisi gereklidir.`, 403);
  }
}

export const GET = apiRoute('PRODUCT_CREATE', async (request) =>
  templateResponse(
    [PRODUCT_COLUMNS.map((c) => c.title)],
    request.nextUrl.searchParams.get('format'),
    'urun-aktarim-sablonu'
  )
);

export const POST = apiRoute('PRODUCT_CREATE', async (request, auth) => {
  assertMayOverwrite(auth);
  const { bytes, apply } = await readUpload(request);
  return NextResponse.json({ success: true, data: await importProducts(auth, bytes, apply) });
});
