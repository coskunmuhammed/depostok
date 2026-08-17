import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { getRegisters, createRegister } from '@/lib/services/register-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId') || undefined;

    const registers = await getRegisters(auth, branchId);
    return NextResponse.json({ success: true, data: registers });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const body = await req.json();

    const register = await createRegister(auth, body);
    return NextResponse.json({ success: true, data: register });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
