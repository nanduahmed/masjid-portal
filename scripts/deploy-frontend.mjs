#!/usr/bin/env node
// Build the Vite frontend with VITE_API_BASE set to the deployed Neon Function URL and
// publish it to Cloudflare Workers Static Assets (wrangler.jsonc).
//
// Usage:
//   node scripts/deploy-frontend.mjs                # build + `wrangler deploy` (needs `wrangler login`)
//   node scripts/deploy-frontend.mjs --build-only   # build frontend/dist only
//   node scripts/deploy-frontend.mjs --temporary    # no login: deploy to a temporary preview URL
//   node scripts/deploy-frontend.mjs --api-url https://<branch-id>-api.compute.<cell>.<region>.aws.neon.tech
//
// Without --api-url (or VITE_API_BASE) it reads the URL from `neon functions get api -o json`.
// With --build-only and no API URL it builds a same-origin bundle (API_BASE = "").
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';
const argv = process.argv.slice(2);
const buildOnly = argv.includes('--build-only');
const temporary = argv.includes('--temporary');

function option(name, fallback) {
  const eq = argv.find((arg) => arg.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const index = argv.indexOf(name);
  if (index !== -1 && index + 1 < argv.length && !argv[index + 1].startsWith('--')) return argv[index + 1];
  return fallback;
}

const quote = (value) => (IS_WINDOWS && /[\s&|<>^"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);

function run(command, args, { cwd = ROOT, env = process.env, capture = false } = {}) {
  const executable = IS_WINDOWS && !command.toLowerCase().endsWith('.exe') ? `${command}.cmd` : command;
  const result = spawnSync(executable, args.map(quote), {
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

function neonFunctionUrl() {
  const output = run('neon', ['functions', 'get', 'api', '-o', 'json'], { capture: true });
  return JSON.parse(output).invocation_url;
}

function main() {
  let apiBase = option('--api-url', process.env.VITE_API_BASE || '');
  if (!apiBase && !buildOnly) apiBase = neonFunctionUrl();
  apiBase = apiBase.replace(/\/+$/, '');
  if (!apiBase) {
    console.warn('VITE_API_BASE is empty: the frontend will call /api on its own origin.');
  } else {
    console.log(`Building frontend with VITE_API_BASE=${apiBase}`);
  }
  run('npm', ['run', 'build'], {
    cwd: resolve(ROOT, 'frontend'),
    env: { ...process.env, VITE_API_BASE: apiBase },
  });
  if (buildOnly) {
    console.log('\nBuilt frontend/dist. Publish it with: npx wrangler deploy');
    return;
  }
  console.log(
    temporary
      ? '\n==> Publishing frontend/dist to a temporary Cloudflare Workers preview'
      : '\n==> Publishing frontend/dist to Cloudflare Workers Static Assets',
  );
  run('npx', ['wrangler', 'deploy', ...(temporary ? ['--temporary'] : [])], { cwd: ROOT });
}

try {
  main();
} catch (error) {
  console.error(`\nFrontend deploy failed: ${error.message}`);
  process.exit(1);
}
