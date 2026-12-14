import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { expenseVoucherHtml } from '@/lib/fiscal/expense-voucher';

export const GET = apiRoute('RETAIL_SALE_VIEW', async (_req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return new NextResponse(await expenseVoucherHtml(auth, id), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
});
