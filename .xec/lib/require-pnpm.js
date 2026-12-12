import { readFileSync } from 'node:fs';

// Enforce the workspace's package manager before installing any dependency.
const { packageManager } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const [name, version] = packageManager.split('@');
const actual = process.env.npm_config_user_agent?.split(' ')[0];
if (name !== 'pnpm' || !version || actual !== 'pnpm/' + version) {
  console.error('This workspace requires ' + packageManager + '. Run pnpm install --frozen-lockfile.');
  process.exitCode = 1;
}
