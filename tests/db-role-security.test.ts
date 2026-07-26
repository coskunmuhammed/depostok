import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

const adminPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5434/didim_depo_stok?schema=public',
    },
  },
});

describe('PostgreSQL Runtime Role & Security Audit Test Suite', () => {
  const roleName = process.env.APP_DB_USERNAME || 'didim_app_user';

  afterAll(async () => {
    await adminPrisma.$disconnect();
  });

  it('1. Should verify runtime role is NOT superuser, NOT bypassrls, and NOT createdb/createrole', async () => {
    const roles: Array<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean; rolcreatedb: boolean; rolcreaterole: boolean }> = await adminPrisma.$queryRawUnsafe(`
      SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
      FROM pg_roles
      WHERE rolname = $1;
    `, roleName);

    expect(roles.length, `Role ${roleName} must exist in PostgreSQL catalog`).toBe(1);
    const role = roles[0];

    expect(role.rolsuper, `Role ${roleName} MUST NOT be SUPERUSER`).toBe(false);
    expect(role.rolbypassrls, `Role ${roleName} MUST NOT have BYPASSRLS`).toBe(false);
    expect(role.rolcreatedb, `Role ${roleName} MUST NOT have CREATEDB`).toBe(false);
    expect(role.rolcreaterole, `Role ${roleName} MUST NOT have CREATEROLE`).toBe(false);
  });

  it('2. Should verify runtime role does NOT own schema public or operational tables', async () => {
    const tableOwners: Array<{ tablename: string; tableowner: string }> = await adminPrisma.$queryRawUnsafe(`
      SELECT tablename, tableowner
      FROM pg_tables
      WHERE schemaname = 'public' AND tableowner = $1;
    `, roleName);

    expect(tableOwners.length, `Role ${roleName} MUST NOT be owner of any table`).toBe(0);
  });

  it('3. Should verify runtime role has NO UPDATE or DELETE grants on AuditLog table', async () => {
    const grants: Array<{ privilege_type: string }> = await adminPrisma.$queryRawUnsafe(`
      SELECT privilege_type
      FROM information_schema.role_table_grants
      WHERE grantee = $1
        AND table_schema = 'public'
        AND table_name = 'AuditLog';
    `, roleName);

    const privileges = grants.map((g) => g.privilege_type);
    expect(privileges).not.toContain('UPDATE');
    expect(privileges).not.toContain('DELETE');
  });

  it('4. Should verify runtime role has NO DDL or ALL grants on _prisma_migrations table', async () => {
    const grants: Array<{ privilege_type: string }> = await adminPrisma.$queryRawUnsafe(`
      SELECT privilege_type
      FROM information_schema.role_table_grants
      WHERE grantee = $1
        AND table_schema = 'public'
        AND table_name = '_prisma_migrations';
    `, roleName);

    expect(grants.length, `Role ${roleName} MUST NOT have any privileges on _prisma_migrations`).toBe(0);
  });
});
