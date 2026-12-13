// For test files that build fixtures across tenants and call services directly: they connect as the
// table owner. Row level security is exercised by access-control.test.ts and rls-integration.test.ts,
// which run on the runtime role.
import { requireEnv } from './env';

process.env.RUNTIME_DATABASE_URL = requireEnv('DATABASE_URL');
