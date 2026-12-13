-- The application connects as didim_app_user, whose row level security needs a tenant. Signing in is
-- the one query that has an e-mail and no tenant yet, so it goes through this function, which runs
-- as the migration owner and hands back only the two ids needed to continue under the policies.
CREATE OR REPLACE FUNCTION auth_login_candidate(login_email text)
    RETURNS TABLE (user_id text, tenant_id text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
AS $$
    SELECT u."id", u."tenantId" FROM "User" u
    WHERE u."email" = login_email
    ORDER BY u."createdAt", u."id"
    LIMIT 1
$$;

REVOKE ALL ON FUNCTION auth_login_candidate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_login_candidate(text) TO "didim_app_user";
