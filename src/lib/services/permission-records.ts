import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '@/lib/permissions';

/** A row for every permission the code knows, so one added by a later version can be granted. */
export async function ensurePermissionRecords(tx: Prisma.TransactionClient): Promise<Map<string, string>> {
  await tx.permission.createMany({
    data: Object.keys(PERMISSIONS).map((code) => ({
      code,
      name: code.replace(/_/g, ' '),
      category: code.split('_')[0],
      description: `${code} yetkisi`,
    })),
    skipDuplicates: true,
  });
  return new Map((await tx.permission.findMany()).map((p) => [p.code, p.id]));
}
