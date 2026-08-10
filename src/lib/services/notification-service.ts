import { prisma } from '@/lib/prisma';

export interface CreateNotificationParams {
  tenantId: string;
  userId?: string;
  roleId?: string;
  type: string;
  severity?: 'CRITICAL' | 'WARNING' | 'INFO' | 'SUCCESS';
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  deduplicationKey?: string;
  metadata?: any;
}

export async function createNotification(params: CreateNotificationParams) {
  const { tenantId, deduplicationKey } = params;

  if (deduplicationKey) {
    const existing = await prisma.notification.findUnique({
      where: {
        tenantId_deduplicationKey: {
          tenantId,
          deduplicationKey,
        },
      },
    });
    if (existing) {
      return existing; // Return existing notification without duplicating
    }
  }

  return prisma.notification.create({
    data: {
      tenantId: params.tenantId,
      userId: params.userId,
      roleId: params.roleId,
      type: params.type,
      severity: params.severity || 'INFO',
      title: params.title,
      message: params.message,
      entityType: params.entityType,
      entityId: params.entityId,
      deduplicationKey: params.deduplicationKey,
      metadata: params.metadata || undefined,
    },
  });
}

export async function getNotifications(tenantId: string, userId?: string, isRead?: boolean, limit = 50) {
  return prisma.notification.findMany({
    where: {
      tenantId,
      ...(userId ? { OR: [{ userId }, { userId: null }] } : {}),
      ...(isRead !== undefined ? { isRead } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

export async function markNotificationAsRead(tenantId: string, notificationId: string) {
  return prisma.notification.updateMany({
    where: { id: notificationId, tenantId },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function markAllNotificationsAsRead(tenantId: string, userId?: string) {
  return prisma.notification.updateMany({
    where: {
      tenantId,
      isRead: false,
      ...(userId ? { OR: [{ userId }, { userId: null }] } : {}),
    },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function getUnreadCount(tenantId: string, userId?: string) {
  return prisma.notification.count({
    where: {
      tenantId,
      isRead: false,
      ...(userId ? { OR: [{ userId }, { userId: null }] } : {}),
    },
  });
}
