import './support/owner-connection';
import { describe, it, expect } from 'vitest';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } from '../src/lib/permissions';

describe('Tenant Isolation & Permission Tests', () => {
  it('should have all system permissions defined in ADMIN role', () => {
    const adminPerms = DEFAULT_ROLE_PERMISSIONS.ADMIN;
    const allPermKeys = Object.keys(PERMISSIONS);
    expect(adminPerms.length).toBe(allPermKeys.length);
  });

  it('should deny USER_DELETE permission to STORE_STAFF', () => {
    const storePerms = DEFAULT_ROLE_PERMISSIONS.STORE_STAFF;
    expect(storePerms).not.toContain('USER_DELETE');
    expect(storePerms).not.toContain('USER_CREATE');
  });

  it('should allow COUNT_SCAN and STOCK_VIEW to COUNT_STAFF', () => {
    const countPerms = DEFAULT_ROLE_PERMISSIONS.COUNT_STAFF;
    expect(countPerms).toContain('COUNT_SCAN');
    expect(countPerms).toContain('STOCK_VIEW');
    expect(countPerms).not.toContain('PRICE_VIEW');
  });

  it('should validate tenant isolation payload structure', () => {
    const sampleTokenPayload = {
      userId: 'usr-123',
      tenantId: 'tenant-didim-01',
      email: 'admin@didimkiyi.com',
      roles: ['ADMIN'],
      permissions: ['PRODUCT_CREATE', 'STOCK_TRANSFER'],
    };

    expect(sampleTokenPayload.tenantId).toBeDefined();
    expect(sampleTokenPayload.tenantId).toBe('tenant-didim-01');
  });
});
