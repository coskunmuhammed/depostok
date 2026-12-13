import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getCustomerHistory } from '@/lib/services/customer-service';

export const GET = apiRoute('RETAIL_CUSTOMER_VIEW', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  const history = await getCustomerHistory(auth, id);
  return NextResponse.json({ success: true, data: history });
});
