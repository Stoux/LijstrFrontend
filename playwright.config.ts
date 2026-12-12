import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets a second worktree run its own server next to another one on 4300
const port = Number(process.env['E2E_PORT'] ?? 4300);
// "localhost", not an IP: WebAuthn needs a domain as relying party id
const origin = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testIgnore: /screens\.spec\.ts/,
    },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
  ],
  // /api is mocked per test with page.route, so no backend is needed
  webServer: {
    command: `pnpm ng serve --port ${port} --host localhost`,
    url: origin,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
