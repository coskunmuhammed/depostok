import { defineConfig } from 'vitest/config';
import path from 'path';

// All integration tests share one PostgreSQL database and some of them toggle its triggers,
// so files run one after another. Playwright specs under tests/e2e have their own runner.
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    // .env sets NODE_ENV=development for the app; the rate limiter switches itself off in development.
    env: { NODE_ENV: 'test' },
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
