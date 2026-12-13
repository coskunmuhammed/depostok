const { PrismaClient } = require('@prisma/client');

async function provisionRuntimeUser() {
  // Checked before the client is built: Prisma rejects a missing URL with an error
  // that does not name the variable.
  const databaseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Set it in .env before provisioning the runtime role.');
  }

  const username = process.env.APP_DB_USERNAME || 'didim_app_user';
  const password = process.env.APP_DB_PASSWORD;
  if (!password) {
    throw new Error('APP_DB_PASSWORD is not set. Set it in .env before provisioning the runtime role.');
  }

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
  });

  try {
    // The migrations grant and attach policies to this exact role name.
    if (username !== 'didim_app_user') {
      throw new Error('APP_DB_USERNAME must be didim_app_user: the RLS migration grants to that role.');
    }
    console.log(`🔒 Provisioning runtime PostgreSQL database role: ${username}`);

    // Check if role exists
    const res = await prisma.$queryRawUnsafe(
      `SELECT 1 FROM pg_roles WHERE rolname = $1`,
      username
    );

    if (!Array.isArray(res) || res.length === 0) {
      await prisma.$executeRawUnsafe(
        `CREATE ROLE "${username}" WITH LOGIN PASSWORD '${password.replace(/'/g, "''")}'`
      );
      console.log(`✅ Role "${username}" created with secure password.`);
    } else {
      await prisma.$executeRawUnsafe(
        `ALTER ROLE "${username}" WITH LOGIN PASSWORD '${password.replace(/'/g, "''")}'`
      );
      console.log(`✅ Role "${username}" password rotated successfully.`);
    }

    // Apply Least Privilege Grants
    await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO "${username}"`);
    await prisma.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${username}"`);
    await prisma.$executeRawUnsafe(`REVOKE UPDATE, DELETE ON "AuditLog" FROM "${username}"`);
    await prisma.$executeRawUnsafe(`REVOKE ALL ON TABLE "_prisma_migrations" FROM "${username}"`);
    await prisma.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${username}"`);

    console.log(`🛡️ Least privilege grants applied successfully to "${username}".`);
  } catch (err) {
    console.error('❌ Failed to provision runtime database user:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

provisionRuntimeUser();
