import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createStockRequest, approveStockRequest } from '@/lib/services/stock-request-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const requests = await prisma.stockRequest.findMany({
      where: { tenantId },
      include: {
        sourceBranch: { select: { name: true, code: true } },
        destinationBranch: { select: { name: true, code: true } },
        requestedBy: { select: { name: true, email: true } },
        items: { include: { variant: { include: { product: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, data: requests });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['STOCK_REQUEST_CREATE'],
    };

    const stockRequest = await createStockRequest(auth, body);

    return NextResponse.json({ success: true, data: stockRequest });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const body = await req.json();

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['STOCK_REQUEST_APPROVE'],
    };

    const result = await approveStockRequest(auth, body.requestId, body.approvedItems);

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
