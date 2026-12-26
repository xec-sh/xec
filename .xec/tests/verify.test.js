import test from 'node:test';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { releaseCommand, ReleaseCommandError } from '@xec-sh/ops/release';
import { rm, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';

import { runChecks } from '../commands/verify.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
const invoke = (...args) => releaseCommand(root, process.execPath, [cli, 'verify', ...args], { timeoutMs: 30_000 });

test('the installed driver previews the local and extended checks without running them', async () => {
  const local = JSON.parse(await invoke('--dry-run'));
  const ci = JSON.parse(await invoke('--ci', '--dry-run'));
  assert.equal(local.mode, 'local');
  assert.equal(ci.mode, 'ci');
  assert.deepEqual(
    local.steps.map((step) => step.name),
    ['project-types', 'verification', 'first-automation']
  );
  assert.deepEqual(ci.steps.slice(0, local.steps.length), local.steps);
  assert.deepEqual(
    ci.steps.slice(local.steps.length).map((step) => step.name),
    ['package-build', 'repository-bootstrap']
  );
  for (const step of ci.steps) {
    assert.equal(step.command, process.execPath);
    assert.ok(Number.isSafeInteger(step.timeoutMs) && step.timeoutMs > 0);
    assert.ok(step.args.every((arg) => typeof arg === 'string' && arg !== 'verify'));
  }
  assert.deepEqual(JSON.parse(await invoke('--audit', '--dry-run')), { source: 'pnpm-lock.yaml', service: 'OSV' });
  await assert.rejects(invoke('--audit', '--ci', '--dry-run'), /cannot be used with/);
  await assert.rejects(invoke('--dry-run', '--c1'), /unknown option/);
  await assert.rejects(invoke('--dry-run', 'extra'), /too many arguments/);
});

const check = (source) => ({ name: 'probe', command: process.execPath, args: ['-e', source], timeoutMs: 10_000 });

test('a failed check preserves its exit status and stops the queue', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'xec-verify-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const marker = join(directory, 'continued');
  const steps = [
    check('process.exitCode = 7'),
    check(`require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`),
  ];
  await assert.rejects(runChecks(steps), (error) => error instanceof ReleaseCommandError && error.status === 7);
  assert.equal(existsSync(marker), false);
});

test('cancellation interrupts a running child and rejects verification', { timeout: 8_000 }, async () => {
  const signal = AbortSignal.timeout(500);
  await assert.rejects(runChecks([check('setInterval(() => {}, 1000)')], signal), (error) => {
    assert.ok(signal.aborted);
    return error instanceof ReleaseCommandError;
  });
});

test('the pnpm bootstrap refuses credentials, ambiguous pins and tampered bytes before exposing a tool', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pnpm-bootstrap-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { packageManager } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const version = packageManager.slice('pnpm@'.length);
  const base = 'exe.' + process.platform + '-' + process.arch;
  const key = "'@pnpm/" + base + '@' + version + "':";
  const lock = (await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).replaceAll('\r\n', '\n').split('\n---\n')[0];
  assert.ok(lock.includes(key));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ packageManager }));

  // Keep the production entry point, argv and environment. Replace only the network
  // boundary in the child, including on paths expected to fail before the request.
  const offline = `
    import assert from 'node:assert/strict';
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://registry.omnitron.dev/@pnpm/${base}/-/${base}-${version}.tgz');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.redirect, 'error');
      assert.equal(init.headers, undefined);
      return new Response('tampered archive');
    };
  `;
  const reject = async (content, reason, extra = {}) => {
    await writeFile(join(cwd, 'pnpm-lock.yaml'), content);
    const env = { RUNNER_TEMP: cwd, GITHUB_PATH: join(cwd, 'path'), GITHUB_ENV: join(cwd, 'env'), ...extra };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    const args = ['--import', 'data:text/javascript,' + encodeURIComponent(offline),
      join(root, '.github/actions/setup-pnpm/setup.mjs')];
    await assert.rejects(
      releaseCommand(cwd, process.execPath, args, { env, envMode: 'replace', timeoutMs: 10_000 }),
      error => error instanceof ReleaseCommandError && error.status === 1 && reason.test(error.stderr)
    );
    assert.deepEqual((await readdir(cwd)).sort(), ['package.json', 'pnpm-lock.yaml']);
  };
  await reject(lock, /credential-free/, { NODE_AUTH_TOKEN: 'fixture' });
  await reject(lock.replace('specifier: ' + version, 'specifier: 0.0.0'), /Package manager lock mismatch/);
  await reject(lock.replace(key, key + '\n  ' + key), /Expected one lock integrity/);
  await reject(lock.replace(key, "'missing':") + '\n---\n' + lock, /Expected one lock integrity/);
  await reject(lock.replaceAll('\n', '\r\n'), /Manager integrity mismatch/);
});
