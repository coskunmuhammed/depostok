import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { createSupplier, listSuppliers } from '@/lib/services/supplier-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'SUPPLIER_MANAGE');
    const suppliers = await listSuppliers(auth.tenantId);
    return NextResponse.json({ success: true, data: suppliers });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'SUPPLIER_MANAGE');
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 400 });
  }
}
