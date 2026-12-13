import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getActiveRegisterSession } from '@/lib/services/register-service';

export const GET = apiRoute('RETAIL_REGISTER_VIEW', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const session = await getActiveRegisterSession(auth, id);
  return NextResponse.json({ success: true, data: session });
});
