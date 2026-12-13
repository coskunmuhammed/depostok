import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { userAccessInclude } from '@/lib/auth-context';
import { isManager, isManagerUser } from '@/lib/manager';
import { checkRateLimit, clearRateLimit } from '@/lib/rate-limit';
import bcrypt from 'bcryptjs';
import { AppError } from '@/lib/errors/app-error';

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

async function findPinOwner(auth: AuthContext, pin: string): Promise<string> {
  // A PIN is a few digits, so guessing has to be cut off.
  const attemptKey = `manager-pin:${auth.tenantId}:${auth.userId}`;
  if (!checkRateLimit(attemptKey).allowed) {
    throw new AppError('Çok fazla hatalı PIN denemesi. Lütfen 15 dakika sonra tekrar deneyin.');
  }

  const candidates = await prisma.user.findMany({
    where: { tenantId: auth.tenantId, status: 'ACTIVE', pinHash: { not: null } },
    include: userAccessInclude,
  });

  const owners: string[] = [];
  for (const user of candidates.filter(isManagerUser)) {
    if (await bcrypt.compare(String(pin), user.pinHash!)) owners.push(user.id);
  }

  // Two managers with one PIN cannot be told apart, so neither is recorded.
  if (owners.length !== 1) {
    throw new AppError('Yönetici PIN kodu hatalı.');
  }
  clearRateLimit(attemptKey);
  return owners[0];
}

export async function verifyAndRecordManagerOverride(auth: AuthContext, input: ManagerOverrideInput) {
  if (!input.reason || input.reason.trim().length === 0) {
    throw new AppError('Yönetici onayı için açıklama/gerekçe belirtilmesi zorunludur.');
  }

  // A typed PIN names its owner as approver; without one only a signed-in manager approves.
  let approverUserId = auth.userId;
  if (input.approverPin) {
    approverUserId = await findPinOwner(auth, input.approverPin);
  } else if (!isManager(auth.roles, auth.permissions)) {
    throw new AppError('Bu işlem için yönetici PIN veya onay yetkisi gereklidir (RETAIL_MANAGER_OVERRIDE).');
  }

  return await prisma.$transaction(async (tx) => {
    const approval = await tx.managerApproval.create({
      data: {
        tenantId: auth.tenantId,
        actionType: input.actionType,
        approverUserId,
        requestedById: auth.userId,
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
