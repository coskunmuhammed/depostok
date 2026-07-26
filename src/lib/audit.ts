import { prisma } from '@/lib/prisma';

export interface CreateAuditLogParams {
  tenantId: string;
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export async function createAuditLog(params: CreateAuditLogParams, tx?: any) {
  try {
    const db = tx || prisma;
    return await db.auditLog.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId,
        details: params.details,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  } catch (error) {
    console.error('AuditLog Error:', error);
    // Audit log failure should not crash the main transaction
  }
}
