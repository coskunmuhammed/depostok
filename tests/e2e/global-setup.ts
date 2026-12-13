// Logs in once as the seeded administrator and stores the session cookie for every e2e test.
// The password comes from the environment (E2E_ADMIN_PASSWORD, or ADMIN_SEED_PASSWORD from .env).
import { request, type FullConfig } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { requireEnv } from '../support/env';

export const STORAGE_STATE = path.join(__dirname, '.auth', 'admin.json');

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL ?? 'http://localhost:3000';
  const email = process.env.E2E_ADMIN_EMAIL ?? 'admin@didimkiyi.com';
  const password = process.env.E2E_ADMIN_PASSWORD ?? requireEnv('ADMIN_SEED_PASSWORD');

  const api = await request.newContext({ baseURL });
  const response = await api.post('/api/auth/login', { data: { email, password } });
  if (!response.ok()) {
    throw new Error(`E2E login failed with HTTP ${response.status()}. Run npm run setup first, or set E2E_ADMIN_PASSWORD.`);
  }

  // A freshly seeded account must change its password first. These tests are about the screens behind
  // that, so the flag is cleared rather than the developer's password replaced.
  if ((await response.json()).user.mustChangePassword) {
    const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
    await db.user.updateMany({ where: { email }, data: { mustChangePassword: false } });
    await db.$disconnect();
    await api.post('/api/auth/login', { data: { email, password } });
  }

  fs.mkdirSync(path.dirname(STORAGE_STATE), { recursive: true });
  await api.storageState({ path: STORAGE_STATE });
  await api.dispose();
}
