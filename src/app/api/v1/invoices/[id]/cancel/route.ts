import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { readDecision } from '@/lib/invoice-decision';
import { cancelInvoiceRecord } from '@/lib/services/invoice-matching-service';

export const POST = apiRoute(PERMISSIONS.INVOICE_MATCH_MANAGE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { reason } = await readDecision(req);
  const invoice = await cancelInvoiceRecord(auth.tenantId, auth.userId, id, reason);
  return NextResponse.json({ success: true, data: invoice });
});
