import { tmpdir } from 'node:os';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { releaseCommand, ReleaseCommandError } from '@xec-sh/ops/release';
import { rm, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';

const page = new URL('../../website/docs/guides/automation/first-automation.md', import.meta.url);
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');

test('the first automation guide checks real catalog data through the installed Xec', { timeout: 60_000 }, async t => {
  const markdown = (await readFile(page, 'utf8')).replaceAll('\r\n', '\n');
  const blocks = [...markdown.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)];
  assert.deepEqual(blocks.map(block => block[1]), ['json', 'javascript', 'yaml', 'bash']);
  const [catalog, suite, config, commands] = blocks.map(block => block[2]);
  assert.equal(commands.trim(), 'pnpm exec xec run check --dry-run\npnpm exec xec run check');
  const cwd = await mkdtemp(join(tmpdir(), 'xec-first-automation-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, 'test'));
  await mkdir(join(cwd, '.xec'));
  const file = join(cwd, 'catalog.json');
  await writeFile(file, catalog);
  await writeFile(join(cwd, 'test/catalog.test.mjs'), suite);
  await writeFile(join(cwd, '.xec/config.yaml'), config);

  // Invoke the pinned CLI directly. The inner node --test must run independently
  // of this test runner's NODE_TEST_CONTEXT and the caller's credentials.
  const env = { HOME: cwd, USERPROFILE: cwd, CI: '1', NO_COLOR: '1' };
  for (const key of ['PATH', 'SystemRoot', 'PATHEXT', 'ComSpec', 'TMPDIR', 'TEMP', 'TMP']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const check = (...args) => releaseCommand(cwd, process.execPath, [cli, 'run', 'check', ...args], {
    env, envMode: 'replace', timeoutMs: 15_000,
  });
  await check();
  const invalid = catalog.replace('1250', '12.50');
  assert.notEqual(invalid, catalog);
  await writeFile(file, invalid);
  await check('--dry-run');
  await assert.rejects(check(), error => error instanceof ReleaseCommandError && error.status === 1);
  assert.equal(await readFile(file, 'utf8'), invalid);
  await writeFile(file, catalog);
  await check();
});
