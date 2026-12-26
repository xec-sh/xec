import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { releaseCommand, ReleaseCommandError } from '@xec-sh/ops/release';
import { rm, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';

const guides = new URL('../../website/docs/guides/automation/', import.meta.url);
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');

async function examples(page) {
  const markdown = (await readFile(new URL(page + '.md', guides), 'utf8')).replaceAll('\r\n', '\n');
  const blocks = [...markdown.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)];
  return language => {
    const selected = blocks.filter(block => block[1] === language);
    assert.equal(selected.length, 1, page + ': expected one ' + language + ' example');
    return selected[0][2];
  };
}

async function project(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-first-automation-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, 'test'));
  await mkdir(join(cwd, '.xec'));
  // Invoke the pinned CLI directly. The inner node --test must run independently
  // of this test runner's NODE_TEST_CONTEXT and the caller's credentials.
  const env = { HOME: cwd, USERPROFILE: cwd, CI: '1', NO_COLOR: '1' };
  for (const key of ['PATH', 'SystemRoot', 'PATHEXT', 'ComSpec', 'TMPDIR', 'TEMP', 'TMP']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const xec = (...args) => releaseCommand(cwd, process.execPath, [cli, ...args], {
    env, envMode: 'replace', timeoutMs: 20_000,
  });
  return { cwd, xec };
}

test('the first automation guide checks real catalog data through the installed Xec', { timeout: 60_000 }, async t => {
  const read = await examples('first-automation');
  const catalog = read('json');
  assert.equal(read('bash').trim(), 'pnpm exec xec run check --dry-run\npnpm exec xec run check');
  const { cwd, xec } = await project(t);
  const file = join(cwd, 'catalog.json');
  await writeFile(file, catalog);
  await writeFile(join(cwd, 'test/catalog.test.mjs'), read('javascript'));
  await writeFile(join(cwd, '.xec/config.yaml'), read('yaml'));
  assert.match(await xec('inspect', 'tasks'), /\bcheck\b/);
  const check = (...args) => xec('run', 'check', ...args);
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

test('the CI guide stops before the unit test on syntax failure and runs it after repair', async t => {
  const { cwd, xec } = await project(t);
  const read = await examples('ci-cd-pipelines');
  await writeFile(join(cwd, '.xec/config.yaml'), read('yaml'));
  await mkdir(join(cwd, 'src'));
  const file = join(cwd, 'src/index.mjs');
  const marker = join(cwd, 'unit-ran');
  await writeFile(file, 'export const item = ;');
  await writeFile(join(cwd, 'test/unit.test.mjs'), "import { writeFileSync } from 'node:fs'; writeFileSync('unit-ran', 'ok');");
  await xec('run', 'ci', '--dry-run');
  assert.equal(existsSync(marker), false);
  await assert.rejects(xec('run', 'ci'), error => error instanceof ReleaseCommandError && error.status === 1);
  assert.equal(existsSync(marker), false);
  await writeFile(file, 'export const item = 1;');
  await xec('run', 'ci');
  assert.equal(await readFile(marker, 'utf8'), 'ok');
});

test('the workflow guide registers the typed command and checks the rendered site with published Ops', async t => {
  const { cwd, xec } = await project(t);
  const read = await examples('workflow-design');
  await mkdir(join(cwd, '.xec/commands'));
  await writeFile(join(cwd, '.xec/commands/check-site.ts'), read('typescript'));
  assert.match(await xec('check-site', '--help'), /--output <directory>/);
  await assert.rejects(xec('check-site', '--ouptut', 'preview'), /unknown option|required option/);
  await mkdir(join(cwd, 'preview'));
  await writeFile(join(cwd, 'preview/guide.css'), '');
  const file = join(cwd, 'preview/index.html');
  const html = read('html');
  const check = () => xec('check-site', '--output', 'preview');
  await writeFile(file, html);
  assert.deepEqual(JSON.parse(await check()), { pages: 1, anchors: 1, links: 2 });
  await writeFile(file, html.replace('#prices', '#missing'));
  await assert.rejects(check(), /missing anchor #missing/);
});
