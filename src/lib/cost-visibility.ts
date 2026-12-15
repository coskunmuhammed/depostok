import type { AuthContext } from '@/lib/auth-context';

/**
 * A product's purchase price and a variant's cost price, under every name an answer gives them:
 * the variant's cost is copied into sale lines (`costPriceSnapshot`) and stock movement lines (`costPrice`).
 */
export const COST_FIELDS: ReadonlySet<string> = new Set(['purchasePrice', 'costPrice', 'costPriceSnapshot']);

export function canViewCost(auth: Pick<AuthContext, 'roles' | 'permissions'>): boolean {
  return auth.roles.includes('ADMIN') || auth.permissions.includes('COST_VIEW');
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
