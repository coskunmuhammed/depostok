// Test connection strings come from the environment only: no default password lives in the repo.
// Copy .env.example to .env (scripts/setup-local.sh does this) or export the variables before running tests.
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Copy .env.example to .env or export ${name} before running the tests.`);
  }
  return value;
}
