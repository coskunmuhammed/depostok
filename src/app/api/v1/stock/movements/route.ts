import { NextRequest, NextResponse } from 'next/server';
import { requireAuthContext } from '@/lib/auth-context';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_MOVEMENT_VIEW');
    const searchParams = request.nextUrl.searchParams;

    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100);
    const skip = (page - 1) * limit;

    const type = searchParams.get('type') as any;
    const warehouseId = searchParams.get('warehouseId');
    const documentNo = searchParams.get('documentNo');

    const where: any = { tenantId: auth.tenantId };
    if (type) where.type = type;
    if (warehouseId) {
      where.OR = [{ sourceWarehouseId: warehouseId }, { targetWarehouseId: warehouseId }];
    }
    if (documentNo) {
      where.documentNo = { contains: documentNo, mode: 'insensitive' };
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        skip,
        take: limit,
        include: {
          items: {
            include: {
              variant: { include: { product: true } },
              sourceLocation: true,
              targetLocation: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: movements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode || 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request);
    const body = await request.json();

    const movement = await executeStockMovement({
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: body.type,
      sourceWarehouseId: body.sourceWarehouseId,
      targetWarehouseId: body.targetWarehouseId,
      documentNo: body.documentNo,
      notes: body.notes,
      idempotencyKey: body.idempotencyKey || `IDEM-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      items: body.items,
    });

    return NextResponse.json({ success: true, data: movement });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode || 400 });
  }
}
