import './support/owner-connection';
import { describe, it, expect } from 'vitest';
import { checkRateLimit, clearRateLimit } from '../src/lib/rate-limit';
import { signJWTToken, verifyJWTToken } from '../src/lib/auth';

describe('Authentication & Security Hardening Tests', () => {
  it('1. Should block after 5 failed login attempts per key (Rate Limiting)', () => {
    const testKey = 'test-ip-rate-limit-127.0.0.1';
    clearRateLimit(testKey);

    for (let i = 1; i <= 5; i++) {
      const res = checkRateLimit(testKey, 5, 60000);
      expect(res.allowed).toBe(true);
    }

    // 6th attempt must be blocked
    const blockedRes = checkRateLimit(testKey, 5, 60000);
    expect(blockedRes.allowed).toBe(false);
    expect(blockedRes.remaining).toBe(0);

    clearRateLimit(testKey);
  });

  it('2. Should encode and verify JWT tokens securely', async () => {
    const payload = {
      userId: 'usr-999',
      tenantId: 'tenant-abc',
      email: 'sec@didimkiyi.com',
      name: 'Security Test',
      roles: ['MANAGER'],
      permissions: ['STOCK_VIEW'],
    };

    const token = await signJWTToken(payload);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');

    const decoded = await verifyJWTToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe('usr-999');
    expect(decoded?.tenantId).toBe('tenant-abc');
  });

  it('3. Should return null when verifying invalid or tampered JWT token', async () => {
    const invalidToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tamperedpayload.signature';
    const decoded = await verifyJWTToken(invalidToken);
    expect(decoded).toBeNull();
  });
});
