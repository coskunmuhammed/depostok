import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { createCashMovement } from '@/lib/services/cash-movement-service';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const body = await req.json();

    const movement = await createCashMovement(auth, body);
    return NextResponse.json({ success: true, data: movement });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const registerSessionId = searchParams.get('registerSessionId');

    if (!registerSessionId) {
      return NextResponse.json(
        { success: false, error: 'registerSessionId parametresi zorunludur.' },
        { status: 400 }
      );
    }

    const movements = await prisma.cashMovement.findMany({
      where: { tenantId: auth.tenantId, registerSessionId },
      include: { createdBy: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: movements });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
