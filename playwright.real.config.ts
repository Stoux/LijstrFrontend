import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = 4302;
// "localhost", not an IP: the backend makes the host of LIJSTR_PUBLIC_URL its WebAuthn RP id
const origin = `http://localhost:${port}`;
const backend = resolve(process.env['LIJSTR_BACKEND'] ?? `${homedir()}/Stuff/lijstr-backend-v2`);

/**
 * `pnpm e2e:real`: the app against a real backend (local profile: DBngin Postgres `lijstr_v3`,
 * dev seed users) and Mailpit (http://127.0.0.1:8025) for the reset and invite mails. Starts the
 * backend with this origin as its public URL, so mail links and passkeys point here. A backend
 * already running on 8090 is reused; it needs LIJSTR_PUBLIC_URL=http://localhost:4302 too.
 * Tests make fictional people (`@e2e.lijstr.test`) in their own groups through the seed admin;
 * the sweep before and after takes them out of every group and deactivates them.
 */
export default defineConfig({
  testDir: 'e2e/real',
  testMatch: '*.real.ts',
  // one database, one Mailpit, rate limits per IP: one test at a time
  workers: 1,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 90_000,
  globalSetup: './e2e/real/sweep.ts',
  globalTeardown: './e2e/real/sweep.ts',
  use: { baseURL: origin, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: './gradlew bootRun --args=--spring.profiles.active=local',
      cwd: backend,
      url: 'http://127.0.0.1:8090/api/v1/ping',
      env: { LIJSTR_PUBLIC_URL: origin },
      reuseExistingServer: true,
      timeout: 300_000,
    },
    {
      command: `pnpm ng serve --port ${port} --host localhost`,
      url: origin,
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
  ],
});
