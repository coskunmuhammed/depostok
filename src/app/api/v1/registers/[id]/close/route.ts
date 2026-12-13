import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { closeRegisterSession } from '@/lib/services/register-service';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await requireAuthContext(req);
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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode || 400 });
  }
}
