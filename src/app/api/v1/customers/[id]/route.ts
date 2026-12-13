import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { setCustomerGroup } from '@/lib/services/customer-service';

export const PATCH = apiRoute('CUSTOMER_GROUP_MANAGE', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();

  const customer = await setCustomerGroup(auth, id, body.customerGroupId || null);
  return NextResponse.json({ success: true, data: customer });
});
