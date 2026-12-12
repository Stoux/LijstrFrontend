import { test as base, expect } from '@playwright/test';
import { MockApi } from './mock-api';

export { PASSWORD, PING } from './mock-api';

/**
 * `api`: the mocked backend, logged in as an admin by default (`api.loginAs(null)` for a visitor,
 * before the first `page.goto`). `consoleErrors`: app errors only; the browser's own "Failed to
 * load resource" lines are the mocked 4xx answers the test asked for.
 */
export const test = base.extend<{ consoleErrors: string[]; api: MockApi }>({
  // auto: every page gets the mock, also in tests that never touch `api`
  api: [
    async ({ page }, use) => {
      const api = new MockApi();
      await api.install(page);
      await use(api);
    },
    { auto: true },
  ],
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await use(errors);
  },
});

export { expect };
