import type { PreparedRelease } from '../../src/release/artifacts.js';

import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { it, vi, expect, afterEach, beforeEach } from 'vitest';
import { rm, stat, mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';

import { artifactIntegrity } from '../../src/release/artifacts.js';
import { releaseCommand, ReleaseCommandError } from '../../src/release/command.js';
import { omnitronRegistry, omnitronRegistryCommand } from '../../src/release/managed-registry.js';

// No real processes, npm, network, sockets or operator state.
const fake = vi.hoisted(() => ({
  home: '', cli: '/fixture/npm/bin/npm-cli.js', token: 'fixture-only-session-never-published',
  require: vi.fn(), login: vi.fn(), who: vi.fn(),
}));
vi.mock('../../src/release/command.js', async original => ({
  ...await original<typeof import('../../src/release/command.js')>(), releaseCommand: vi.fn(),
}));
vi.mock('node:os', async original => ({
  ...await original<typeof import('node:os')>(), userInfo: () => ({ homedir: fake.home }),
}));
vi.mock('node:module', async original => ({
  ...await original<typeof import('node:module')>(),
  createRequire: () => Object.assign(fake.require, { resolve: () => '/fixture/npm/node_modules/npm-profile/index.js' }),
}));
vi.mock('node:fs/promises', async original => {
  const fs = await original<typeof import('node:fs/promises')>();
  return {
    ...fs,
    realpath: async (file: string) => file === join(dirname(process.execPath), process.platform === 'win32' ? 'node_modules/npm/bin/npm-cli.js' : 'npm') ? join(fake.cli) : file.startsWith('/fixture/') ? file : fs.realpath(file),
    lstat: async (file: string) => file === fake.home + '/.omnitron/daemon.sock'
      ? { isSocket: () => true, uid: process.getuid?.() } : fs.lstat(file),
  };
});

const scope = '@fixture';
const name = scope + '/core';
const command = vi.mocked(releaseCommand);
const commit = 'a'.repeat(40);
const version = '1.0.0';
const registry = ['--registry', omnitronRegistry, '--' + scope + ':registry=' + omnitronRegistry];
const view = ['view', name + '@' + version, '--json', '--prefer-online', ...registry];
const bytes = Buffer.from('test sealed archive');
const integrity = artifactIntegrity(bytes);
let batch: PreparedRelease;
let file: string;
let config: unknown;
const publish = (access = 'public') =>
  ['publish', file, '--json', '--ignore-scripts', '--access', access, '--tag', 'latest', ...registry];

beforeEach(async () => {
  vi.resetAllMocks();
  for (const key of ['CI', 'GITHUB_ACTIONS', 'OMNITRON_HOME', 'OMNITRON_SOCKET', 'NODE_TLS_REJECT_UNAUTHORIZED'])
    vi.stubEnv(key, undefined);
  fake.home = await realpath(await mkdtemp(join(tmpdir(), 'ops-registry-test-')));
  const dir = join(fake.home, '.release-artifacts', version, commit);
  await mkdir(dir, { recursive: true });
  file = join(dir, 'core.tgz');
  await writeFile(file, bytes);
  batch = { schema: 1, commit, version, artifacts: [{ name, file, version, integrity }] };
  config = { access: 'restricted', registry: omnitronRegistry };
  vi.stubGlobal('fetch', fake.who);
  fake.who.mockImplementation(() => Response.json({ username: 'publisher' }));
  fake.login.mockResolvedValue({ token: fake.token });
  fake.require.mockReturnValue({ loginCouch: fake.login });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(fake.home, { force: true, recursive: true });
});

it('binds one scope, version, directory and unique inventory before any call', () => {
  const pkg = batch.artifacts[0]!;
  const bind = (artifacts: PreparedRelease['artifacts']) =>
    omnitronRegistryCommand(fake.home, { ...batch, artifacts }, { scope });
  for (const bad of [[], [pkg, pkg], [{ ...pkg, file: '/other.tgz' }], [{ ...pkg, version: '2.0.0' }],
    [{ ...pkg, name: '@foreign/name' }], [{ ...pkg, integrity: 'bad' }]]) expect(() => bind(bad)).toThrow();
  expect(() => omnitronRegistryCommand(fake.home, batch, { scope: '@fixture/../other' })).toThrow();
  expect(command).not.toHaveBeenCalled();
});

it('rejects unknown targets, interactive mode, environment and hooks before contacting the controller', async () => {
  const run = omnitronRegistryCommand(fake.home, batch, { scope });
  for (const argv of [['whoami'], ['publish', file], [...publish(), '--ignore-scripts=false'],
    publish('private'), [...view, '--registry=https://example.org/'], view.with(1, '@other/core@1.0.0'),
    publish().with(-2, 'https://example.org/'), publish().with(-1, '--@other:registry=' + omnitronRegistry)])
    await expect(run(fake.home, 'npm', argv)).rejects.toThrow();
  for (const opts of [{ interactive: true }, { onEvent: vi.fn() }, { env: { NODE_OPTIONS: 'unsafe' } }])
    await expect(run(fake.home, 'npm', publish(), opts)).rejects.toThrow();
  vi.stubEnv('CI', 'true');
  await expect(run(fake.home, 'npm', publish())).rejects.toThrow();
  expect(command).not.toHaveBeenCalled();
  expect(fake.login).not.toHaveBeenCalled();
});

it('reads exact public versions and channels anonymously and never publishes in read-only mode', async () => {
  const run = omnitronRegistryCommand(fake.home, batch, { scope, readOnly: true });
  const destination = await mkdtemp(join(tmpdir(), 'xec-registry-check-'));
  const pack = ['pack', name + '@' + version, '--json', '--ignore-scripts', '--prefer-online',
    '--pack-destination', destination, '--cache', join(destination, 'cache'), ...registry];
  command.mockImplementation(async (dir, bin, argv, opts) => {
    expect(bin).toBe(process.execPath);
    expect(argv[0]).toBe(join(fake.cli));
    expect(opts?.envMode).toBe('replace');
    expect(opts?.env?.['HOME']).toBe(dir);
    expect(opts?.env?.['NODE_AUTH_TOKEN']).toBeUndefined();
    await expect(stat(opts!.env!['npm_config_userconfig']!)).rejects.toMatchObject({ code: 'ENOENT' });
    return 'anon';
  });
  try {
    vi.stubEnv('NODE_AUTH_TOKEN', 'private');
    for (const argv of [view, ['view', name + '@latest', 'dist-tags', '--json', '--prefer-online', ...registry], pack])
      await expect(run(fake.home, 'npm', argv)).resolves.toBe('anon');
    await expect(run(fake.home, 'npm', pack.with(8, '/tmp'))).rejects.toThrow();
    await expect(run(fake.home, 'npm', publish())).rejects.toThrow();
    expect(command).toHaveBeenCalledTimes(3);
    expect(fake.login).not.toHaveBeenCalled();
  } finally { await rm(destination, { recursive: true, force: true }); }
});

async function fakeOperator(): Promise<void> {
  const runtime = join(fake.home, '.omnitron/runtime');
  const hash = 'b'.repeat(64);
  const release = join(runtime, 'releases', hash);
  const dist = join(release, 'packages/0/dist');
  const launcher = join(runtime, 'bin/omnitron');
  for (const dir of [join(runtime, 'bin'), join(dist, 'shared'), join(dist, 'daemon')])
    await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(launcher, '');
  await writeFile(join(dist, 'shared/runtime-artifact.js'), 'export const verifyRuntimeArtifact = (_, sha256) => ({ sha256 })');
  await writeFile(join(dist, 'daemon/runtime-installation.js'), 'export const selectedControlClient = () => (' +
    JSON.stringify({ runtimeHash: hash, execPath: join(release, 'node'), cliEntry: join(dist, 'cli/omnitron.js') }) + ')');
  await writeFile(join(dist, 'daemon/daemon-client.js'), `
    export const createDaemonClient = () => ({
      disconnect() {}, service: () => ({ get: () => ({ value: 'fixture-account' }) })
    })`);
  command.mockImplementation(async (_dir, bin, args) => {
    if (bin === launcher) return JSON.stringify({ ok: true, data: { directory: runtime, activation: null, selection: { current: hash } } });
    if (bin === 'git') return args[0] === 'status' ? '' : commit;
    if (bin === '/usr/bin/tar') return args[0] === '-tzf' ? 'package/package.json'
      : JSON.stringify({ name, version, publishConfig: config });
    throw new Error('Unexpected execution');
  });
}

it.skipIf(process.platform === 'win32')('allows a retry when login failed before dispatch without disclosing credentials', async () => {
  await fakeOperator();
  fake.login.mockRejectedValueOnce(new Error(fake.token));
  const run = omnitronRegistryCommand(fake.home, batch, { scope });
  await expect(run(fake.home, 'npm', publish())).rejects.toMatchObject({
    status: 1, stdout: '{"error":{"code":"ENEEDAUTH"}}', stderr: '',
  });
  expect(fake.who).not.toHaveBeenCalled();
  expect(command.mock.calls.some(([, , argv]) => argv.includes('publish'))).toBe(false);
});

it.skipIf(process.platform === 'win32')('rejects changed archives and publishConfig before login', async () => {
  await fakeOperator();
  const run = omnitronRegistryCommand(fake.home, batch, { scope });
  for (config of [{ registry: 'https://example.org' }, { access: 'public', userconfig: 'private' }, { tag: 'other' }])
    await expect(run(fake.home, 'npm', publish())).rejects.toThrow('publishConfig');
  batch.artifacts[0]!.integrity = artifactIntegrity(Buffer.from('tampered'));
  await writeFile(file, 'tampered');
  await expect(run(fake.home, 'npm', publish())).rejects.toThrow('archive changed');
  expect(fake.login).not.toHaveBeenCalled();
});

it.skipIf(process.platform === 'win32').each(['public', 'restricted'])('isolates %s uploads and redacts failures', async access => {
  await fakeOperator();
  const run = omnitronRegistryCommand(fake.home, batch, { scope });
  const initial = command.getMockImplementation()!;
  let home = '';
  command.mockImplementation(async (dir, bin, args, opts) => {
    if (bin !== process.execPath) return initial(dir, bin, args, opts);
    home = dir;
    expect(args).toEqual([fake.cli, ...publish('restricted').with(1, join(dir, 'sealed.tgz'))]);
    expect(opts?.envMode).toBe('replace');
    expect(opts?.redact).toEqual([fake.token]);
    expect(basename(dir)).toMatch(/^xec-registry-/);
    expect(await readFile(join(dir, 'sealed.tgz'))).toEqual(bytes);
    const ini = opts!.env!['npm_config_userconfig']!;
    expect((await stat(ini)).mode & 0o777).toBe(0o600);
    expect(await readFile(ini, 'utf8')).toContain(fake.token);
    throw new ReleaseCommandError('npm', 1, JSON.stringify({ error: { code: 'E409' }, token: fake.token }), fake.token);
  });
  await expect(run(fake.home, 'npm', publish(access))).rejects.toMatchObject({
    status: 1, stdout: '{"error":{"code":"E409"}}', stderr: '',
  });
  expect(fake.login).toHaveBeenCalledOnce();
  expect(fake.who).toHaveBeenCalledOnce();
  expect(home).toBeTruthy();
  await expect(stat(home)).rejects.toMatchObject({ code: 'ENOENT' });
});
