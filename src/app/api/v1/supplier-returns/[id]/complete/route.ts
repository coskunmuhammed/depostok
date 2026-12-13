import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { completeSupplierReturn } from '@/lib/services/supplier-return-service';

export const POST = apiRoute(PERMISSIONS.SUPPLIER_RETURN_MANAGE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const completed = await completeSupplierReturn(auth.tenantId, auth.userId, id);
  return NextResponse.json({ success: true, data: completed });
});
