import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createCustomer, searchCustomers } from '@/lib/services/customer-service';

export const GET = apiRoute('RETAIL_CUSTOMER_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q') || '';

  const customers = await searchCustomers(auth, query);
  return NextResponse.json({ success: true, data: customers });
});

export const POST = apiRoute('RETAIL_CUSTOMER_CREATE', async (req, auth) => {
  const body = await req.json();

  const customer = await createCustomer(auth, body);
  return NextResponse.json({ success: true, data: customer });
});
