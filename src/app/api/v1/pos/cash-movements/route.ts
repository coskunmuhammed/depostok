import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createCashMovement } from '@/lib/services/cash-movement-service';
import { prisma } from '@/lib/prisma';
import { NAMED_PERSON } from '@/lib/person-fields';

export const POST = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const body = await req.json();

  const movement = await createCashMovement(auth, body);
  return NextResponse.json({ success: true, data: movement });
});

export const GET = apiRoute('RETAIL_REGISTER_VIEW', async (req, auth) => {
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
    include: { createdBy: NAMED_PERSON },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: movements });
});
