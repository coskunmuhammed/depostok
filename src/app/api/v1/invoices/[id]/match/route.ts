import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { PERMISSIONS } from '@/lib/permissions';
import { matchSupplierInvoice, DEFAULT_MATCHING_POLICY } from '@/lib/services/invoice-matching-service';
import { z } from 'zod';

const policySchema = z.object({
  quantityTolerance: z.number().optional(),
  unitPriceTolerance: z.number().optional(),
  totalAmountTolerance: z.number().optional(),
  vatAmountTolerance: z.number().optional(),
}).optional();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await requireAuthContext(req, PERMISSIONS.INVOICE_MATCH_MANAGE);
    const body = await req.json().catch(() => ({}));
    const policyInput = policySchema.parse(body);

    const policy = {
      ...DEFAULT_MATCHING_POLICY,
      ...policyInput,
    };

    const result = await matchSupplierInvoice(auth.tenantId, auth.userId, id, policy);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 400 });
  }
}
