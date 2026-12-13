import { expect, type Page } from '@playwright/test';

// Under next dev the first call to a route compiles it, which can outlast the 5 s expect wait, so a click
// that sends a request waits for that request's own response before the screen is checked.
export async function clickAndAwaitResponse(page: Page, method: string, path: RegExp, click: () => Promise<void>) {
  const answered = page.waitForResponse((r) => r.request().method() === method && path.test(new URL(r.url()).pathname));
  await click();
  expect((await answered).ok()).toBe(true);
}
