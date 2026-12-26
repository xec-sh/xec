import test from 'node:test';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

test('the pnpm bootstrap retries only gateway errors, verifies the pin and limits simultaneous downloads', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pnpm-bootstrap-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { packageManager } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const version = packageManager.slice('pnpm@'.length);
  const base = 'exe.' + process.platform + '-' + process.arch;
  const key = "'@pnpm/" + base + '@' + version + "':";
  const lock = (await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).replaceAll('\r\n', '\n').split('\n---\n')[0];
  assert.ok(lock.includes(key));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ packageManager }));

  // Use the actual entry point and GitHub env files. Simulate the registry,
  // clock and native platform executable in this isolated child only.
  const env = { RUNNER_TEMP: cwd, GITHUB_PATH: join(cwd, 'path'), GITHUB_ENV: join(cwd, 'env') };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const probe = async (content, statuses, reason, extra = {}) => {
    await writeFile(join(cwd, 'pnpm-lock.yaml'), content);
    const offline = `
      import assert from 'node:assert/strict';
      import timers from 'node:timers/promises';
      import child from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      const statuses = ${JSON.stringify(statuses)};
      let signal;
      timers.setTimeout = async (ms, _, options) => {
        assert.equal(options.signal, signal);
        assert.ok(ms >= 1000 && ms < 5000);
      };
      child.execFileSync = (file, args) => {
        if (file === 'tar') return;
        assert.deepEqual(args, ['--version']);
        return '${version}';
      };
      syncBuiltinESMExports();
      globalThis.fetch = async (url, init) => {
        assert.equal(url, 'https://registry.omnitron.dev/@pnpm/${base}/-/${base}-${version}.tgz');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.redirect, 'error');
        assert.equal(init.headers, undefined);
        signal ??= init.signal;
        assert.equal(init.signal, signal);
        assert.ok(statuses.length, 'Unexpected retry');
        return new Response('fixture archive', { status: statuses.shift() });
      };
      process.on('exit', () => { if (statuses.length) process.exitCode = 2; });
    `;
    const args = ['--import', 'data:text/javascript,' + encodeURIComponent(offline),
      join(root, '.github/actions/setup-pnpm/setup.mjs')];
    const run = releaseCommand(cwd, process.execPath, args, {
      env: { ...env, ...extra }, envMode: 'replace', timeoutMs: 10_000,
    });
    if (!reason) {
      await run;
      return;
    }
    await assert.rejects(run,
      error => error instanceof ReleaseCommandError && error.status === 1 && reason.test(error.stderr)
    );
    assert.deepEqual((await readdir(cwd)).sort(), ['package.json', 'pnpm-lock.yaml']);
  };
  await probe(lock, [], /credential-free/, { NODE_AUTH_TOKEN: 'fixture' });
  await probe(lock.replace('specifier: ' + version, 'specifier: 0.0.0'), [], /Package manager lock mismatch/);
  await probe(lock.replace(key, key + '\n  ' + key), [], /Expected one lock integrity/);
  await probe(lock.replace(key, "'missing':") + '\n---\n' + lock, [], /Expected one lock integrity/);
  await probe(lock.replaceAll('\n', '\r\n'), [200], /Manager integrity mismatch/);
  await probe(lock, [502, 200], /Manager integrity mismatch/);
  await probe(lock, [403], /Package manager download failed: 403/);
  await probe(lock, [502, 503, 504, 502], /Package manager download failed: 502/);

  const digest = 'sha512-' + createHash('sha512').update('fixture archive').digest('base64');
  const integrity = lock.split(key)[1].match(/sha512-[A-Za-z0-9+/]+==/)[0];
  await probe(lock.replace(integrity, digest), [502, 503, 504, 200]);
  const settings = Object.fromEntries((await readFile(env.GITHUB_ENV, 'utf8')).trim()
    .split(/\r?\n/).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  assert.equal(settings.NPM_CONFIG_REGISTRY, 'https://registry.omnitron.dev/');
  for (const [option, expected] of Object.entries({
    registry: settings.NPM_CONFIG_REGISTRY, networkConcurrency: '6', fetchRetries: '4', fetchRetryFactor: '2',
    fetchRetryMintimeout: '3000', fetchRetryMaxtimeout: '20000',
  })) {
    const actual = await releaseCommand(settings.PNPM_CONFIG_HOME, 'pnpm', ['config', 'get', option], {
      env: { ...settings, PNPM_CONFIG_OFFLINE: 'true' }, timeoutMs: 10_000,
    });
    assert.equal(actual, expected, option);
  }
});
