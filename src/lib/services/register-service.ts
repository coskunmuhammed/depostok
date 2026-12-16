import bcrypt from 'bcryptjs';
import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { Prisma, RegisterStatus, RegisterSessionStatus } from '@prisma/client';
import { userAccessInclude } from '@/lib/auth-context';
import { isManagerUser } from '@/lib/manager';
import { checkRateLimit, clearRateLimit } from '@/lib/rate-limit';
import { AppError } from '@/lib/errors/app-error';
import { calculateExpectedSessionCash } from '@/lib/services/cash-movement-service';
import { NAMED_PERSON } from '@/lib/person-fields';
import { isSaleShelf } from '@/lib/location-kind';

export interface CreateRegisterInput {
  branchId: string;
  warehouseId: string;
  defaultLocationId: string;
  code: string;
  name: string;
  receiptPrinterName?: string;
}

/**
 * The cash difference above which closing a session needs a manager's approval, from the store settings.
 * The close window receives this same reading and compares its live difference against this amount.
 * A stored value that is not a number falls back to the default: the window receives it as JSON, where it
 * would arrive as null.
 */
async function readManagerApprovalThreshold(tx: Prisma.TransactionClient, tenantId: string): Promise<number> {
  const setting = await tx.systemSetting.findFirst({
    where: { tenantId, key: 'cashDifferenceManagerApprovalThreshold' },
  });
  const threshold = setting ? Number(setting.value) : NaN;
  return Number.isFinite(threshold) ? threshold : 250;
}

export async function getRegisters(auth: AuthContext, branchId?: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const where: any = { tenantId: auth.tenantId };
    if (branchId) where.branchId = branchId;

    return tx.cashRegister.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true, code: true } },
        warehouse: { select: { id: true, name: true, code: true } },
        defaultLocation: { select: { id: true, code: true } },
        sessions: {
          where: { status: RegisterSessionStatus.OPEN },
          include: {
            user: NAMED_PERSON,
          },
          take: 1,
          orderBy: { openedAt: 'desc' },
        },
      },
      orderBy: { code: 'asc' },
    });
  });
}

export async function createRegister(auth: AuthContext, input: CreateRegisterInput) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    // 1. Check permissions
    if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_REGISTER_VIEW')) {
      throw new AppError('Kasa oluşturma yetkiniz bulunmamaktadır.', 403);
    }

    // The shelf sales leave from has to be in the register's warehouse, and that warehouse in its branch.
    const location = await tx.location.findFirst({
      where: { id: input.defaultLocationId, warehouseId: input.warehouseId, tenantId: auth.tenantId },
      include: { warehouse: true },
    });
    if (!location || location.warehouse.branchId !== input.branchId) {
      throw new AppError('Şube, depo ve raf birbiriyle uyuşmuyor.');
    }
    // The till sells from this shelf and puts sound returns back on it, so a quarantine shelf cannot be it.
    if (!isSaleShelf(location)) {
      throw new AppError(`'${location.code}' karantina rafıdır; kasanın satış rafı satılabilir bir raf olmalıdır.`);
    }

    // 2. Check duplicate code
    const existing = await tx.cashRegister.findFirst({
      where: { tenantId: auth.tenantId, code: input.code },
    });
    if (existing) {
      throw new AppError(`'${input.code}' kodlu kasa zaten mevcut.`);
    }

    // 3. Create register
    const register = await tx.cashRegister.create({
      data: {
        tenantId: auth.tenantId,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        defaultLocationId: input.defaultLocationId,
        code: input.code.toUpperCase(),
        name: input.name,
        receiptPrinterName: input.receiptPrinterName,
        status: RegisterStatus.ACTIVE,
      },
    });

    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'CASH_REGISTER_CREATE',
        entity: 'CashRegister',
        entityId: register.id,
        details: { code: register.code, name: register.name },
      },
      tx
    );

    return register;
  });
}

export async function getActiveRegisterSession(auth: AuthContext, registerId: string) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const session = await tx.registerSession.findFirst({
      where: {
        tenantId: auth.tenantId,
        registerId,
        status: RegisterSessionStatus.OPEN,
      },
      include: {
        register: {
          include: {
            warehouse: true,
            defaultLocation: true,
          },
        },
        user: NAMED_PERSON,
      },
    });
    if (!session) return null;

    const { expectedCash } = await calculateExpectedSessionCash(auth.tenantId, session.id);
    const managerApprovalThreshold = await readManagerApprovalThreshold(tx, auth.tenantId);
    return { ...session, expectedCash, managerApprovalThreshold };
  });
}

export async function openRegisterSession(
  auth: AuthContext,
  registerId: string,
  openingCash: number,
  notes?: string
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    // Permission check
    if (
      !auth.roles.includes('ADMIN') &&
      !auth.permissions.includes('RETAIL_REGISTER_OPEN')
    ) {
      throw new AppError('Kasa oturumu açma yetkiniz bulunmamaktadır.', 403);
    }

    // Check register exists
    const register = await tx.cashRegister.findFirst({
      where: { id: registerId, tenantId: auth.tenantId },
    });
    if (!register) {
      throw new AppError('Kasa bulunamadı.');
    }

    if (register.status !== RegisterStatus.ACTIVE) {
      throw new AppError('Bu kasa aktif durumda değil.');
    }

    // Check if session is already open on this register
    const existingOpenSession = await tx.registerSession.findFirst({
      where: {
        tenantId: auth.tenantId,
        registerId,
        status: RegisterSessionStatus.OPEN,
      },
    });

    if (existingOpenSession) {
      throw new AppError('Bu kasada halihazırda açık bir oturum bulunmaktadır.');
    }

    if (openingCash < 0) {
      throw new AppError('Açılış nakit tutarı negatif olamaz.');
    }

    // Create session
    const session = await tx.registerSession.create({
      data: {
        tenantId: auth.tenantId,
        registerId,
        userId: auth.userId,
        openingCash,
        status: RegisterSessionStatus.OPEN,
        notes,
      },
      include: {
        register: true,
        user: NAMED_PERSON,
      },
    });

    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'REGISTER_SESSION_OPEN',
        entity: 'RegisterSession',
        entityId: session.id,
        details: { registerId, openingCash, registerCode: register.code },
      },
      tx
    );

    return session;
  });
}

export interface ManagerOverrideOptions {
  managerEmail?: string;
  managerPassword?: string;
  managerReason?: string;
}

export async function closeRegisterSession(
  auth: AuthContext,
  sessionId: string,
  closingCash: number,
  notes?: string,
  managerOverride?: ManagerOverrideOptions
) {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    // Permission check
    if (
      !auth.roles.includes('ADMIN') &&
      !auth.permissions.includes('RETAIL_REGISTER_CLOSE')
    ) {
      throw new AppError('Kasa oturumu kapatma yetkiniz bulunmamaktadır.', 403);
    }

    const session = await tx.registerSession.findFirst({
      where: { id: sessionId, tenantId: auth.tenantId, status: RegisterSessionStatus.OPEN },
      include: { register: true },
    });

    if (!session) {
      throw new AppError('Açık kasa oturumu bulunamadı.');
    }

    if (closingCash < 0) {
      throw new AppError('Kapanış nakit tutarı negatif olamaz.');
    }

    const awaitingReceipt = await tx.sale.count({
      where: { registerSessionId: sessionId, status: 'AWAITING_FISCAL' },
    });
    if (awaitingReceipt) {
      throw new AppError('Yazar kasada fiş bekleyen satış varken kasa kapatılamaz. Önce satışı sonuçlandırın.');
    }

    // The same sum the open session and the end-of-day report show.
    const {
      expectedCash,
      cashSalesTotal: totalCashSales,
      cashInTotal: manualCashIn,
      cashOutTotal: manualCashOut,
      cashReturnsTotal: cashReturns,
    } = await calculateExpectedSessionCash(auth.tenantId, sessionId);
    const difference = closingCash - expectedCash;
    const absDifference = Math.abs(difference);

    // Manager Override Threshold Check
    const managerThreshold = await readManagerApprovalThreshold(tx, auth.tenantId);

    if (absDifference > managerThreshold) {
      if (!managerOverride || !managerOverride.managerEmail || !managerOverride.managerPassword) {
        throw new AppError(
          `Kasa farkı (${difference > 0 ? '+' : ''}${difference.toFixed(2)} ₺) yönetici onay eşiğini (${managerThreshold.toFixed(2)} ₺) aştığı için YÖNETİCİ ONAYI gereklidir.`
        );
      }

      if (!managerOverride.managerReason || !managerOverride.managerReason.trim()) {
        throw new AppError('Yönetici onay açıklaması (sebep) girilmesi zorunludur.');
      }

      const attemptKey = `register-close:${auth.tenantId}:${auth.userId}`;
      if (!checkRateLimit(attemptKey).allowed) {
        throw new AppError('Çok fazla hatalı yönetici onayı denemesi. Lütfen 15 dakika sonra tekrar deneyin.');
      }

      const managerUser = await tx.user.findFirst({
        where: {
          tenantId: auth.tenantId,
          email: managerOverride.managerEmail.trim().toLowerCase(),
          status: 'ACTIVE',
        },
        include: userAccessInclude,
      });

      // One message for a wrong address, a wrong password and a non-manager: none of them is confirmed.
      if (
        !managerUser ||
        !(await bcrypt.compare(managerOverride.managerPassword, managerUser.passwordHash)) ||
        !isManagerUser(managerUser)
      ) {
        throw new AppError('Yönetici e-postası veya şifresi hatalı ya da bu hesap yönetici değil.');
      }
      clearRateLimit(attemptKey);

      await tx.managerApproval.create({
        data: {
          tenantId: auth.tenantId,
          actionType: 'REGISTER_SESSION_CLOSE_OVERRIDE',
          approverUserId: managerUser.id,
          targetEntity: 'RegisterSession',
          targetEntityId: sessionId,
          reason: managerOverride.managerReason.trim(),
          metadata: {
            difference,
            expectedCash,
            closingCash,
            threshold: managerThreshold,
          },
        },
      });

      await createAuditLog(
        {
          tenantId: auth.tenantId,
          userId: managerUser.id,
          action: 'REGISTER_SESSION_CLOSE_MANAGER_OVERRIDE',
          entity: 'RegisterSession',
          entityId: sessionId,
          details: {
            difference,
            expectedCash,
            closingCash,
            threshold: managerThreshold,
            reason: managerOverride.managerReason,
          },
        },
        tx
      );
    }

    const closedSession = await tx.registerSession.update({
      where: { id: sessionId },
      data: {
        status: RegisterSessionStatus.CLOSED,
        closedAt: new Date(),
        closingCash,
        expectedCash,
        difference,
        notes: notes || session.notes,
      },
      include: {
        register: true,
        user: NAMED_PERSON,
      },
    });

    // Create Notification if cash difference exists
    if (Math.abs(difference) > 0.01) {
      await tx.notification.create({
        data: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          type: 'CASH_DIFFERENCE',
          severity: Math.abs(difference) > 100 ? 'WARNING' : 'INFO',
          title: `Kasa Farkı Uyarısı (${session.register.name})`,
          message: `${session.register.name} kasa kapanışında ${difference.toFixed(2)} ₺ kasa farkı tespit edildi (Beklenen: ${expectedCash.toFixed(2)} ₺, Sayılan: ${closingCash.toFixed(2)} ₺).`,
          entityType: 'RegisterSession',
          entityId: sessionId,
          deduplicationKey: `CASH_DIFF_${sessionId}`,
        },
      });
    }

    await createAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: 'REGISTER_SESSION_CLOSE',
        entity: 'RegisterSession',
        entityId: closedSession.id,
        details: {
          registerId: session.registerId,
          openingCash: Number(session.openingCash),
          closingCash,
          expectedCash,
          difference,
        },
      },
      tx
    );

    return {
      session: closedSession,
      summary: {
        openingCash: Number(session.openingCash),
        totalCashSales,
        manualCashIn,
        manualCashOut,
        cashReturns,
        expectedCash,
        closingCash,
        difference,
      },
    };
  });
}
