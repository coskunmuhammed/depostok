import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { createStockRequest, approveStockRequest } from '@/lib/services/stock-request-service';
import { NAMED_PERSON } from '@/lib/person-fields';

export const GET = apiRoute('STOCK_VIEW', async (req, auth) => {
  const { tenantId } = auth;
  const requests = await prisma.stockRequest.findMany({
    where: { tenantId },
    include: {
      sourceBranch: { select: { name: true, code: true } },
      destinationBranch: { select: { name: true, code: true } },
      requestedBy: NAMED_PERSON,
      items: { include: { variant: { include: { product: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: requests });
});

export const POST = apiRoute('STOCK_REQUEST_CREATE', async (req, auth) => {
  const body = await req.json();

  const stockRequest = await createStockRequest(auth, body);

  return NextResponse.json({ success: true, data: stockRequest });
});

export const PATCH = apiRoute('STOCK_REQUEST_APPROVE', async (req, auth) => {
  const body = await req.json();

  const result = await approveStockRequest(auth, body.requestId, body.approvedItems);

  return NextResponse.json({ success: true, data: result });
});
