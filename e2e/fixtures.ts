import { type Page, test as base, expect } from '@playwright/test';

export const PING = { app: 'lijstr', version: '3.0.0-SNAPSHOT', time: '2026-12-12T10:00:00Z' };

/** Every /api call answers like a healthy backend unless a test routes it differently. */
export async function mockApi(page: Page): Promise<void> {
  await page.route('**/api/**', (route) => {
    if (new URL(route.request().url()).pathname === '/api/v1/ping') {
      return route.fulfill({ json: PING });
    }
    return route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'https://lijstr.nl/errors/not_found',
        title: 'Not found',
        status: 404,
        errorCode: 'not_found',
      }),
    });
  });
}

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await use(errors);
  },
  page: async ({ page }, use) => {
    await mockApi(page);
    await use(page);
  },
});

export { expect };
