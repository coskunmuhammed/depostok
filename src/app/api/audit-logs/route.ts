import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS, codesMatchingLabel } from '@/lib/status-labels';

export const GET = apiRoute('AUDIT_LOG_VIEW', async (request, auth) => {
  const searchParams = request.nextUrl.searchParams;

  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100);
  const skip = (page - 1) * limit;

  const action = searchParams.get('action');
  const entity = searchParams.get('entity');
  const search = searchParams.get('search');

  const where: any = { tenantId: auth.tenantId };

  if (action) where.action = action;
  if (entity) where.entity = entity;
  if (search) {
    where.OR = [
      { action: { contains: search, mode: 'insensitive' } },
      { entity: { contains: search, mode: 'insensitive' } },
      { entityId: { contains: search, mode: 'insensitive' } },
    ];
    // The screen shows actions and records by their Turkish names, so those names find them too.
    const actions = codesMatchingLabel(AUDIT_ACTION_LABELS, search);
    const entities = codesMatchingLabel(AUDIT_ENTITY_LABELS, search);
    if (actions.length > 0) where.OR.push({ action: { in: actions } });
    if (entities.length > 0) where.OR.push({ entity: { in: entities } });
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      include: {
        user: {
          select: { name: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return NextResponse.json({
    success: true,
    data: logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});
