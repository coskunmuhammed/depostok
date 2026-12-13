// For test files that build fixtures across tenants and call services directly: they connect as the
// table owner. tests/runtime-role.test.ts is the one that holds the application to row level security.
import { requireEnv } from './env';

process.env.RUNTIME_DATABASE_URL = requireEnv('DATABASE_URL');
