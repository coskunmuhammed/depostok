import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { closeRegisterSession } from '@/lib/services/register-service';

export const POST = apiRoute('RETAIL_REGISTER_CLOSE', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();
  const { sessionId, closingCash, notes, managerEmail, managerPassword, managerReason } = body;

  const result = await closeRegisterSession(
    auth,
    sessionId || id,
    Number(closingCash || 0),
    notes,
    { managerEmail, managerPassword, managerReason }
  );

  return NextResponse.json({ success: true, data: result });
});
