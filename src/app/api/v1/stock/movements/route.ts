import { NextRequest, NextResponse } from 'next/server';
import { MovementType } from '@prisma/client';
import { z } from 'zod';
import { AuthError, requireAuthContext } from '@/lib/auth-context';
import { LedgerError } from '@/lib/errors/ledger-errors';
import type { PermissionCode } from '@/lib/permissions';
import { executeStockMovement } from '@/lib/services/ledger-service';
import { prisma } from '@/lib/prisma';

const MOVEMENT_PERMISSION: Record<MovementType, PermissionCode> = {
  MAL_KABUL: 'STOCK_RECEIVE',
  SATIS_IADE: 'STOCK_RECEIVE',
  SATIS: 'STOCK_DISPATCH',
  TEDARIKCI_IADE: 'STOCK_DISPATCH',
  DEPO_TO_MAGAZA: 'STOCK_TRANSFER',
  MAGAZA_TO_DEPO: 'STOCK_TRANSFER',
  INTER_LOCATION_TRANSFER: 'STOCK_TRANSFER',
  HASARLI: 'STOCK_ADJUST',
  KAYIP: 'STOCK_ADJUST',
  FIRE: 'STOCK_ADJUST',
  DISPOSAL: 'STOCK_ADJUST',
  SAYIM_DUZELTME: 'STOCK_ADJUST',
  MANUAL_ADJUSTMENT: 'STOCK_ADJUST',
  MANUAL_INCREASE: 'STOCK_ADJUST',
  MANUAL_DECREASE: 'STOCK_ADJUST',
  DAMAGE_TO_QUARANTINE: 'STOCK_ADJUST',
  RELEASE_FROM_QUARANTINE: 'STOCK_ADJUST',
};

const INBOUND: MovementType[] = ['MAL_KABUL', 'SATIS_IADE'];
const OUTBOUND: MovementType[] = ['SATIS', 'TEDARIKCI_IADE', 'HASARLI', 'KAYIP', 'FIRE'];

const id = z.string().min(1);
const movementSchema = z.object({
  type: z.nativeEnum(MovementType),
  sourceWarehouseId: id.optional(),
  targetWarehouseId: id.optional(),
  documentNo: z.string().optional(),
  notes: z.string().optional(),
  idempotencyKey: id.optional(),
  items: z
    .array(
      z.object({
        variantId: id,
        sourceLocationId: id.optional(),
        targetLocationId: id.optional(),
        quantity: z.number().int().positive(),
        unitPrice: z.union([z.number().nonnegative(), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional(),
      })
    )
    .min(1),
});

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthContext(request, 'STOCK_VIEW');
    const searchParams = request.nextUrl.searchParams;

    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100);
    const skip = (page - 1) * limit;

    const type = searchParams.get('type');
    const variantId = searchParams.get('variantId');
    const locationId = searchParams.get('locationId');
    const warehouseId = searchParams.get('warehouseId');
    const documentNo = searchParams.get('documentNo');

    const where: any = { tenantId: auth.tenantId };
    if (type) where.type = { in: type.split(',') };
    if (variantId || locationId) {
      where.items = {
        some: {
          ...(variantId ? { variantId } : {}),
          ...(locationId ? { OR: [{ sourceLocationId: locationId }, { targetLocationId: locationId }] } : {}),
        },
      };
    }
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
          sourceWarehouse: { select: { name: true } },
          targetWarehouse: { select: { name: true } },
          createdBy: { select: { name: true } },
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
    const parsed = movementSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Geçersiz stok hareketi isteği.' }, { status: 400 });
    }
    const body = parsed.data;

    const permission = MOVEMENT_PERMISSION[body.type];
    if (!auth.roles.includes('ADMIN') && !auth.permissions.includes(permission)) {
      return NextResponse.json({ error: `Bu işlem için '${permission}' yetkisi gereklidir.` }, { status: 403 });
    }

    // The permission follows the type, so an inbound type must not take stock out, nor the reverse,
    // and a transfer must move stock rather than create or drop it. Not a ledger rule: reversals reuse
    // the original type with the ends swapped.
    if (
      (permission === 'STOCK_TRANSFER' && body.items.some((i) => !i.sourceLocationId || !i.targetLocationId)) ||
      (INBOUND.includes(body.type) && body.items.some((i) => i.sourceLocationId)) ||
      (OUTBOUND.includes(body.type) && body.items.some((i) => i.targetLocationId))
    ) {
      return NextResponse.json({ error: 'Hareket türü verilen lokasyonlarla uyuşmuyor.' }, { status: 400 });
    }

    const movement = await executeStockMovement({
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: body.type,
      sourceWarehouseId: body.sourceWarehouseId,
      targetWarehouseId: body.targetWarehouseId,
      documentNo: body.documentNo,
      notes: body.notes,
      idempotencyKey: body.idempotencyKey || `IDEM-${crypto.randomUUID()}`,
      items: body.items,
    });

    return NextResponse.json({ success: true, data: movement });
  } catch (error: any) {
    // Only our own messages reach the client; anything else may carry queries, paths or data.
    if (error instanceof LedgerError || error instanceof AuthError) {
      const code = error instanceof LedgerError ? error.code : undefined;
      return NextResponse.json({ error: error.message, code }, { status: error.statusCode });
    }
    console.error('Stock movement failed:', error);
    return NextResponse.json({ error: 'Stok hareketi kaydedilemedi.' }, { status: 500 });
  }
}
