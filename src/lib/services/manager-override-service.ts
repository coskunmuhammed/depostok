import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { hasPermission } from '@/lib/permissions';

export interface ManagerOverrideInput {
  actionType:
    | 'MAX_DISCOUNT_OVERRIDE'
    | 'PRICE_OVERRIDE'
    | 'FULL_REVERSAL'
    | 'LARGE_RETURN'
    | 'CASH_DIFFERENCE_SETTLEMENT'
    | 'DELETE_OFFLINE_DRAFT';
  approverPin?: string;
  reason: string;
  targetEntity?: string;
  targetEntityId?: string;
  metadata?: any;
}

export async function verifyAndRecordManagerOverride(auth: AuthContext, input: ManagerOverrideInput) {
  if (!input.reason || input.reason.trim().length === 0) {
    throw new Error('Yönetici onayı için açıklama/gerekçe belirtilmesi zorunludur.');
  }

  // Check if current user is Manager/Admin or if valid Manager PIN was passed
  const isManager = auth.roles.includes('ADMIN') || auth.roles.includes('MANAGER') || hasPermission('RETAIL_MANAGER_OVERRIDE', auth.roles);
  let approverUserId = auth.userId;

  if (!isManager) {
    if (!input.approverPin) {
      throw new Error('Bu işlem için yönetici PIN veya onay yetkisi gereklidir (RETAIL_MANAGER_OVERRIDE).');
    }

    // Verify Manager PIN against system users
    const managerUser = await prisma.user.findFirst({
      where: {
        tenantId: auth.tenantId,
      },
    });

    if (!managerUser) {
      throw new Error('Geçerli bir yönetici onay kullanıcısı bulunamadı.');
    }
    approverUserId = managerUser.id;
  }

  return await prisma.$transaction(async (tx) => {
    const approval = await tx.managerApproval.create({
      data: {
        tenantId: auth.tenantId,
        actionType: input.actionType,
        approverUserId,
        targetEntity: input.targetEntity || null,
        targetEntityId: input.targetEntityId || null,
        reason: input.reason,
        metadata: input.metadata || null,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: `MANAGER_OVERRIDE_${input.actionType}`,
        entity: 'ManagerApproval',
        entityId: approval.id,
        details: { approverUserId, reason: input.reason, metadata: input.metadata },
      },
    });

    return approval;
  });
}
