import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { openRegisterSession } from '@/lib/services/register-service';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getAuthContext(req);
    const body = await req.json();
    const { openingCash, notes } = body;

    const session = await openRegisterSession(
      auth,
      id,
      Number(openingCash || 0),
      notes
    );

    return NextResponse.json({ success: true, data: session });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
