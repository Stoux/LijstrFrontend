// ng build with build-time env baked in (unset Sentry DSN = Sentry off).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const defines = {
  LIJSTR_SENTRY_DSN_WEB: process.env.LIJSTR_SENTRY_DSN_WEB ?? '',
  LIJSTR_VAPID_PUBLIC: process.env.LIJSTR_VAPID_PUBLIC ?? '',
  LIJSTR_WEB_VERSION: version,
};

const args = [
  'build',
  ...Object.entries(defines).map(([key, value]) => `--define=${key}=${JSON.stringify(value)}`),
  ...process.argv.slice(2),
];
const result = spawnSync('ng', args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
