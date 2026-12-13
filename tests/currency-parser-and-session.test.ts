import './support/owner-connection';
import { describe, it, expect, beforeAll } from 'vitest';
import { parseCurrencyInput, formatCurrency, sanitizeTypingInput } from '@/lib/utils/currency-parser';
import { prisma } from '@/lib/prisma';
import { closeRegisterSession } from '@/lib/services/register-service';
import { ensureManager, MANAGER_PASSWORD } from './support/manager';

describe('Currency Parser & Session Reconciliation Unit & Integration Suite', () => {
  let tenantId: string;
  let cashierUserId: string;
  let managerUserId: string;

  beforeAll(async () => {
    const tenant = await prisma.tenant.findFirst();
    if (tenant) tenantId = tenant.id;

    const cashier = await prisma.user.findFirst({ where: { email: 'kasiyer@didim.com' } });
    if (cashier) cashierUserId = cashier.id;

    const manager = await prisma.user.findFirst({ where: { tenantId } });
    if (manager) managerUserId = manager.id;
  });

  describe('1. Centralized Currency Parser Tests', () => {
    it('parses integer string 3000 correctly', () => {
      expect(parseCurrencyInput('3000')).toBe(3000);
    });

    it('parses dot decimal string 3000.50 correctly', () => {
      expect(parseCurrencyInput('3000.50')).toBe(3000.50);
    });

    it('parses comma decimal string 3000,50 correctly', () => {
      expect(parseCurrencyInput('3000,50')).toBe(3000.50);
    });

    it('parses Turkish thousand dot string 3.000,50 correctly', () => {
      expect(parseCurrencyInput('3.000,50')).toBe(3000.50);
    });

    it('parses US thousand comma string 3,000.50 correctly', () => {
      expect(parseCurrencyInput('3,000.50')).toBe(3000.50);
    });

    it('returns 0 for negative values', () => {
      expect(parseCurrencyInput('-500')).toBe(0);
      expect(parseCurrencyInput(-100)).toBe(0);
    });

    it('returns 0 for invalid non-numeric strings', () => {
      expect(parseCurrencyInput('abc')).toBe(0);
      expect(parseCurrencyInput(null)).toBe(0);
      expect(parseCurrencyInput(undefined)).toBe(0);
    });

    it('sanitizes input typing max 2 decimals and limit', () => {
      expect(sanitizeTypingInput('3000', '.')).toBe('3000.');
      expect(sanitizeTypingInput('3000.', '5')).toBe('3000.5');
      expect(sanitizeTypingInput('3000.5', '0')).toBe('3000.50');
      expect(sanitizeTypingInput('3000.50', '9')).toBe('3000.50'); // limits 2 decimals
    });
  });

  describe('2. Manager Override Threshold Logic Tests', () => {
    it('throws manager approval error when cash difference exceeds threshold (250 ₺)', async () => {
      const mockAuth: any = {
        tenantId,
        userId: cashierUserId || 'user-1',
        roles: ['CASHIER'],
        permissions: ['RETAIL_REGISTER_CLOSE'],
      };

      // Create dummy open session
      const register = await prisma.cashRegister.findFirst({ where: { tenantId } });
      if (!register) throw new Error('Register missing');

      const session = await prisma.registerSession.create({
        data: {
          tenantId,
          registerId: register.id,
          userId: cashierUserId || 'user-1',
          openingCash: 500,
          status: 'OPEN',
        },
      });

      // Closing with 3000 cash when expected is 500 -> Difference is +2500 ₺ (Exceeds 250 ₺ threshold)
      await expect(closeRegisterSession(mockAuth, session.id, 3000)).rejects.toThrow(
        /yönetici onay eşiğini.*aştığı için YÖNETİCİ ONAYI gereklidir/i
      );

      // Clean up draft session
      await prisma.registerSession.delete({ where: { id: session.id } });
    });

    it('successfully closes session with manager override credentials when difference exceeds threshold', async () => {
      const mockAuth: any = {
        tenantId,
        userId: cashierUserId || 'user-1',
        roles: ['CASHIER'],
        permissions: ['RETAIL_REGISTER_CLOSE'],
      };

      const register = await prisma.cashRegister.findFirst({ where: { tenantId } });
      if (!register) throw new Error('Register missing');

      const session = await prisma.registerSession.create({
        data: {
          tenantId,
          registerId: register.id,
          userId: cashierUserId || 'user-1',
          openingCash: 500,
          status: 'OPEN',
        },
      });

      const result = await closeRegisterSession(mockAuth, session.id, 3000, 'Vardiya kapanışı', {
        managerEmail: (await ensureManager(tenantId)).email,
        managerPassword: MANAGER_PASSWORD,
        managerReason: 'Test sayım fazlası onaylandı',
      });

      expect(result.session.status).toBe('CLOSED');
      expect(result.summary.difference).toBe(2500);

      // Verify ManagerApproval record created
      const approval = await prisma.managerApproval.findFirst({
        where: { targetEntityId: session.id },
      });
      expect(approval).toBeDefined();
      expect(approval?.actionType).toBe('REGISTER_SESSION_CLOSE_OVERRIDE');
    });
  });
});
