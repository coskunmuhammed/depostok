import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { completeSupplierReturn } from '@/lib/services/supplier-return-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await requireAuthContext(req, PERMISSIONS.SUPPLIER_RETURN_MANAGE);
    const completed = await completeSupplierReturn(auth.tenantId, auth.userId, id);
    return NextResponse.json({ success: true, data: completed });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}
