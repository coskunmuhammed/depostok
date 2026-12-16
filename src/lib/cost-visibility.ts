import type { AuthContext } from '@/lib/auth-context';

/**
 * A product's purchase price and a variant's cost price, under every name an answer gives them:
 * the variant's cost is copied into sale lines (`costPriceSnapshot`) and stock movement lines (`costPrice`).
 */
export const COST_FIELDS: ReadonlySet<string> = new Set(['purchasePrice', 'costPrice', 'costPriceSnapshot']);

export function canViewCost(auth: Pick<AuthContext, 'roles' | 'permissions'>): boolean {
  return auth.roles.includes('ADMIN') || auth.permissions.includes('COST_VIEW');
}

/** Movements whose lines carry the unit cost the goods were bought at as `unitPrice`: goods receipts and supplier returns. */
const BOUGHT_AT_COST_MOVEMENTS: ReadonlySet<string> = new Set(['MAL_KABUL', 'TEDARIKCI_IADE']);

/**
 * A stock movement line as `auth` may see it. A goods receipt or supplier return line keeps its unit cost under the
 * names a sale line uses for its sale price, which apiRoute's filter lets through, so it is left out here.
 */
export function movementLineFor<T extends object>(auth: Pick<AuthContext, 'roles' | 'permissions'>, movementType: string, line: T) {
  if (canViewCost(auth) || !BOUGHT_AT_COST_MOVEMENTS.has(movementType)) return line;
  const { unitPrice: _unitPrice, lineTotal: _lineTotal, ...rest } = line as T & { unitPrice?: unknown; lineTotal?: unknown };
  return rest;
}

/** A copy of a parsed JSON value with every cost field left out, at any depth. */
export function withoutCost(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutCost);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !COST_FIELDS.has(key))
      .map(([key, entry]) => [key, withoutCost(entry)])
  );
}
