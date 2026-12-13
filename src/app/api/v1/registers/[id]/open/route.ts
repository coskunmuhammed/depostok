import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { openRegisterSession } from '@/lib/services/register-service';

export const POST = apiRoute('RETAIL_REGISTER_OPEN', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json();
  const { openingCash, notes } = body;

  const session = await openRegisterSession(
    auth,
    id,
    Number(openingCash || 0),
    notes
  );

  return NextResponse.json({ success: true, data: session });
});
