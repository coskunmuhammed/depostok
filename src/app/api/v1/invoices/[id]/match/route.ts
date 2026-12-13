import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { PERMISSIONS } from '@/lib/permissions';
import { matchSupplierInvoice, DEFAULT_MATCHING_POLICY } from '@/lib/services/invoice-matching-service';
import { z } from 'zod';

const policySchema = z.object({
  quantityTolerance: z.number().optional(),
  unitPriceTolerance: z.number().optional(),
  totalAmountTolerance: z.number().optional(),
  vatAmountTolerance: z.number().optional(),
}).optional();

export const POST = apiRoute(PERMISSIONS.INVOICE_MATCH_MANAGE, async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const policyInput = policySchema.parse(body);

  const policy = {
    ...DEFAULT_MATCHING_POLICY,
    ...policyInput,
  };

  const result = await matchSupplierInvoice(auth.tenantId, auth.userId, id, policy);
  return NextResponse.json({ success: true, data: result });
});
