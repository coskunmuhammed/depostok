import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createSupplier, listSuppliers } from '@/lib/services/supplier-service';

export const GET = apiRoute('SUPPLIER_MANAGE', async (request, auth) => {
  const suppliers = await listSuppliers(auth.tenantId);
  return NextResponse.json({ success: true, data: suppliers });
});

export const POST = apiRoute('SUPPLIER_MANAGE', async (request, auth) => {
  const body = await request.json();
  const supplier = await createSupplier({
    tenantId: auth.tenantId,
    userId: auth.userId,
    company: body.company,
    contact: body.contact,
    taxOffice: body.taxOffice,
    taxNo: body.taxNo,
    phone: body.phone,
    email: body.email,
    address: body.address,
    iban: body.iban,
  });
  return NextResponse.json({ success: true, data: supplier });
});
