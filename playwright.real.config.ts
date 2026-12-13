import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { E2E_DB } from './e2e/real/backend';

const port = 4302;
// "localhost", not an IP: the backend makes the host of LIJSTR_PUBLIC_URL its WebAuthn RP id
const origin = `http://localhost:${port}`;
const backend = resolve(process.env['LIJSTR_BACKEND'] ?? `${homedir()}/Stuff/lijstr-backend-v2`);
/** Its own database, never the dev one with the real import. */
const database = E2E_DB;
/** TMDB on when the workspace has a key (search, `POST /titles/ensure`, the series flow). */
const tmdbKeyFile = resolve(backend, '.audit/keys/tmdb.key');
const tmdbKey =
  process.env['TMDB_API_KEY'] ??
  (existsSync(tmdbKeyFile) ? readFileSync(tmdbKeyFile, 'utf8').trim() : '');

/**
 * `pnpm e2e:real`: the app against a real backend and Mailpit (http://127.0.0.1:8025) for the
 * reset and invite mails. Starts the backend (local profile: dev seed users) on its own ports
 * (API 8094, Actuator 8095, so a dev backend on 8090 is never reused) against its own database
 * `lijstr_v3_e2e` (created when missing, Flyway migrates it), with this origin as its public URL
 * so mail links and passkeys point here. Tests make fictional people (`@e2e.lijstr.test`) in their
 * own groups through the seed admin; the sweep before and after takes them out of every group and
 * deactivates them. Films and shows come from TMDB (`POST /titles/ensure`); without a key the
 * flows that need them skip.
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
      // createdb fails when it exists already: fine
      command: `(createdb -h 127.0.0.1 -U postgres ${database} 2>/dev/null || true) && ./gradlew bootRun --args=--spring.profiles.active=local`,
      cwd: backend,
      url: 'http://127.0.0.1:8094/api/v1/ping',
      env: {
        LIJSTR_PUBLIC_URL: origin,
        LIJSTR_DB_URL: `jdbc:postgresql://127.0.0.1:5432/${database}`,
        SERVER_PORT: '8094',
        MANAGEMENT_SERVER_PORT: '8095',
        TMDB_API_KEY: tmdbKey,
      },
      reuseExistingServer: true,
      timeout: 300_000,
    },
    {
      command: `pnpm ng serve --port ${port} --host localhost --proxy-config proxy.real.conf.json`,
      url: origin,
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
  ],
});
