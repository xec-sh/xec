import test from 'node:test';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { rm, mkdtemp } from 'node:fs/promises';
import { releaseCommand, ReleaseCommandError } from '@xec-sh/ops/release';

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
    ['project-types', 'verification', 'first-automation', 'managed-publisher']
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
