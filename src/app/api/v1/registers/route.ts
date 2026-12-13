import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getRegisters, createRegister } from '@/lib/services/register-service';

export const GET = apiRoute('RETAIL_REGISTER_VIEW', async (req, auth) => {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get('branchId') || undefined;

  const registers = await getRegisters(auth, branchId);
  return NextResponse.json({ success: true, data: registers });
});

export const POST = apiRoute('SETTINGS_MANAGE', async (req, auth) => {
  const body = await req.json();

  const register = await createRegister(auth, body);
  return NextResponse.json({ success: true, data: register });
});
