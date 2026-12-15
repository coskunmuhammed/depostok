import type { Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';

const NOT_FOUND = {
  branch: 'Şube bulunamadı.',
  category: 'Kategori bulunamadı.',
  customer: 'Müşteri bulunamadı.',
  customerGroup: 'Müşteri grubu bulunamadı.',
  goodsReceipt: 'Mal kabul kaydı bulunamadı.',
  location: 'Raf bulunamadı.',
  priceList: 'Fiyat listesi bulunamadı.',
  product: 'Ürün bulunamadı.',
  productVariant: 'Varyant bulunamadı.',
  purchaseOrder: 'Satın alma siparişi bulunamadı.',
  supplier: 'Tedarikçi bulunamadı.',
  warehouse: 'Depo bulunamadı.',
} as const;

export type TenantReference = keyof typeof NOT_FOUND;

type IdLookup = {
  findMany(args: {
    where: { tenantId: string; id: { in: string[] } };
    select: { id: true };
  }): Promise<{ id: string }[]>;
};

/**
 * Throws a 404 unless every given id names a `model` row of this tenant. PostgreSQL checks a foreign
 * key past row level security, so without this a write accepts an id that another tenant owns.
 * The tenantId filter keeps the check right on a connection that row level security does not limit.
 * Empty values (undefined, null, '') are skipped: they leave the column empty.
 */
export async function requireTenantRows(
  db: Prisma.TransactionClient,
  tenantId: string,
  model: TenantReference,
  ids: unknown
): Promise<void> {
  const given = (Array.isArray(ids) ? ids : [ids]).filter((id) => id !== undefined && id !== null && id !== '');
  if (given.length === 0) return;
  if (given.some((id) => typeof id !== 'string')) throw new AppError(NOT_FOUND[model], 404);

  const wanted = [...new Set(given as string[])];
  const lookup = db[model] as unknown as IdLookup;
  const found = await lookup.findMany({ where: { tenantId, id: { in: wanted } }, select: { id: true } });
  if (found.length !== wanted.length) throw new AppError(NOT_FOUND[model], 404);
}
