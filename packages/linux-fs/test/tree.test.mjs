import test from 'node:test';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, basename, isAbsolute } from 'node:path';
import { describeLinuxTree, linuxTreeVerifierPath } from '@xec-sh/linux-fs';

const controller = { skip: !['linux', 'darwin'].includes(process.platform) };
const nativeRoot = process.env.XEC_LINUX_TREE_TEST_ROOT;
// UTF-8 orders Ａ before 🚀, unlike UTF-16. DFS visits bin/* before bin-.
const vector = {
  schema: 1,
  sha256: 'd777091444da54dc78643963267b8c45f213c2659ebe90993af5699d14634b76',
  entries: 6,
  bytes: 7,
};

async function fixture(t, parent) {
  const base = await fs.mkdtemp(join(parent ?? (await fs.realpath(tmpdir())), 'xec-tree-'));
  t.after(() => fs.rm(base, { recursive: true }));
  const root = join(base, 'tree');
  await fs.mkdir(join(root, 'bin'), { recursive: true });
  await fs.writeFile(join(root, 'bin-'), '');
  await fs.writeFile(join(root, 'bin/🚀'), Buffer.from('ff00010d', 'hex'));
  await fs.writeFile(join(root, 'RUNTIME.json'), '{}\n');
  await fs.symlink('../RUNTIME.json', join(root, 'bin/Ａ'));
  if (process.platform === 'darwin') await fs.lchmod(join(root, 'bin/Ａ'), 0o700);
  await fs.chmod(root, 0o700);
  await fs.chmod(join(root, 'bin'), 0o755);
  await fs.chmod(join(root, 'bin/🚀'), 0o755);
  await fs.chmod(join(root, 'bin-'), 0o600);
  await fs.chmod(join(root, 'RUNTIME.json'), 0o644);
  return root;
}

test('describes the projected root:root tree and honors cancellation', controller, async (t) => {
  const root = await fixture(t);
  assert.deepEqual(await describeLinuxTree(root), vector);
  await assert.rejects(describeLinuxTree(root, AbortSignal.abort()), { name: 'AbortError' });
  const alias = join(root, '../alias');
  await fs.symlink('tree', alias);
  await assert.rejects(describeLinuxTree(alias));
  await assert.rejects(describeLinuxTree('tree'));
});

const unsafe = {
  'external hard link': (root) => fs.link(join(root, 'bin-'), join(root, '../alias')),
  'group-writable directory': (root) => fs.chmod(join(root, 'bin'), 0o775),
  'world-writable file': (root) => fs.chmod(join(root, 'bin-'), 0o602),
  'absolute link': (root) => fs.symlink(join(root, 'bin-'), join(root, 'link')),
  'broken link': (root) => fs.symlink('missing', join(root, 'link')),
  'link cycle': (root) => fs.symlink('link', join(root, 'link')),
  'escape through a parent': (root) => fs.symlink('../tree/bin-', join(root, 'link')),
  'link leaving and re-entering through a directory alias': async (root) => {
    await fs.symlink('..', join(root, 'bin/up'));
    await fs.symlink('bin/up/../tree/bin-', join(root, 'link'));
  },
  socket: async (root, t) => {
    const server = createServer().listen(join(root, 'socket'));
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
  },
};

for (const [name, modify] of Object.entries(unsafe)) {
  test('controller refuses ' + name, controller, async (t) => {
    const root = await fixture(t);
    await modify(root, t);
    await assert.rejects(describeLinuxTree(root));
  });
}

test('resolves both packaged verifiers by destination architecture', async () => {
  for (const arch of ['x64', 'arm64']) {
    const file = linuxTreeVerifierPath(arch);
    assert.ok(isAbsolute(file));
    assert.equal(basename(file), 'verify-tree-' + arch);
    assert.ok((await fs.lstat(file)).isFile());
  }
  assert.throws(() => linuxTreeVerifierPath('unknown'), TypeError);
});

test('Linux rechecks a lost reply and rejects drift', { skip: nativeRoot === undefined }, async (t) => {
  assert.equal(process.platform, 'linux');
  assert.equal(process.geteuid(), 0);
  assert.match(nativeRoot, /^\/var\/lib\/[A-Za-z0-9_-]+[A-Za-z0-9._-]*$/);
  assert.equal(await fs.realpath(nativeRoot), nativeRoot);
  const { uid, gid, mode } = await fs.lstat(nativeRoot);
  assert.deepEqual([uid, gid, mode & 0o7777], [0, 0, 0o700]);

  const manifest = await describeLinuxTree(await fixture(t));
  const verifier = linuxTreeVerifierPath(process.arch);
  const verify = (root, stdio = 'pipe') =>
    spawnSync(verifier, [root, manifest.sha256], { env: {}, encoding: 'utf8', stdio, timeout: 5000 });
  const copy = await fixture(t, nativeRoot);
  assert.equal(verify(copy, 'ignore').status, 0);
  const result = verify(copy);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, JSON.stringify(manifest) + '\n');
  assert.deepEqual(await describeLinuxTree(copy), manifest);

  const changes = {
    ...unsafe,
    'same-size edit': (root) => fs.writeFile(join(root, 'RUNTIME.json'), '[]\n'),
    'missing file': (root) => fs.unlink(join(root, 'bin-')),
    'extra directory': (root) => fs.mkdir(join(root, 'extra')),
    'lost execute bit': (root) => fs.chmod(join(root, 'bin/🚀'), 0o644),
    'different spelling of the same target': async (root) => {
      await fs.unlink(join(root, 'bin/Ａ'));
      await fs.symlink('.././RUNTIME.json', join(root, 'bin/Ａ'));
    },
    'foreign owner': (root) => fs.chown(join(root, 'bin-'), 65534, 0),
    'foreign group': (root) => fs.chown(join(root, 'bin-'), 0, 65534),
    'symlink root': async (root) => {
      await fs.rename(root, join(root, '../original'));
      await fs.symlink('original', root);
    },
    'writable ancestor': (root) => fs.chmod(join(root, '..'), 0o770),
  };
  for (const [name, modify] of Object.entries(changes)) {
    const root = await fixture(t, nativeRoot);
    await modify(root, t);
    const refusal = verify(root);
    assert.ifError(refusal.error);
    assert.ok(refusal.status > 0, name);
  }
});
