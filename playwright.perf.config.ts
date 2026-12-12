import { defineConfig, devices } from '@playwright/test';

const port = 4301;
const origin = `http://localhost:${port}`;

/**
 * Measurements, not tests: `pnpm perf`. Runs the list-engine spike on an optimized build (the
 * `perf` configuration: production settings, dev routes kept) on a throttled 390 px Chromium and
 * on WebKit with an iPhone profile. Numbers land in `test-results/vlist-perf/`.
 */
export default defineConfig({
  testDir: 'e2e/perf',
  testMatch: '*.perf.ts',
  // one at a time: parallel runs would compete for the CPU being measured
  workers: 1,
  reporter: 'list',
  timeout: 180_000,
  use: { baseURL: origin },
  projects: [
    {
      name: 'chromium-390-4x',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
    { name: 'webkit-iphone', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: `pnpm ng serve --configuration perf --port ${port} --host localhost`,
    url: origin,
    reuseExistingServer: !process.env['CI'],
    timeout: 300_000,
  },
});
