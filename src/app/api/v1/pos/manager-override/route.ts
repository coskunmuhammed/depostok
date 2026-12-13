import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { verifyAndRecordManagerOverride } from '@/lib/services/manager-override-service';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthContext(req);
    const body = await req.json();

    const approval = await verifyAndRecordManagerOverride(auth, body);
    return NextResponse.json({ success: true, data: approval });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode || 400 });
  }
}
