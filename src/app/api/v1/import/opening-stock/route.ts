import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { importOpeningStock, openingStockSheet } from '@/lib/import/stock-import';
import { templateResponse } from '@/lib/import/template';
import { readUpload } from '@/lib/import/upload';

export const maxDuration = 300;

export const GET = apiRoute('STOCK_ADJUST', async (request, auth) =>
  templateResponse(await openingStockSheet(auth), request.nextUrl.searchParams.get('format'), 'acilis-stogu-sayim-listesi')
);

export const POST = apiRoute('STOCK_ADJUST', async (request, auth) => {
  const { bytes, apply } = await readUpload(request);
  return NextResponse.json({ success: true, data: await importOpeningStock(auth, bytes, apply) });
});
