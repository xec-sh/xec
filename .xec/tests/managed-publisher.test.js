import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import assert from 'node:assert/strict';
import { artifactIntegrity } from '@xec-sh/ops/release';
import { rm, lstat, mkdir, access, symlink, mkdtemp, readFile, writeFile } from 'node:fs/promises';

import { managedUploads, privateRegistry, verifyManagedSource } from '../lib/managed-publisher.ts';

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

test('managed recovery binds the remote, tag, checkout and original journal before authentication', async t => {
  const root = realpathSync(await mkdtemp(join(tmpdir(), 'xec-release-owner-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'tagged');
  const dir = join(root, '.release-artifacts');
  await mkdir(dir);
  await mkdir(source);
  const origin = 'https://github.com/xec-sh/xec.git';
  const object = 'f'.repeat(40), commit = 'c'.repeat(40);
  let remote = origin, tag = object, head = commit;
  const run = async (cwd, exe, args) => {
    assert.equal(exe, 'git');
    if (args[0] === 'remote') return cwd === root ? origin : remote;
    if (args[1] === 'HEAD') return head;
    if (args[1] === 'refs/tags/v1.2.3^{commit}') return commit;
    assert.equal(args[1], 'refs/tags/v1.2.3');
    return cwd === root ? object : tag;
  };
  const verify = () => verifyManagedSource(root, source, '1.2.3', run);
  await assert.rejects(verify(), { code: 'ENOENT' });
  const foreign = join(source, '.release-artifacts');
  await mkdir(foreign);
  await assert.rejects(verify(), /original release directory/);
  await rm(foreign, { recursive: true });
  await symlink(dir, foreign, 'junction');
  await verify();
  remote = 'https://github.com/other/xec.git';
  await assert.rejects(verify(), /origin/);
  remote = origin;
  tag = commit;
  await assert.rejects(verify(), /tag/);
  tag = object;
  head = object;
  await assert.rejects(verify(), /tag/);
});
