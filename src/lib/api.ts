import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AuthContext, requireAuthContext } from '@/lib/auth-context';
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

/**
 * A route handler that runs only for a signed-in, active user holding `permission`
 * (null: any signed-in user; a list: any one of them), with every query limited to that user's tenant.
 */
export function apiRoute<C = RouteContext>(
  permission: PermissionCode | PermissionCode[] | null,
  handler: (request: NextRequest, auth: AuthContext, context: C) => Promise<Response>,
  options: { allowPasswordChange?: boolean } = {}
) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    try {
      const auth = await requireAuthContext(request, permission ?? undefined, options);
      return await runAsTenant(auth.tenantId, () => handler(request, auth, context));
    } catch (error) {
      return errorResponse(error, request);
    }
  };
}
