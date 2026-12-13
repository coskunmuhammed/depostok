import { NextRequest, NextResponse } from 'next/server';
import { prisma, runAsTenant } from '@/lib/prisma';
import { errorResponse } from '@/lib/api';
import { comparePassword, signJWTToken } from '@/lib/auth';
import { resolveAccess, userAccessInclude } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { checkRateLimit, clearRateLimit, extractClientIp } from '@/lib/rate-limit';
import { setSessionCookie } from '@/lib/session-cookie';

// One message for an unknown address, a disabled account and a wrong password, so accounts cannot be listed.
function refused() {
  return NextResponse.json({ error: 'Geçersiz e-posta veya şifre.' }, { status: 401 });
}

export async function POST(request: NextRequest) {
  try {
    const ip = extractClientIp(request.headers);
    const body = await request.json();
    const { email, password } = body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json({ error: 'E-posta ve şifre zorunludur.' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    // Without a trusted address the limit is per account: a caller cannot reset it by changing a header.
    const rateLimitKey = `login:${ip ?? '-'}:${cleanEmail}`;

    // Rate Limiting Check (Max 5 attempts per 15 mins)
    const rateLimit = checkRateLimit(rateLimitKey, 5, 15 * 60 * 1000);
    if (!rateLimit.allowed) {
      const minutesLeft = Math.ceil(rateLimit.resetInMs / (60 * 1000));
      return NextResponse.json(
        { error: `Çok fazla hatalı giriş denemesi. Lütfen ${minutesLeft} dakika sonra tekrar deneyin.` },
        { status: 429 }
      );
    }

    const [candidate] = await prisma.$queryRaw<{ user_id: string; tenant_id: string }[]>`
      SELECT user_id, tenant_id FROM auth_login_candidate(${cleanEmail})`;
    if (!candidate) return refused();

    return await runAsTenant(candidate.tenant_id, async () => {
      const user = await prisma.user.findFirst({
        where: { id: candidate.user_id },
        include: { tenant: true, ...userAccessInclude },
      });
      if (!user) return refused();

      const audit = (action: string, details: Record<string, unknown>) =>
        createAuditLog({
          tenantId: user.tenantId,
          userId: user.id,
          action,
          entity: 'User',
          entityId: user.id,
          details,
          ipAddress: ip,
        });

      if (user.status !== 'ACTIVE') {
        await audit('LOGIN_BLOCKED_OR_INVALID', { email: cleanEmail, status: user.status });
        return refused();
      }

      if (!(await comparePassword(password, user.passwordHash))) {
        await audit('LOGIN_FAILED', { email: cleanEmail, reason: 'Invalid password' });
        return refused();
      }

      // Successful login -> Clear rate limit counter
      clearRateLimit(rateLimitKey);

      const { roles, permissions } = resolveAccess(user);
      const jwtToken = await signJWTToken({
        userId: user.id,
        tenantId: user.tenantId,
        email: user.email,
        name: user.name,
        roles,
        permissions,
        mustChangePassword: user.mustChangePassword,
      });

      await audit('LOGIN_SUCCESS', { email: user.email, roles });

      const response = NextResponse.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          mustChangePassword: user.mustChangePassword,
          tenant: {
            id: user.tenant.id,
            name: user.tenant.name,
            code: user.tenant.code,
          },
          roles,
          permissions,
        },
      });
      setSessionCookie(response, jwtToken);
      return response;
    });
  } catch (error) {
    return errorResponse(error, request);
  }
}
