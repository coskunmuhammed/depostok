// Brings a database that was built outside migrations (for example with `prisma db push`) under
// migration control, without changing its data.
//
// 1. Refuses to continue unless the database already matches prisma/schema.prisma (empty diff).
// 2. Removes migration-history rows that name migrations which no longer exist in this repo.
// 3. Marks the baseline migration as applied, so `migrate deploy` only runs the RLS migration.
//
// Usage: DATABASE_URL=... node scripts/adopt-existing-db.js
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const BASELINE = '20260726120000_baseline';
const root = path.resolve(__dirname, '..');
const prismaBin = path.join(root, 'node_modules', '.bin', 'prisma');
const databaseUrl = process.env.DATABASE_URL;

function fail(message) {
  console.error(`❌ ${message}`);
  process.exit(1);
}

async function main() {
  if (!databaseUrl) fail('DATABASE_URL is not set.');

  const diff = spawnSync(
    prismaBin,
    ['migrate', 'diff', '--from-url', databaseUrl, '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code'],
    { cwd: root, encoding: 'utf8', env: process.env }
  );
  if (diff.status !== 0) {
    const script = execFileSync(
      prismaBin,
      ['migrate', 'diff', '--from-url', databaseUrl, '--to-schema-datamodel', 'prisma/schema.prisma', '--script'],
      { cwd: root, encoding: 'utf8', env: process.env }
    );
    console.error(script);
    fail('The database does not match prisma/schema.prisma. Review the SQL above and fix it by hand before adopting.');
  }
  console.log('✅ Schema matches prisma/schema.prisma.');

  const known = fs
    .readdirSync(path.join(root, 'prisma', 'migrations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const [{ exists }] = await prisma.$queryRawUnsafe(
      `SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists`
    );
    if (exists) {
      const removed = await prisma.$executeRawUnsafe(
        `DELETE FROM "_prisma_migrations" WHERE migration_name <> ALL($1::text[])`,
        known
      );
      console.log(`🧹 Removed ${removed} history row(s) for migrations that no longer exist.`);
    }
  } finally {
    await prisma.$disconnect();
  }

  execFileSync(prismaBin, ['migrate', 'resolve', '--applied', BASELINE], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  execFileSync(prismaBin, ['migrate', 'deploy'], { cwd: root, stdio: 'inherit', env: process.env });
  console.log('✅ Database adopted. `prisma migrate status` should report it as up to date.');
}

main().catch((error) => fail(error.message));
