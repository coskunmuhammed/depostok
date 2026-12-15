import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AuthContext, requireAuthContext } from '@/lib/auth-context';
import { canViewCost, withoutCost } from '@/lib/cost-visibility';
import { AppError } from '@/lib/errors/app-error';
import { LedgerError } from '@/lib/errors/ledger-errors';
import type { PermissionCode } from '@/lib/permissions';
import { runAsTenant } from '@/lib/prisma';

const INTERNAL_ERROR = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';

function failure(error: string, status: number, code?: string) {
  return NextResponse.json({ success: false, error, code }, { status });
}

/** Only our own messages reach the client; anything else may carry queries, paths or data. */
export function errorResponse(error: unknown, request: NextRequest): NextResponse {
  if (error instanceof AppError || error instanceof LedgerError) {
    return failure(error.message, error.statusCode, error.code);
  }
  if (error instanceof ZodError) return failure(error.errors[0]?.message ?? 'Geçersiz istek.', 400);
  if (error instanceof SyntaxError) return failure('Geçersiz istek gövdesi.', 400);
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return failure('Bu kayıt zaten mevcut.', 409);
  }
  // With the route named: Prisma can report a bad argument under the tenant statement it was batched with.
  console.error(`API error on ${request.method} ${request.nextUrl.pathname}:`, error);
  return failure(INTERNAL_ERROR, 500);
}

type RouteContext = { params: Promise<Record<string, string>> };

/** The same JSON answer without cost fields; an answer that is not JSON is returned as it is. */
async function hideCost(response: Response): Promise<Response> {
  if (response.body === null || !response.headers.get('content-type')?.includes('application/json')) return response;
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return NextResponse.json(withoutCost(await response.json()), { status: response.status, statusText: response.statusText, headers });
}

/**
 * A route handler that runs only for a signed-in, active user holding `permission`
 * (null: any signed-in user; a list: any one of them), with every query limited to that user's tenant.
 * A user without COST_VIEW gets its JSON answer without purchase or cost prices, whatever the handler read;
 * an answer in another format must leave them out itself.
 */
export function apiRoute<C = RouteContext>(
  permission: PermissionCode | PermissionCode[] | null,
  handler: (request: NextRequest, auth: AuthContext, context: C) => Promise<Response>,
  options: { allowPasswordChange?: boolean } = {}
) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    try {
      const auth = await requireAuthContext(request, permission ?? undefined, options);
      const response = await runAsTenant(auth.tenantId, () => handler(request, auth, context));
      return canViewCost(auth) ? response : await hideCost(response);
    } catch (error) {
      return errorResponse(error, request);
    }
  };
}
