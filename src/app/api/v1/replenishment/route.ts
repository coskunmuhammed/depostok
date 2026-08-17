import { NextRequest, NextResponse } from 'next/server';
import {
  calculateReplenishmentSuggestions,
  createDraftTransferFromReplenishment,
} from '@/lib/services/replenishment-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');
    const warehouseId = searchParams.get('warehouseId') || undefined;

    if (!branchId) {
      return NextResponse.json({ success: false, error: 'branchId zorunludur' }, { status: 400 });
    }

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['REPLENISHMENT_VIEW'],
    };

    const suggestions = await calculateReplenishmentSuggestions(auth, branchId, warehouseId);

    return NextResponse.json({ success: true, data: suggestions });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['REPLENISHMENT_CREATE'],
    };

    const movement = await createDraftTransferFromReplenishment(auth, body);

    return NextResponse.json({ success: true, data: movement });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
