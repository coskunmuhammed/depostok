import { defineConfig, devices } from '@playwright/test';
import { STORAGE_STATE } from './tests/e2e/global-setup';
import { STAND_IN_TSM_TOKEN } from './tests/support/fake-hugin';

const PORT = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://localhost:${PORT}`;
// The register stand-in the fiscal-device journeys start; the app under test talks to it on this port.
const HUGIN_STAND_IN_PORT = Number(process.env.E2E_HUGIN_PORT ?? 3987);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalSetup: './tests/e2e/global-setup.ts',
  outputDir: 'test-results',
  use: {
    baseURL,
    storageState: STORAGE_STATE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: {
      HUGIN_GATEWAY_URL: `http://127.0.0.1:${HUGIN_STAND_IN_PORT}`,
      HUGIN_SOFTWARE_ID: '1234567890',
      HUGIN_HARDWARE_ID: 'e2e-server',
      HUGIN_TSM_TOKEN: STAND_IN_TSM_TOKEN,
      HUGIN_TIMEOUT_MS: '5000',
    },
    timeout: 180_000,
  },
});
