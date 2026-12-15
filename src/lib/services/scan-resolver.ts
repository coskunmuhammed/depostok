import { Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';

/**
 * Finds the shelf a handheld scan or typed code names. A shelf barcode is unique in the tenant;
 * a shelf code is unique only inside one warehouse, so a code two warehouses share is refused
 * unless `warehouseId` narrows it.
 */
export async function resolveShelf(tx: Prisma.TransactionClient, tenantId: string, input: string, warehouseId?: string) {
  const text = input.trim();
  if (!text) throw new AppError('Raf kodu boş olamaz.');

  const include = { warehouse: { select: { id: true, name: true, type: true } } };
  const byBarcode = await tx.location.findFirst({
    where: { tenantId, barcode: { equals: text, mode: 'insensitive' } },
    include,
  });
  const matches = byBarcode
    ? [byBarcode]
    : await tx.location.findMany({
        where: { tenantId, code: { equals: text, mode: 'insensitive' }, ...(warehouseId ? { warehouseId } : {}) },
        include,
      });

  if (matches.length === 0) {
    throw new AppError(
      warehouseId ? `'${text}' rafı bu sayımın deposunda bulunamadı.` : `'${text}' raf kodu ya da barkodu bulunamadı.`,
      404
    );
  }
  if (matches.length > 1) {
    const names = matches.map((l) => l.warehouse.name).join(', ');
    throw new AppError(`'${text}' raf kodu birden çok depoda var (${names}). Rafın barkodunu okutun.`);
  }
  const shelf = matches[0];
  if (warehouseId && shelf.warehouseId !== warehouseId) {
    throw new AppError(`'${shelf.code}' rafı bu sayımın deposunda değil (${shelf.warehouse.name}).`);
  }
  return shelf;
}

/** Finds the product variant a scanned barcode, or a typed variant SKU, names. Deleted products are not found. */
export async function resolveVariant(tx: Prisma.TransactionClient, tenantId: string, input: string) {
  const text = input.trim();
  if (!text) throw new AppError('Barkod boş olamaz.');

  const include = { product: { select: { name: true, isDeleted: true } } };
  const barcode = await tx.barcode.findFirst({
    where: { tenantId, code: text },
    include: { variant: { include } },
  });
  const variant =
    barcode?.variant ??
    (await tx.productVariant.findFirst({
      where: { tenantId, variantSku: { equals: text, mode: 'insensitive' } },
      include,
    }));

  if (!variant || variant.product.isDeleted) {
    throw new AppError(`'${text}' barkodlu ürün bulunamadı.`, 404);
  }
  return variant;
}
