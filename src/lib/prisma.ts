import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/**
 * Execute Prisma operations inside a PostgreSQL Transaction with Session Variable set for RLS:
 * SET LOCAL app.current_tenant_id = 'tenantId'
 */
export async function withTenantTransaction<T>(
  tenantId: string,
  callback: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<T>
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      // Set PostgreSQL Local Session Variable for RLS Policy Enforcement
      await tx.$executeRawUnsafe(
        `SET LOCAL app.current_tenant_id = '${tenantId.replace(/'/g, "''")}';`
      );

      return callback(tx);
    },
    { maxWait: 15000, timeout: 20000 }
  );
}
