// Until the user-add endpoint hashed passwords, it wrote the password from the request into
// "passwordHash": readable in the database, and refused at sign-in, which compares bcrypt hashes.
// The migration that hashes those values runs here on real rows; signing in goes through the real
// routes on the runtime database role. Like on a real install, it hashes every plain text row in
// the database, not only this file's.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { requireEnv } from './support/env';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as changePassword } from '@/app/api/auth/change-password/route';

const owner = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const migration = readFileSync(
  path.join(__dirname, '../prisma/migrations/20261215120000_hash_plaintext_passwords/migration.sql'),
  'utf8'
);
const runMigration = () => owner.$executeRawUnsafe(migration);
const run = `${Date.now()}`;
const POS_TEST_LAB_PLACEHOLDER = '$2a$10$hashedTestPasswordForDevModeOnly123456789';
let tenantId: string;

type Handler = (request: NextRequest, context: any) => Promise<Response>;

async function call(handler: Handler, body: unknown, cookie?: string) {
  const request = new NextRequest('http://localhost/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve({}) });
  const session = response.headers.get('set-cookie')?.match(/didim_session=[^;]+/)?.[0];
  return { status: response.status, body: await response.json(), cookie: session };
}

// The row the endpoint wrote before the fix: the password as sent, a role it made up on the fly,
// column defaults for everything else.
async function addedFromOldPanel(name: string, email: string, password: string) {
  const role = await owner.role.upsert({
    where: { tenantId_name: { tenantId, name: 'DEPO_SORUMLUSU' } },
    update: {},
    create: { tenantId, name: 'DEPO_SORUMLUSU', description: 'DEPO_SORUMLUSU Yetki Rolü' },
  });
  return owner.user.create({
    data: { tenantId, name, email, passwordHash: password, status: 'ACTIVE', userRoles: { create: { roleId: role.id } } },
  });
}

const credentials = (row: { passwordHash: string; mustChangePassword: boolean; updatedAt: Date }) => ({
  passwordHash: row.passwordHash,
  mustChangePassword: row.mustChangePassword,
  updatedAt: row.updatedAt,
});

beforeAll(async () => {
  const tenant = await owner.tenant.create({ data: { name: 'Kıyı Butik', code: `PWD-${run}` } });
  tenantId = tenant.id;
});

afterAll(async () => {
  await owner.$disconnect();
});

describe('hashing the passwords the user-add endpoint stored as plain text', () => {
  it('signs the person in with the password they were given, then makes them set a new one', async () => {
    const people = [
      { name: 'Mehmet Yılmaz', email: `mehmet-${run}@kiyi.test`, password: 'Depo2026!' },
      { name: 'Ayşe Kaya', email: `ayse-${run}@kiyi.test`, password: 'Kıyı-Şifre-ğü9' },
    ];
    for (const person of people) await addedFromOldPanel(person.name, person.email, person.password);
    expect((await call(login, { email: people[0].email, password: people[0].password })).status).toBe(401);

    await runMigration();

    for (const person of people) {
      const row = await owner.user.findFirstOrThrow({ where: { tenantId, email: person.email } });
      expect(row.passwordHash).toMatch(/^\$2a\$10\$[./A-Za-z0-9]{53}$/);
      expect(row.passwordHash).not.toContain(person.password);

      const signedIn = await call(login, { email: person.email, password: person.password });
      expect(signedIn.status).toBe(200);
      expect(signedIn.body.user.mustChangePassword).toBe(true);
    }
    expect((await call(login, { email: people[1].email, password: 'Kiyi-Sifre-gu9' })).status).toBe(401);

    const mehmet = people[0];
    const session = await call(login, { email: mehmet.email, password: mehmet.password });
    const changed = await call(changePassword, { currentPassword: mehmet.password, newPassword: 'Yeni-Depo-Sifre-2027' }, session.cookie);
    expect(changed.status).toBe(200);
    expect((await call(login, { email: mehmet.email, password: mehmet.password })).status).toBe(401);
    const withNewPassword = await call(login, { email: mehmet.email, password: 'Yeni-Depo-Sifre-2027' });
    expect(withNewPassword.status).toBe(200);
    expect(withNewPassword.body.user.mustChangePassword).toBe(false);
  });

  it('leaves bcrypt hashes and the POS test lab placeholder alone, and changes nothing when run again', async () => {
    const manager = await owner.user.create({
      data: {
        tenantId, name: 'Elif Müdür', email: `elif-${run}@kiyi.test`,
        passwordHash: await bcrypt.hash('Mudur-Sifresi-41', 10), mustChangePassword: false,
      },
    });
    const cashier = await owner.user.create({
      data: { tenantId, name: 'Test Kasiyer', email: `kasiyer-${run}@kiyi.test`, passwordHash: POS_TEST_LAB_PLACEHOLDER },
    });
    const clerk = await addedFromOldPanel('Can Demir', `can-${run}@kiyi.test`, 'Raf-Sayim-88');

    await runMigration();
    const clerkHashed = await owner.user.findUniqueOrThrow({ where: { id: clerk.id } });
    expect(clerkHashed.passwordHash).not.toBe('Raf-Sayim-88');
    await runMigration();

    for (const before of [manager, cashier, clerkHashed]) {
      const after = await owner.user.findUniqueOrThrow({ where: { id: before.id } });
      expect(credentials(after)).toEqual(credentials(before));
    }
    const managerSignIn = await call(login, { email: manager.email, password: 'Mudur-Sifresi-41' });
    expect(managerSignIn.status).toBe(200);
    expect(managerSignIn.body.user.mustChangePassword).toBe(false);
    expect((await call(login, { email: cashier.email, password: POS_TEST_LAB_PLACEHOLDER })).status).toBe(401);
  });
});
