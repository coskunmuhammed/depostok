import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { CashMovementType, RegisterSessionStatus } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';

export interface CreateCashMovementInput {
  registerSessionId: string;
  type: CashMovementType;
  amount: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
}

export async function createCashMovement(auth: AuthContext, input: CreateCashMovementInput) {
  // Only cash put in or taken out by hand is entered here: the other types carry no cash permission of
  // their own, and a refund's cash-out is booked by the return itself.
  if (input.type !== CashMovementType.CASH_IN && input.type !== CashMovementType.CASH_OUT) {
    throw new AppError('Geçersiz kasa hareketi türü.');
  }

  const canCashIn =
    auth.roles.includes('ADMIN') ||
    auth.permissions?.includes('RETAIL_CASH_IN');

  const canCashOut =
    auth.roles.includes('ADMIN') ||
    auth.permissions?.includes('RETAIL_CASH_OUT');

  if (input.type === CashMovementType.CASH_IN && !canCashIn) {
    throw new AppError('Kasa nakit girişi yapma yetkiniz bulunmamaktadır (RETAIL_CASH_IN).', 403);
  } else if (input.type === CashMovementType.CASH_OUT && !canCashOut) {
    throw new AppError('Kasa nakit çıkışı yapma yetkiniz bulunmamaktadır (RETAIL_CASH_OUT).', 403);
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new AppError('Kasa hareket tutarı 0’dan büyük olmalıdır.');
  }

  if (!input.reason || input.reason.trim().length === 0) {
    throw new AppError('Kasa hareketi için açıklama / sebep belirtilmesi zorunludur.');
  }

  const session = await prisma.registerSession.findFirst({
    where: { id: input.registerSessionId, tenantId: auth.tenantId },
  });

  if (!session || session.status !== RegisterSessionStatus.OPEN) {
    throw new AppError('Aktif ve açık bir kasa oturumu bulunamadı.');
  }

  return await prisma.$transaction(async (tx) => {
    const movement = await tx.cashMovement.create({
      data: {
        tenantId: auth.tenantId,
        registerSessionId: input.registerSessionId,
        type: input.type,
        amount: input.amount,
        reason: input.reason,
        referenceType: input.referenceType || null,
        referenceId: input.referenceId || null,
        createdById: auth.userId,
      },
    });

    // Create AuditLog
    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: `CASH_MOVEMENT_${input.type}`,
        entity: 'CashMovement',
        entityId: movement.id,
        details: { amount: input.amount, reason: input.reason },
      },
    });

    return movement;
  });
}

/**
 * Calculates server-side Expected Cash for a session using formula:
 * ExpectedCash = openingCash + cashSales + manualCashIn - cashReturns - manualCashOut
 */
export async function calculateExpectedSessionCash(
  tenantId: string,
  registerSessionId: string
): Promise<{
  openingCash: number;
  cashSalesTotal: number;
  cashInTotal: number;
  cashReturnsTotal: number;
  cashOutTotal: number;
  expectedCash: number;
}> {
  const session = await prisma.registerSession.findFirst({
    where: { id: registerSessionId, tenantId },
  });

  if (!session) {
    throw new AppError('Kasa oturumu bulunamadı.');
  }

  const openingCash = Number(session.openingCash || 0);

  // Cash Payments in this session
  const cashPayments = await prisma.payment.findMany({
    where: {
      tenantId,
      paymentType: 'CASH',
      // A sale waiting for its receipt, or taken back before it, keeps its payment rows but put no money in the drawer.
      sale: { registerSessionId, status: { in: ['COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED'] } },
    },
  });
  const cashSalesTotal = cashPayments.reduce((acc, p) => acc + Number(p.amount), 0);

  // Cash Movements in this session
  const movements = await prisma.cashMovement.findMany({
    where: { tenantId, registerSessionId },
  });

  let cashInTotal = 0;
  let cashOutTotal = 0;
  let cashReturnsTotal = 0;

  for (const m of movements) {
    const amt = Number(m.amount);
    if (m.type === CashMovementType.CASH_IN || m.type === CashMovementType.SALE_CASH_IN) {
      cashInTotal += amt;
    } else if (m.type === CashMovementType.CASH_OUT) {
      cashOutTotal += amt;
    } else if (m.type === CashMovementType.RETURN_CASH_OUT) {
      cashReturnsTotal += amt;
    }
  }

  const expectedCash = openingCash + cashSalesTotal + cashInTotal - cashReturnsTotal - cashOutTotal;

  return {
    openingCash,
    cashSalesTotal,
    cashInTotal,
    cashReturnsTotal,
    cashOutTotal,
    expectedCash,
  };
}
