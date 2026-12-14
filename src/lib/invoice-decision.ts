import { NextRequest } from 'next/server';
import { z } from 'zod';

const schema = z.object({
  reason: z.string({ required_error: 'Gerekçe zorunludur.' }).trim().min(1, 'Gerekçe zorunludur.'),
});

/** The reason an approve or reject request carries. */
export async function readDecisionReason(req: NextRequest): Promise<string> {
  return schema.parse(await req.json()).reason;
}
