import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { artifactIntegrity } from '@xec-sh/ops/release';
import { rm, lstat, access, mkdtemp, readFile, writeFile } from 'node:fs/promises';

import { managedUploads, privateRegistry } from '../lib/managed-publisher.ts';

test('only a sealed, local and restricted upload gets a short-lived publisher config', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'xec-scope-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'sample.tgz');
  const bytes = Buffer.from('fixture');
  const version = '1.2.3';
  const archive = { name: '@xec-sh/sample', file, integrity: artifactIntegrity(bytes), version };
  const batch = { schema: 1, version, commit: 'a'.repeat(40), artifacts: [archive] };
  await writeFile(file, bytes);
  const args = [
    'publish', file, '--json', '--ignore-scripts', '--access', 'restricted', '--tag',
    'latest', '--registry', privateRegistry, '--@xec-sh:registry=' + privateRegistry,
  ];
  let acquired = 0;
  let uploads = 0;
  let config;
  const observer = async (cwd, executable, command, options) => {
    if (command[0] !== 'publish') {
      assert.equal(options?.env?.NPM_CONFIG_USERCONFIG, undefined);
      return 'reader';
    }
    uploads++;
    assert.equal(cwd, dir);
    assert.equal(executable, 'npm');
    assert.deepEqual(command, args);
    config = options.env.NPM_CONFIG_USERCONFIG;
    assert.equal(config, options.env.npm_config_userconfig);
    assert.deepEqual(options.redact, ['test-session']);
    if (process.platform !== 'win32') assert.equal((await lstat(config)).mode & 0o777, 0o600);
    assert.equal(await readFile(config, 'utf8'), 'registry=' + privateRegistry + '\n//registry.omnitron.dev/:_authToken=test-session\n');
    throw new Error('interrupted upload');
  };
  const login = async () => { acquired++; return 'test-session'; };
  assert.throws(() => managedUploads(dir, { ...batch, artifacts: [{ ...archive, name: '@other/x' }] }, observer, login), /scope/);
  const run = managedUploads(dir, batch, observer, login);
  assert.equal(await run(dir, 'npm', ['view']), 'reader');
  for (const change of [
    args.slice(0, -1), args.concat('--registry=https://example.org'), args.with(1, file + '.new'),
    args.with(5, 'public'), args.with(9, 'https://example.org'), args.with(3, '--foreground-scripts'),
  ]) await assert.rejects(run(dir, 'npm', change), /Unbound/);
  await assert.rejects(run(dir, 'npm', args, { interactive: true }), /Unbound/);
  await assert.rejects(run(tmpdir(), 'npm', args), /Unbound/);
  await writeFile(file, 'modified');
  await assert.rejects(run(dir, 'npm', args), /changed/);
  assert.equal(acquired, 0);
  await writeFile(file, bytes);
  await assert.rejects(run(dir, 'npm', args), /interrupted upload/);
  assert.equal(uploads, 1);
  assert.equal(acquired, 1);
  await assert.rejects(access(config), { code: 'ENOENT' });
  assert.equal(await run(dir, 'npm', ['pack']), 'reader');
});
