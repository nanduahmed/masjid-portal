#!/usr/bin/env node
// Deploy the Masjid Finance portal to Neon:
//   1. `neon deploy --env .env` applies neon.ts (the Python `api` Function + receipts bucket).
//   2. The frontend is built with VITE_API_BASE pointing at the deployed Function URL, then
//      published to Cloudflare Workers Static Assets with `wrangler deploy`.
//
// Usage:
//   node scripts/deploy-neon.mjs                 # API deploy, then frontend build + publish
//   node scripts/deploy-neon.mjs --api-only      # only `neon deploy --env .env`
//   node scripts/deploy-neon.mjs --frontend-only # only build + publish the frontend
//   node scripts/deploy-neon.mjs --no-publish    # API + frontend build, don't run wrangler
//   node scripts/deploy-neon.mjs --temporary     # publish frontend to a temporary preview URL
//   node scripts/deploy-neon.mjs --env-file .env.production
//   FRONTEND_ORIGIN=https://app.example.com node scripts/deploy-neon.mjs
//     # adds FRONTEND_ORIGIN to CORS_ORIGINS for the API deploy
//
// The frontend cannot be hosted by a Neon Function (Neon Functions do not host websites),
// so it is published as static assets on Cloudflare Workers (see wrangler.jsonc / DEPLOY.md).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

const argv = process.argv.slice(2);
const hasFlag = (flag) => argv.includes(flag);
function option(name, fallback) {
  const eq = argv.find((arg) => arg.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const index = argv.indexOf(name);
  if (index !== -1 && index + 1 < argv.length && !argv[index + 1].startsWith('--')) return argv[index + 1];
  return fallback;
}

const envFile = resolve(ROOT, option('--env-file', process.env.NEON_ENV_FILE || '.env'));
const apiOnly = hasFlag('--api-only');
const frontendOnly = hasFlag('--frontend-only');
const publish = !hasFlag('--no-publish');
const temporary = hasFlag('--temporary');

function parseEnvFile(file) {
  const values = {};
  if (!existsSync(file)) return values;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index === -1) continue;
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[line.slice(0, index).trim()] = value;
  }
  return values;
}

const quote = (value) => (IS_WINDOWS && /[\s&|<>^"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);

function run(command, args, { cwd = ROOT, env = process.env, capture = false } = {}) {
  const executable = IS_WINDOWS && !command.toLowerCase().endsWith('.exe') ? `${command}.cmd` : command;
  // With shell: true on Windows, executables such as "C:\Program Files\nodejs\node.exe"
  // must be wrapped in quotes themselves so cmd.exe finds the path correctly.
  const shellExecutable = IS_WINDOWS && /\s/.test(executable) ? `"${executable}"` : executable;
  const result = spawnSync(shellExecutable, args.map(quote), {
    cwd,
    env,
    encoding: 'utf8',
    shell: IS_WINDOWS,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const details = capture ? `\n${result.stdout || ''}${result.stderr || ''}`.trim() : '';
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}${details}`);
  }
  return result.stdout || '';
}

function getFunctionUrl() {
  const output = run('neon', ['functions', 'get', 'api', '-o', 'json'], { capture: true });
  const info = JSON.parse(output);
  return info.invocation_url.replace(/\/+$/, '');
}

function deployApi() {
  const fileEnv = parseEnvFile(envFile);
  const env = { ...process.env };
  const frontendOrigin = option('--frontend-origin', process.env.FRONTEND_ORIGIN || '');
  if (frontendOrigin) {
    const origins = new Set(
      (process.env.CORS_ORIGINS || fileEnv.CORS_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    );
    origins.add(frontendOrigin);
    env.CORS_ORIGINS = [...origins].join(',');
    console.log(`CORS_ORIGINS for this deploy: ${env.CORS_ORIGINS}`);
  }
  console.log('\n==> Deploying API Function and branch services with `neon deploy`');
  run('neon', ['deploy', '--env', envFile, '--no-env-pull'], { env });
}

function deployFrontend() {
  console.log(`\n==> ${publish ? 'Building and publishing' : 'Building'} the frontend`);
  const args = ['scripts/deploy-frontend.mjs'];
  let apiUrl = option('--api-url', process.env.VITE_API_BASE || '');
  if (!apiUrl) {
    try {
      apiUrl = getFunctionUrl();
    } catch {
      // no deployed Function yet; deploy-frontend.mjs will build a same-origin bundle
    }
  }
  if (apiUrl) args.push('--api-url', apiUrl);
  if (!publish) args.push('--build-only');
  if (temporary) args.push('--temporary');
  run(process.execPath, args, { cwd: ROOT });
}

async function main() {
  if (!frontendOnly) {
    deployApi();
    const url = getFunctionUrl();
    console.log(`API Function URL: ${url}`);
    try {
      const response = await fetch(`${url}/api/health`);
      console.log(`Health check: GET ${url}/api/health -> ${response.status} ${await response.text()}`);
      if (!response.ok) process.exitCode = 1;
    } catch (error) {
      console.warn(`Health check could not reach ${url}/api/health: ${error.message}`);
      process.exitCode = 1;
    }
    const origins = (parseEnvFile(envFile).CORS_ORIGINS || '').trim();
    if (origins && origins.split(',').every((origin) => /localhost|127\.0\.0\.1/.test(origin.trim()))) {
      console.warn(
        '\nNote: CORS_ORIGINS only allows localhost origins. After publishing the Cloudflare frontend, ' +
          'set CORS_ORIGINS to include its URL (for example https://masjid-finance-portal.<your-subdomain>.workers.dev) ' +
          'in .env (or pass FRONTEND_ORIGIN) and redeploy the API, otherwise browser API calls will be blocked by CORS.',
      );
    }
  }
  if (!apiOnly) deployFrontend();
}

main().catch((error) => {
  console.error(`\nDeploy failed: ${error.message}`);
  process.exit(1);
});
