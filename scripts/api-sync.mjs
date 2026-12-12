// Copies the backend's generated spec into api/openapi.json, then regenerates the client.
import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';

const backend = process.env.LIJSTR_BACKEND ?? '../lijstr-backend-v2';
const source = resolve(backend, 'build/openapi.json');

if (!existsSync(source)) {
  console.error(`No spec at ${source}. Build the backend first or set LIJSTR_BACKEND.`);
  process.exit(1);
}

copyFileSync(source, 'api/openapi.json');
console.log(`Copied ${source}`);
execSync('pnpm api', { stdio: 'inherit' });
