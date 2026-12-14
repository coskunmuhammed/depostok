import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { readDecision } from '@/lib/invoice-decision';
import { decideInvoiceDifference } from '@/lib/services/invoice-matching-service';

export const POST = apiRoute(PERMISSIONS.INVOICE_APPROVE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { reason, matchedAt } = await readDecision(req);
  const invoice = await decideInvoiceDifference(auth.tenantId, auth.userId, id, 'REJECTED', reason, matchedAt);
  return NextResponse.json({ success: true, data: invoice });
});
