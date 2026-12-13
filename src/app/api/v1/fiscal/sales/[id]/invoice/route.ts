import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { invoicePdf } from '@/lib/services/fiscal-service';

export const GET = apiRoute('RETAIL_SALE_VIEW', async (_req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { pdf, name } = await invoicePdf(auth, id);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${name.replace(/[^\w-]/g, '')}.pdf"` },
  });
});
