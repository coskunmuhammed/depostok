import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { matchSupplierInvoice } from '@/lib/services/invoice-matching-service';

// The body is not read: a caller's own tolerances would turn a difference into MATCHED with no reason given.
export const POST = apiRoute(PERMISSIONS.INVOICE_MATCH_MANAGE, async (_req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const result = await matchSupplierInvoice(auth.tenantId, auth.userId, id);
  return NextResponse.json({ success: true, data: result });
});
