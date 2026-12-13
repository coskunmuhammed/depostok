import { AsyncLocalStorage } from 'node:async_hooks';
import { Prisma, PrismaClient } from '@prisma/client';

// On globalThis because Next can load this module once per bundle, and a tenant set through one
// copy has to be visible to queries made through another.
const globalForPrisma = global as unknown as {
  prismaClient?: PrismaClient;
  tenantStore?: AsyncLocalStorage<string>;
};
const tenantStore = (globalForPrisma.tenantStore ??= new AsyncLocalStorage<string>());

function client(): PrismaClient {
  if (!globalForPrisma.prismaClient) {
    // No fallback to DATABASE_URL: that login owns the tables and row level security does not apply to it.
    const url = process.env.RUNTIME_DATABASE_URL;
    if (!url) throw new Error('RUNTIME_DATABASE_URL tanımlı değil. .env dosyasına bakın (npm run setup üretir).');
    globalForPrisma.prismaClient = new PrismaClient({
      datasources: { db: { url } },
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  }
  return globalForPrisma.prismaClient;
}

/** Row level security limits every query made while `work` runs to this tenant, on the tables that have a tenantId. */
export function runAsTenant<T>(tenantId: string, work: () => Promise<T>): Promise<T> {
  return tenantStore.run(tenantId, work);
}

// Transaction-local, so a pooled connection never carries one request's tenant into the next.
function setTenant(db: Prisma.TransactionClient, tenantId: string) {
  return db.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, TRUE)`;
}

/** Outside runAsTenant the query runs as is, and the policies match no row. */
function scoped(run: (...args: unknown[]) => Prisma.PrismaPromise<unknown>) {
  return (...args: unknown[]) => {
    const tenantId = tenantStore.getStore();
    if (!tenantId) return run(...args);
    const db = client();
    return db.$transaction([setTenant(db, tenantId), run(...args)]).then((results) => results[1]);
  };
}

type TransactionOptions = Parameters<PrismaClient['$transaction']>[1];

function transaction(work: (tx: Prisma.TransactionClient) => Promise<unknown>, options?: TransactionOptions) {
  const tenantId = tenantStore.getStore();
  return client().$transaction(async (tx) => {
    if (tenantId) await setTenant(tx, tenantId);
    return work(tx);
  }, options);
}

const RAW_METHODS = new Set(['$queryRaw', '$queryRawUnsafe', '$executeRaw', '$executeRawUnsafe']);

export const prisma = new Proxy({} as PrismaClient, {
  get(_, property) {
    if (property === '$transaction') return transaction;
    const db = client();
    const member = Reflect.get(db, property);
    if (typeof member === 'function') {
      return RAW_METHODS.has(property as string) ? scoped(member.bind(db)) : member.bind(db);
    }
    if (typeof property !== 'string' || property.startsWith('$') || typeof member !== 'object') return member;
    return new Proxy(member as object, {
      get(delegate, method) {
        const operation = Reflect.get(delegate, method);
        return typeof operation === 'function' ? scoped(operation.bind(delegate)) : operation;
      },
    });
  },
});

export async function withTenantTransaction<T>(
  tenantId: string,
  callback: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return runAsTenant(tenantId, () => prisma.$transaction(callback, { maxWait: 15000, timeout: 20000 }));
}
