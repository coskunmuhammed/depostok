-- Until the user-add endpoint hashed passwords, it stored the password from the request as is.
-- Those values are hashed here with bcrypt at cost 10, as hashPassword does, so the person keeps the
-- password they were given. Because it sat readable in the database, they must set a new one at
-- their next sign-in.
--
-- A value starting with "$2" is taken for a bcrypt hash, or for a placeholder written to look like
-- one (the POS test lab cashier's), and left as it is: hashing the placeholder would make it a
-- working password. The old endpoint accepted any text, so a plain text password that happens to
-- start with "$2" also stays as it is, and that person still cannot sign in.
--
-- pgcrypto is needed only when there is something to hash and is dropped again if this created it,
-- so new installs never need the extension.
DO $$
DECLARE
    crypto_schema name;
    created_here boolean := false;
BEGIN
    -- "User" forces row level security. A migration account that does not bypass it would see no
    -- rows and mark this migration applied with the passwords still readable; with row_security off
    -- PostgreSQL raises an error instead.
    PERFORM set_config('row_security', 'off', true);

    IF NOT EXISTS (SELECT 1 FROM "User" WHERE "passwordHash" NOT LIKE '$2%') THEN
        RETURN;
    END IF;

    SELECT n.nspname INTO crypto_schema
    FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pgcrypto';

    IF crypto_schema IS NULL THEN
        CREATE EXTENSION pgcrypto;
        created_here := true;
        SELECT n.nspname INTO crypto_schema
        FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
        WHERE e.extname = 'pgcrypto';
    END IF;

    -- Prisma keeps DateTime values in UTC in columns without a time zone.
    EXECUTE format(
        'UPDATE "User"
            SET "passwordHash" = %1$I.crypt("passwordHash", %1$I.gen_salt(''bf'', 10)),
                "mustChangePassword" = true,
                "updatedAt" = now() AT TIME ZONE ''UTC''
          WHERE "passwordHash" NOT LIKE ''$2%%''',
        crypto_schema
    );

    IF created_here THEN
        DROP EXTENSION pgcrypto;
    END IF;
END
$$;
