import { NextRequest } from 'next/server';
import { z } from 'zod';

const schema = z.object({
  reason: z.string({ required_error: 'Gerekçe zorunludur.' }).trim().min(1, 'Gerekçe zorunludur.'),
  // When the match result on the caller's screen was produced; a decision on any other result is refused.
  matchedAt: z.string().optional(),
});

/** What an approve, reject or cancel request carries. */
export async function readDecision(req: NextRequest) {
  return schema.parse(await req.json());
}
