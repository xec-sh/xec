import type { ReleaseCommand } from '../../src/release/index.js';

import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { join, dirname } from 'node:path';
import { it, expect, describe, afterEach, onTestFinished } from 'vitest';
import { rm, mkdir, chmod, mkdtemp, readdir, readFile, copyFile, writeFile } from 'node:fs/promises';

import { windowsPackageManager } from '../../src/release/package-manager.js';
import {
  planRelease, releaseNotes, releaseCommand, distributionTag, pushReleaseRefs, registryAddress, ensureReleaseTag, assertReleaseHead, artifactIntegrity, acquireReleaseLock, loadPreparedRelease,
  createGithubRelease, ReleaseCommandError, commitReleaseVersion, packReleaseArtifacts, validatePackedPackage,
  verifyReleaseArtifact, verifyRemoteReleaseTag, publishPreparedRelease, verifyPublishedRelease, discoverReleasePackages, prepareReleaseArtifacts, registryArtifactMatches, preflightPreparedRelease,
} from '../../src/release/index.js';

const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });
async function temporary() { const directory = await mkdtemp(join(tmpdir(), 'xec-release-test-')); directories.push(directory); return directory; }
describe('Windows package-manager argv execution', () => {
  it('validates entries in CRLF-delimited native tar output', async () => {
    const pkg = { name: '@fixture/archive', version: '1.0.0' };
    const directory = await temporary();
    const archive: ReleaseCommand = async (cwd, _executable, args) => {
      expect(cwd).toBe(directory);
      expect(args[1]).toBe('./fixture.tgz');
      return args[0] === '-xOf'
        ? JSON.stringify({ ...pkg, main: './index.js', types: './index.d.ts' })
        : 'package/index.js\r\npackage/index.d.ts\r\npackage/package.json';
    };
    await expect(validatePackedPackage('.', join(directory, 'fixture.tgz'), pkg, archive)).resolves.toEqual({
      ...pkg, main: './index.js', types: './index.d.ts',
    });
  });

  it('uses the invoking manager and finds a sibling native pnpm and the Node npm CLI', async () => {
    const prefix = await temporary();
    const modules = join(prefix, 'node_modules');
    const bin = join(modules, '.bin');
    const pnpm = join(modules, 'pnpm', 'pnpm.exe');
    const npm = join(modules, 'npm', 'bin', 'npm-cli.js');
    for (const file of [pnpm, npm]) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, '');
    }
    expect(windowsPackageManager('pnpm', { Path: bin, npm_execpath: npm })).toEqual({ executable: pnpm });
    expect(windowsPackageManager('npm', { Path: prefix, npm_execpath: pnpm })).toEqual({ executable: process.execPath, script: npm });
    expect(windowsPackageManager('pnpm', { npm_execpath: pnpm })).toEqual({ executable: pnpm });
    expect(windowsPackageManager('npm', { npm_execpath: npm })).toEqual({ executable: process.execPath, script: npm });
  });
});

const { packageManager } = JSON.parse(await readFile(new URL('../../../../package.json', import.meta.url), 'utf8')) as { packageManager: string };
async function repository() {
  const root = await temporary();
  await releaseCommand(root, 'git', ['init', '--initial-branch', 'main']);
  await releaseCommand(root, 'git', ['config', 'user.name', 'Release Fixture']);
  await releaseCommand(root, 'git', ['config', 'user.email', 'fixture@example.invalid']);
  await writeFile(join(root, '.gitignore'), '.release-artifacts/\nnode_modules/\ndist/\n');
  await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'fixture', private: true, packageManager }));
  await writeFile(join(root, 'pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n");
  for (const [name, dependencies] of [['a', {}], ['b', { '@fixture/a': 'workspace:*' }]] as const) {
    await mkdir(join(root, 'packages', name), { recursive: true });
    await writeFile(join(root, 'packages', name, 'package.json'), JSON.stringify({ name: `@fixture/${name}`, version: '1.0.0-rc.1', type: 'module', main: 'dist/index.js', files: ['dist'], dependencies }));
  }
  await writeFile(join(root, 'build.mjs'), "import { mkdir, writeFile } from 'node:fs/promises'; for(const name of ['a','b']) { await mkdir('packages/'+name+'/dist',{recursive:true}); await writeFile('packages/'+name+'/dist/index.js','export const fixture = 1;'); }");
  await releaseCommand(root, 'git', ['add', '--', '.gitignore', 'package.json', 'pnpm-workspace.yaml', 'packages', 'build.mjs']);
  await releaseCommand(root, 'git', ['commit', '-m', 'fixture source']);
  return root;
}

/** Fixture builds have no external deps; all git, archive, packing and npm IO is real. */
function fixtureRunner() {
  let builds = 0;
  const run: ReleaseCommand = async (cwd, command, args, options) => {
    if (command === 'pnpm' && args[0] === 'install') return '';
    if (command === process.execPath && args[0] === 'build.mjs') builds++;
    return releaseCommand(cwd, command, args, options);
  };
  return { run, builds: () => builds };
}

async function prepared() {
  const root = await repository();
  const runner = fixtureRunner();
  const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', { run: runner.run, build: { executable: process.execPath, args: ['build.mjs'] } });
  await ensureReleaseTag(root, release.version, runner.run);
  return { root, release, ...runner };
}

it('verifies all sealed registry bytes and channel with no uploads or journal writes', async () => {
  const { root, release, run: real } = await prepared();
  const journal = join(dirname(release.artifacts[0]!.file), 'publication.jsonl');
  const downloaded: string[] = [], writes: string[] = [];
  let missing = false, corrupt = false, channel = '1.0.0-rc.2';
  const run: ReleaseCommand = async (cwd, executable, args, options) => {
    if (executable !== 'npm') return real(cwd, executable, args, options);
    if (args[0] !== 'view' && args[0] !== 'pack') { writes.push(args[0]!); throw new Error('Unexpected npm command'); }
    const pkg = release.artifacts.find(item => args[1]?.startsWith(item.name + '@'))!;
    if (args.includes('dist-tags')) return JSON.stringify({ rc: channel });
    if (missing && pkg === release.artifacts[1]) throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
    if (args[0] === 'view') return JSON.stringify({ name: pkg.name, version: pkg.version, dist: { integrity: pkg.integrity } });
    const directory = args[args.indexOf('--pack-destination') + 1]!;
    expect(args[args.indexOf('--cache') + 1]).toBe(join(directory, 'cache'));
    expect(args).toContain('--ignore-scripts');
    downloaded.push(pkg.name);
    const destination = join(directory, 'verify.tgz');
    if (corrupt) await writeFile(destination, 'wrong archive');
    else await copyFile(pkg.file, destination);
    return JSON.stringify([{ filename: 'verify.tgz' }]);
  };
  await verifyPublishedRelease(root, release, { run });
  expect(downloaded).toEqual(release.artifacts.map(item => item.name));
  await expect(verifyPublishedRelease(root, { ...release, artifacts: release.artifacts.slice(1) }, { run })).rejects.toThrow('inputs differ');
  missing = true;
  await expect(verifyPublishedRelease(root, release, { run })).rejects.toThrow('incomplete');
  missing = false;
  channel = '1.0.0-rc.0';
  await expect(verifyPublishedRelease(root, release, { run })).rejects.toThrow('rc channel');
  corrupt = true;
  await expect(verifyPublishedRelease(root, release, { run })).rejects.toThrow('Downloaded registry archive differs');
  expect(writes).toEqual([]);
  await expect(readFile(journal)).rejects.toMatchObject({ code: 'ENOENT' });
}, 30_000);

describe('release preparation execution context', () => {
  it.each([undefined, 1_234_567])('forwards the selected build timeout (%s) while preserving the default', async timeoutMs => {
    const root = await repository(), runner = fixtureRunner();
    const observed: number[] = [];
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      if (executable === process.execPath && args[0] === 'build.mjs') observed.push(options!.timeoutMs!);
      return runner.run(cwd, executable, args, options);
    };
    const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run, build: { executable: process.execPath, args: ['build.mjs'], ...(timeoutMs === undefined ? {} : { timeoutMs }) },
    });
    expect(release.artifacts).toHaveLength(2);
    expect(observed).toEqual([timeoutMs ?? 600_000]);
  });

  it('inherits progress and output limits in callbacks and combines command cancellation with preparation cancellation', async () => {
    const root = await repository(), runner = fixtureRunner();
    const preparation = new AbortController();
    const onEvent = () => {};
    const inheritedSignals: AbortSignal[] = [];
    const nestedSignals = new Map<string, AbortSignal>();
    const callbacks: string[] = [];
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      const logCommand = executable === 'fixture-context' ||
        (executable === process.execPath && args[0] === 'build.mjs') ||
        (executable === 'pnpm' && (args[0] === 'install' || args.includes('pack')));
      expect(options?.onEvent).toBe(logCommand ? onEvent : undefined);
      expect(options?.outputLimit).toBe(logCommand ? 16_384 : undefined);
      expect(options?.signal).toBeDefined();
      inheritedSignals.push(options!.signal!);
      if (executable === 'fixture-context') {
        nestedSignals.set(args[0]!, options!.signal!);
        return 'nested result';
      }
      return runner.run(cwd, executable, args, options);
    };
    const inspect = async (name: string, workspace: string, callbackRun: ReleaseCommand, signal?: AbortSignal) => {
      callbacks.push(name);
      expect(signal).toBe(preparation.signal);
      const local = new AbortController();
      expect(await callbackRun(workspace, 'fixture-context', [name + '-local'], { signal: local.signal })).toBe('nested result');
      const combined = nestedSignals.get(name + '-local')!;
      expect(combined.aborted).toBe(false);
      const reason = new Error('local callback operation finished');
      local.abort(reason);
      expect(combined.aborted).toBe(true);
      expect(combined.reason).toBe(reason);
      expect(preparation.signal.aborted).toBe(false);
      // Keep a second per-command signal live to prove parent cancellation also reaches the combined signal.
      await callbackRun(workspace, 'fixture-context', [name + '-parent'], { signal: new AbortController().signal });
    };
    const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run, signal: preparation.signal, onEvent, outputLimit: 16_384,
      build: { executable: process.execPath, args: ['build.mjs'] },
      preparePackage: async ({ workspace, pkg, run: callbackRun, signal }) => {
        await inspect('package-' + pkg.name, workspace, callbackRun, signal);
        return undefined;
      },
      verifyArtifact: async ({ workspace, artifact, run: callbackRun, signal }) => {
        await inspect('verify-' + artifact.name, workspace, callbackRun, signal);
      },
    });
    expect(release.artifacts).toHaveLength(2);
    expect(callbacks).toEqual(['package-@fixture/a', 'verify-@fixture/a', 'package-@fixture/b', 'verify-@fixture/b']);
    const reason = new Error('preparation observer finished');
    preparation.abort(reason);
    expect(inheritedSignals.every(signal => signal.aborted)).toBe(true);
    for (const name of callbacks) expect(nestedSignals.get(name + '-parent')!.reason).toBe(reason);
  });

  it('keeps structured control output complete when preparation retains only one byte of build logs', async () => {
    const root = await repository(), runner = fixtureRunner();
    const onEvent = () => {};
    const controls: Array<{ executable: string; args: readonly string[] }> = [];
    const logs: string[] = [];
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      const logCommand = (executable === process.execPath && args[0] === 'build.mjs') ||
        (executable === 'pnpm' && (args[0] === 'install' || args.includes('pack')));
      if (logCommand) {
        expect(options?.onEvent).toBe(onEvent);
        expect(options?.outputLimit).toBe(1);
        logs.push(args.includes('pack') ? 'pack' : args[0]!);
      } else {
        expect(options?.onEvent).toBeUndefined();
        expect(options?.outputLimit).toBeUndefined();
        controls.push({ executable, args });
      }
      return runner.run(cwd, executable, args, options);
    };
    const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run, onEvent, outputLimit: 1, build: { executable: process.execPath, args: ['build.mjs'] },
    });
    expect(release.artifacts).toHaveLength(2);
    expect(logs).toEqual(['install', 'build.mjs', 'pack', 'pack']);
    expect(controls.some(call => call.executable === 'git' && call.args.includes('rev-parse'))).toBe(true);
    expect(controls.some(call => call.executable === 'pnpm' && call.args.includes('list'))).toBe(true);
    expect(controls.some(call => call.executable === 'tar' && call.args.includes('-xOf'))).toBe(true);
    expect(controls.some(call => call.executable === 'tar' && call.args.includes('-tzf'))).toBe(true);
  });

  it('does not execute commands or create release state when cancellation is already requested', async () => {
    const root = await temporary();
    const controller = new AbortController();
    controller.abort(new Error('preparation cancelled before start'));
    let calls = 0;
    const run: ReleaseCommand = async () => { calls++; throw new Error('unexpected command'); };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run, signal: controller.signal, build: { executable: 'never', args: [] },
    })).rejects.toThrow('preparation cancelled before start');
    expect(calls).toBe(0);
    await expect(readdir(join(root, '.release-artifacts'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it.each(['preparePackage', 'prepareArchive', 'verifyArtifact'] as const)('does not seal archives when %s cancels preparation', async callback => {
    const root = await repository(), runner = fixtureRunner();
    const controller = new AbortController();
    let calls = 0;
    const options: Parameters<typeof prepareReleaseArtifacts>[2] = {
      run: runner.run, signal: controller.signal, build: { executable: process.execPath, args: ['build.mjs'] },
    };
    options[callback] = async ({ signal }: { signal?: AbortSignal }) => {
      calls++;
      expect(signal).toBe(controller.signal);
      controller.abort(new Error('cancelled during package acceptance'));
      return undefined;
    };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('cancelled during package acceptance');
    expect(calls).toBe(1);
    expect(await readdir(join(root, '.release-artifacts', '1.0.0-rc.1'))).toEqual([]);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
  });

  it.each([false, true])('removes the isolated workspace after acceptance failure even if cleanup progress throws (%s)', async observerThrows => {
    const root = await repository(), runner = fixtureRunner();
    const acceptanceFailure = new Error('package acceptance rejected');
    const observerFailure = new Error('cleanup progress observer failed');
    const start = 'Cleaning isolated release workspace';
    const done = 'Isolated release workspace cleaned';
    const notices: string[] = [];
    let workspace: string | undefined;
    const operation = prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run: runner.run, build: { executable: process.execPath, args: ['build.mjs'] },
      preparePackage: async context => { workspace = context.workspace; throw acceptanceFailure; },
      progress: message => {
        if (message === start || message === done) notices.push(message);
        if (observerThrows && message === start) throw observerFailure;
      },
    });
    if (observerThrows) {
      await expect(operation).rejects.toBeInstanceOf(AggregateError);
      await expect(operation).rejects.toMatchObject({ cause: acceptanceFailure, errors: [acceptanceFailure, observerFailure] });
    } else {
      await expect(operation).rejects.toBe(acceptanceFailure);
    }
    expect(workspace).toBeTypeOf('string');
    await expect(readdir(workspace!)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(notices).toEqual(observerThrows ? [start] : [start, done]);
  });

  it.each([
    ['timeout', 0], ['timeout', -1], ['timeout', NaN], ['timeout', Infinity],
    ['outputLimit', 0], ['outputLimit', -1], ['outputLimit', NaN], ['outputLimit', Infinity], ['outputLimit', 1.5],
  ] as const)('rejects invalid %s=%s before commands or artifact-directory creation', async (field, value) => {
    const root = await temporary();
    let calls = 0;
    const run: ReleaseCommand = async () => { calls++; throw new Error('unexpected command'); };
    const options: Parameters<typeof prepareReleaseArtifacts>[2] = {
      run, build: { executable: 'never', args: [], ...(field === 'timeout' ? { timeoutMs: value } : {}) },
      ...(field === 'outputLimit' ? { outputLimit: value } : {}),
    };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow(/timeout|limit/i);
    expect(calls).toBe(0);
    await expect(readdir(join(root, '.release-artifacts'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('shared archive producer', () => {
  it('packs once and binds only the transformed, validated bytes to acceptance', async () => {
    const root = await repository(), temporaryRoot = await temporary();
    await releaseCommand(root, process.execPath, ['build.mjs']);
    const packages = await discoverReleasePackages(root);
    let packs = 0;
    const run: ReleaseCommand = (cwd, executable, args, options) => {
      if (args.includes('pack')) packs++;
      return releaseCommand(cwd, executable, args, options);
    };
    const artifacts = await packReleaseArtifacts(root, temporaryRoot, packages, {
      run,
      prepareArchive: async ({ file, pkg, temporary: scratch, run: execute }) => {
        const unpacked = await mkdtemp(join(scratch, 'normalize-'));
        await execute(unpacked, 'tar', ['-xzf', file]);
        const metadataFile = join(unpacked, 'package/package.json');
        const metadata = JSON.parse(await readFile(metadataFile, 'utf8'));
        await writeFile(metadataFile, JSON.stringify({ ...metadata, gitHead: 'a'.repeat(40) }));
        await execute(unpacked, 'tar', ['-czf', file, 'package']);
        expect(metadata.name).toBe(pkg.name);
      },
      verifyArtifact: async ({ artifact, run: execute }) => {
        const metadata = JSON.parse(await execute(root, 'tar', ['-xOf', artifact.file, 'package/package.json']));
        expect(metadata.gitHead).toBe('a'.repeat(40));
        expect(artifact.integrity).toBe(artifactIntegrity(await readFile(artifact.file)));
      },
    });
    expect(packs).toBe(packages.length);
    expect(artifacts.map(item => item.name)).toEqual(packages.map(item => item.name));
    for (const artifact of artifacts) await verifyReleaseArtifact(artifact);
  });

  it('validates the final hook output and never accepts a corrupt archive', async () => {
    const root = await repository(), scratch = await temporary();
    await releaseCommand(root, process.execPath, ['build.mjs']);
    const packages = await discoverReleasePackages(root);
    let accepted = 0;
    await expect(packReleaseArtifacts(root, scratch, packages, {
      prepareArchive: async ({ file }) => { await writeFile(file, 'not a tar archive'); },
      verifyArtifact: async () => { accepted++; },
    })).rejects.toThrow();
    expect(accepted).toBe(0);
  });

  it('rejects duplicate package identities before packing', async () => {
    const root = await repository(), scratch = await temporary();
    const packages = await discoverReleasePackages(root);
    let commands = 0;
    await expect(packReleaseArtifacts(root, scratch, [packages[0]!, packages[0]!], {
      run: async () => { commands++; return ''; },
    })).rejects.toThrow('Duplicate package');
    expect(commands).toBe(0);
  });
});

describe('retained release producer acceptance', () => {
  const policy = '1'.repeat(64);
  const inputs = { toolchain: '2'.repeat(64) };
  const build = { executable: process.execPath, args: ['build.mjs'] };
  const producerPath = async (root: string) => join(root, '.release-artifacts', '1.0.0-rc.1', await releaseCommand(root, 'git', ['rev-parse', 'HEAD']));

  it('retains the complete producer across rejection, then retries source-only acceptance without install/build/pack', async () => {
    const root = await repository(), runner = fixtureRunner();
    const work: string[] = [], sources: string[] = [];
    let attempts = 0;
    const run: ReleaseCommand = (cwd, executable, args, options) => {
      if (executable === 'pnpm' && (args[0] === 'install' || args.includes('pack'))) work.push(args.includes('pack') ? 'pack' : 'install');
      return runner.run(cwd, executable, args, options);
    };
    const options: Parameters<typeof prepareReleaseArtifacts>[2] = {
      run, build, retainProducer: { policy, inputs, verify: async ({ source, artifacts, run: verifyRun }) => {
        sources.push(source);
        expect(artifacts.map(artifact => artifact.name)).toEqual(['@fixture/a', '@fixture/b']);
        await expect(readdir(join(source, 'node_modules'))).rejects.toMatchObject({ code: 'ENOENT' });
        await expect(readdir(join(source, 'packages/a/dist'))).rejects.toMatchObject({ code: 'ENOENT' });
        expect(await readFile(join(source, 'build.mjs'), 'utf8')).toContain('fixture = 1');
        for (const artifact of artifacts) await validatePackedPackage(source, artifact.file, artifact, verifyRun);
        if (++attempts === 1) throw new Error('consumer unavailable');
      } },
    };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('consumer unavailable');
    const directory = await producerPath(root);
    const receipt = JSON.parse(await readFile(join(directory, 'producer.json'), 'utf8'));
    expect(receipt).toMatchObject({ schema: 1, stage: 'producer', identity: { policy, inputs }, artifacts: [{ name: '@fixture/a' }, { name: '@fixture/b' }] });
    await expect(loadPreparedRelease(root, '1.0.0-rc.1', run)).rejects.toMatchObject({ code: 'ENOENT' });
    const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', options);
    expect(release.artifacts.map(artifact => artifact.integrity)).toEqual(receipt.artifacts.map((artifact: { integrity: string }) => artifact.integrity));
    expect(runner.builds()).toBe(1);
    expect(work).toEqual(['install', 'pack', 'pack']);
    expect(attempts).toBe(2);
    expect(new Set(sources).size).toBe(2);
    for (const source of sources) await expect(readdir(source)).rejects.toMatchObject({ code: 'ENOENT' });
    await prepareReleaseArtifacts(root, '1.0.0-rc.1', options);
    expect(attempts).toBe(2);
    await expect(readdir(join(root, 'packages/a/dist'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('recovers a lost acknowledgement after producer persistence without repeating production', async () => {
    const root = await repository(), runner = fixtureRunner();
    let loseReply = true, accepted = 0;
    const options: Parameters<typeof prepareReleaseArtifacts>[2] = {
      run: runner.run, build,
      retainProducer: { policy, inputs, verify: async () => { accepted++; } },
      progress: message => {
        if (loseReply && message === 'Producer archives retained; acceptance is not complete') throw new Error('producer acknowledgement lost');
      },
    };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('acknowledgement lost');
    expect(accepted).toBe(0);
    loseReply = false;
    await prepareReleaseArtifacts(root, '1.0.0-rc.1', options);
    expect(accepted).toBe(1);
    expect(runner.builds()).toBe(1);
  });

  it('does not seal an interrupted acceptance or hide failed cleanup, and retains the producer for a safe retry', async () => {
    const root = await repository(), runner = fixtureRunner();
    let controller = new AbortController(), interrupt = true, cleanupFails = true, attempts = 0;
    const verify = async () => { attempts++; if (interrupt) controller.abort(new Error('acceptance interrupted')); };
    const progress = (message: string) => { if (cleanupFails && message === 'Cleaning isolated release workspace') throw new Error('cleanup unconfirmed'); };
    const options = () => ({ run: runner.run, build, signal: controller.signal, progress, retainProducer: { policy, inputs, verify } });
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options())).rejects.toMatchObject({ errors: [expect.objectContaining({ message: 'acceptance interrupted' }), expect.objectContaining({ message: 'cleanup unconfirmed' })] });
    await expect(loadPreparedRelease(root, '1.0.0-rc.1', runner.run)).rejects.toMatchObject({ code: 'ENOENT' });
    controller = new AbortController(); interrupt = false;
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options())).rejects.toThrow('cleanup unconfirmed');
    await expect(loadPreparedRelease(root, '1.0.0-rc.1', runner.run)).rejects.toMatchObject({ code: 'ENOENT' });
    cleanupFails = false;
    await prepareReleaseArtifacts(root, '1.0.0-rc.1', options());
    expect(runner.builds()).toBe(1);
    expect(attempts).toBe(3);
  });

  it('refuses changed policy, inputs, callbacks, build argv or dirty source without rebuilding or replacing evidence', async () => {
    const root = await repository(), runner = fixtureRunner();
    const retention = { policy, inputs, verify: async () => { throw new Error('consumer unavailable'); } };
    const options = { run: runner.run, build, retainProducer: retention };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('consumer unavailable');
    const record = join(await producerPath(root), 'producer.json'), bytes = await readFile(record);
    for (const changed of [
      { ...options, retainProducer: { ...retention, policy: '3'.repeat(64) } },
      { ...options, retainProducer: { ...retention, inputs: { toolchain: '4'.repeat(64) } } },
      { ...options, retainProducer: { ...retention, verify: async () => {} } },
      { ...options, build: { ...build, args: [...build.args, '--changed'] } },
      { ...options, preparePackage: async () => undefined },
      { ...options, prepareArchive: async () => {} },
    ]) await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', changed)).rejects.toThrow('identity differs');
    await writeFile(join(root, 'build.mjs'), 'changed fixture');
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('clean working tree');
    expect(await readFile(record)).toEqual(bytes);
    expect(runner.builds()).toBe(1);
  });

  it('fails closed for changed or missing producer bytes and corrupted receipts', async () => {
    const root = await repository(), runner = fixtureRunner();
    const options = { run: runner.run, build, retainProducer: { policy, inputs, verify: async () => { throw new Error('consumer unavailable'); } } };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('consumer unavailable');
    const directory = await producerPath(root), record = join(directory, 'producer.json');
    const receipt = JSON.parse(await readFile(record, 'utf8'));
    const archive = join(directory, receipt.artifacts[0].file), bytes = await readFile(archive);
    await chmod(archive, 0o600); await writeFile(archive, 'altered archive'); await chmod(archive, 0o444);
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('archive changed');
    await chmod(archive, 0o600); await writeFile(archive, bytes); await chmod(archive, 0o444);
    await rm(archive, { force: true });
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toThrow('archive unavailable');
    await writeFile(record, '{');
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', options)).rejects.toBeInstanceOf(SyntaxError);
    expect(runner.builds()).toBe(1);
  });

  it('rechecks immutable archives after acceptance and refuses a callback that changes them', async () => {
    const root = await repository(), runner = fixtureRunner();
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run: runner.run, build, retainProducer: { policy, inputs, verify: async ({ artifacts }) => {
        const artifact = artifacts[0]!;
        await chmod(artifact.file, 0o600); await writeFile(artifact.file, 'changed by consumer'); await chmod(artifact.file, 0o444);
      } },
    })).rejects.toThrow('archive changed');
    await expect(loadPreparedRelease(root, '1.0.0-rc.1', runner.run)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('refuses a verifier that rewrites both the producer receipt and an archive', async () => {
    const root = await repository(), runner = fixtureRunner();
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run: runner.run, build, retainProducer: { policy, inputs, verify: async ({ artifacts }) => {
        const artifact = artifacts[0]!;
        await chmod(artifact.file, 0o600); await writeFile(artifact.file, 'replacement'); await chmod(artifact.file, 0o444);
        const record = join(dirname(artifact.file), 'producer.json');
        const receipt = JSON.parse(await readFile(record, 'utf8'));
        receipt.artifacts[0].integrity = artifactIntegrity(await readFile(artifact.file));
        await writeFile(record, JSON.stringify(receipt));
      } },
    })).rejects.toThrow('evidence changed during acceptance');
    await expect(loadPreparedRelease(root, '1.0.0-rc.1', runner.run)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('keeps the canonical writer lock for the whole producer/acceptance interval', async () => {
    const root = await repository(), runner = fixtureRunner();
    let entered!: () => void, continueAcceptance!: () => void;
    const accepting = new Promise<void>(resolve => { entered = resolve; });
    const continueOperation = new Promise<void>(resolve => { continueAcceptance = resolve; });
    const unlock = await acquireReleaseLock(root);
    const operation = prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run: runner.run, build, retainProducer: { policy, inputs, verify: async () => { entered(); await continueOperation; } },
    });
    try {
      await accepting;
      await expect(acquireReleaseLock(root)).rejects.toThrow('locked');
    } finally { continueAcceptance(); await operation; await unlock(); }
    await (await acquireReleaseLock(root))();
    expect(runner.builds()).toBe(1);
  });

  it('rejects invalid retention contracts before executing commands', async () => {
    const root = await temporary();
    const run: ReleaseCommand = async () => { throw new Error('unexpected execution'); };
    for (const retainProducer of [
      { policy: 'true', inputs, verify: async () => {} },
      { policy, inputs: { compiler: 'unhashed' }, verify: async () => {} },
    ]) await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', { run, build, retainProducer })).rejects.toThrow('SHA-256');
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', {
      run, build, verifyArtifact: async () => {}, retainProducer: { policy, inputs, verify: async () => {} },
    })).rejects.toThrow('legacy');
  });
});

describe('release inventory, refs and sealed artifacts', () => {
  it('includes committed history instead of treating a local prepared tag as publication', async () => {
    const root = await repository();
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'feat: document compiler and authoring']);
    await releaseCommand(root, 'git', ['tag', '-a', 'v0.9.0', '-m', 'Prepared but never published']);
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'fix: registry confirmation']);
    const before = await releaseCommand(root, 'git', ['show-ref']);
    const head = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    const notes = await releaseNotes(root, '1.0.0-rc.1', 'fixture/repository');
    expect(notes).toContain('fixture source');
    expect(notes).toContain('feat: document compiler and authoring');
    expect(notes).toContain('fix: registry confirmation');
    expect(notes).toContain('## Committed history');
    expect(notes).toContain('No published baseline supplied');
    expect(await releaseCommand(root, 'git', ['show-ref'])).toBe(before);
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD'])).toBe(head);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
    await expect(readdir(join(root, '.release-artifacts'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it.each([false, true])('bounds long UTF-8 notes without losing inventory or the full history link (baseline=%s)', async selectedBase => {
    const root = await repository();
    const base = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'release candidate']);
    const head = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    const history = Array.from({ length: 2_000 }, (_, index) => `${index.toString(16).padStart(40, '0')}\tchange ${index}: Привет 🚀 ` + 'detail '.repeat(20)).join('\n');
    const run: ReleaseCommand = (cwd, executable, args, options) => executable === 'git' && args[0] === 'log'
      ? Promise.resolve(history) : releaseCommand(cwd, executable, args, options);
    const notes = await releaseNotes(root, '1.0.0-rc.1', 'fixture/repository', { from: selectedBase ? base : undefined, run });
    expect(Buffer.byteLength(notes, 'utf8')).toBeLessThanOrEqual(125_000);
    expect(notes).toContain('change 0: Привет 🚀');
    expect(notes).not.toContain('change 1999:');
    expect(notes).not.toContain('\uFFFD');
    expect(notes).toMatch(/Showing \d+ of 2000 commits/);
    expect(notes).toContain(selectedBase ? `/compare/${base}...${head}` : `/commits/${head}`);
    expect(notes).toContain('## Packages\n\n- @fixture/a@1.0.0-rc.1\n- @fixture/b@1.0.0-rc.1');
    const entries = notes.split('\n').filter(line => line.startsWith('- change '));
    expect(entries.every(line => /\/commit\/[a-f0-9]{40}\)\)$/.test(line))).toBe(true);
  });
  it('links the full history when even one commit cannot fit without cutting its content', async () => {
    const root = await repository();
    const head = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    const run: ReleaseCommand = (cwd, executable, args, options) => executable === 'git' && args[0] === 'log'
      ? Promise.resolve(`${head}\t${'x'.repeat(125_001)}`) : releaseCommand(cwd, executable, args, options);
    const notes = await releaseNotes(root, '1.0.0-rc.1', 'fixture/repository', { run });
    expect(Buffer.byteLength(notes, 'utf8')).toBeLessThanOrEqual(125_000);
    expect(notes).toContain('Showing 0 of 1 commits');
    expect(notes).toContain(`/commits/${head}`);
    expect(notes).toContain('@fixture/b@1.0.0-rc.1');
  });
  it('admits a caller-supplied body at the exact byte limit to ordinary tag verification', async () => {
    let calls = 0;
    const run: ReleaseCommand = async () => { calls++; throw Error('tag verification reached'); };
    await expect(createGithubRelease('/unused', '1.0.0', 'fixture/repository', 'é'.repeat(62_500), run)).rejects.toThrow('tag verification reached');
    expect(calls).toBe(1);
  });
  it('refuses oversized caller-supplied GitHub notes before any remote action', async () => {
    let calls = 0;
    const run: ReleaseCommand = async () => { calls++; throw Error('unexpected remote action'); };
    await expect(createGithubRelease('/unused', '1.0.0', 'fixture/repository', 'x'.repeat(125_001), run)).rejects.toThrow('125000');
    await expect(createGithubRelease('/unused', '1.0.0', 'fixture/repository', '🚀'.repeat(31_251), run)).rejects.toThrow('125000');
    expect(calls).toBe(0);
  });
  it('uses only the caller-selected published commit as the release notes baseline', async () => {
    const root = await repository();
    const base = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'feat: document compiler and authoring']);
    await releaseCommand(root, 'git', ['tag', '-a', 'v0.9.0', '-m', 'Unpublished preparation']);
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'chore: release v1.0.0-rc.1']);
    const refs = await releaseCommand(root, 'git', ['show-ref']);
    const calls: string[] = [];
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      calls.push([executable, ...args].join(' '));
      return releaseCommand(cwd, executable, args, options);
    };
    const notes = await releaseNotes(root, '1.0.0-rc.1', 'fixture/repository', { from: base, run });
    expect(notes).toContain(`Caller-selected published baseline: [${base}]`);
    expect(notes).not.toContain('fixture source');
    expect(notes).toContain('feat: document compiler and authoring');
    expect(notes).toContain('chore: release v1.0.0-rc.1');
    expect(notes).toContain('## Changes since selected baseline');
    expect(calls.every(call => /^(git (rev-parse|merge-base|log) |pnpm --config.lockfile=false )/.test(call))).toBe(true);
    expect(await releaseCommand(root, 'git', ['show-ref'])).toBe(refs);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
  });

  it('rejects missing, abbreviated, tag-object and unrelated notes bases without changing Git state', async () => {
    const root = await repository();
    const head = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    const tree = await releaseCommand(root, 'git', ['rev-parse', 'HEAD^{tree}']);
    const unrelated = await releaseCommand(root, 'git', ['commit-tree', tree, '-m', 'unrelated root']);
    await releaseCommand(root, 'git', ['tag', '-a', 'v0.9.0', '-m', 'Prepared']);
    const tagObject = await releaseCommand(root, 'git', ['rev-parse', 'refs/tags/v0.9.0']);
    const refs = await releaseCommand(root, 'git', ['show-ref']);
    for (const [from, reason] of [
      [head.slice(0, 12), 'full lowercase commit'],
      ['v0.9.0', 'full lowercase commit'],
      ['f'.repeat(40), 'not an available commit'],
      [tagObject, 'not a tag object'],
      [unrelated, 'not an ancestor'],
    ]) {
      await expect(releaseNotes(root, '1.0.0-rc.1', 'fixture/repository', { from })).rejects.toThrow(reason!);
    }
    expect(await releaseCommand(root, 'git', ['show-ref'])).toBe(refs);
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD'])).toBe(head);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
    await expect(readdir(join(root, '.release-artifacts'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('discovers private/public workspaces and orders dependencies without parsing YAML lists', async () => {
    const root = await repository();
    const packages = await discoverReleasePackages(root);
    expect(packages.map(pkg => pkg.name)).toEqual(['@fixture/a', '@fixture/b']);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
    await expect(readFile(join(root, 'pnpm-lock.yaml'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(distributionTag('1.0.0-rc.1')).toBe('rc'); expect(distributionTag('1.0.0-1')).toBe('next'); expect(distributionTag('1.0.0')).toBe('latest');
    expect(() => distributionTag('v1.0.0')).toThrow('canonical');
    expect(() => distributionTag('1.0.0+build')).toThrow('canonical');
    expect(distributionTag('1.0.0-latest.1')).toBe('next');
    expect(distributionTag('1.0.0-v1.1')).toBe('next');
    expect(() => registryAddress('http://outside.invalid')).toThrow('HTTPS');
  });
  it('plans a dirty tree without changing files, refs or invoking pnpm hooks', async () => {
    const root = await repository();
    await writeFile(join(root, '.pnpmfile.cjs'), "require('fs').writeFileSync('hook-ran', 'unexpected'); module.exports={};");
    await writeFile(join(root, 'unrelated.txt'), 'keep');
    const before = await releaseCommand(root, 'git', ['status', '--porcelain']);
    const head = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    const plan = await planRelease(root, '1.0.0');
    expect(plan.blockers).toHaveLength(1); expect(plan.packages).toHaveLength(2);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe(before);
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD'])).toBe(head);
    await expect(readFile(join(root, 'hook-ran'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(join(root, 'pnpm-lock.yaml'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('preserves an advanced remote branch and refuses a divergent selected tag', async () => {
    const root = await repository(), remote = await temporary(), successor = await temporary();
    await releaseCommand(remote, 'git', ['init', '--bare', '--initial-branch=main']);
    await releaseCommand(root, 'git', ['remote', 'add', 'origin', remote]);
    await ensureReleaseTag(root, '1.0.0-rc.1'); await pushReleaseRefs(root, '1.0.0-rc.1');
    await releaseCommand(successor, 'git', ['clone', remote, '.']);
    await releaseCommand(successor, 'git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-m', 'later work']);
    await releaseCommand(successor, 'git', ['push', 'origin', 'HEAD:main']);
    const advanced = await releaseCommand(root, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']);
    await pushReleaseRefs(root, '1.0.0-rc.1');
    expect(await releaseCommand(root, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'])).toBe(advanced);
    await releaseCommand(root, 'git', ['tag', '-f', '-a', 'v1.0.0-rc.1', '-m', 'different local tag']);
    await expect(pushReleaseRefs(root, '1.0.0-rc.1')).rejects.toThrow('Remote release tag differs');
    expect(await releaseCommand(root, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'])).toBe(advanced);
  });
  it('rejects broken exported entries and local runtime dependencies before publication', async () => {
    const root = await temporary();
    await mkdir(join(root, 'package'));
    const pack = async (manifest: object) => {
      await writeFile(join(root, 'package/package.json'), JSON.stringify({ name: '@fixture/a', version: '1.0.0', ...manifest }));
      await releaseCommand(root, 'tar', ['-czf', './bad.tgz', 'package']);
      return validatePackedPackage(root, join(root, 'bad.tgz'), { name: '@fixture/a', version: '1.0.0' });
    };
    await expect(pack({ exports: './missing.js' })).rejects.toThrow('exported entry');
    await expect(pack({ dependencies: { a: 'file:../a' } })).rejects.toThrow('local dependencies');
  });
  it('rejects an expired interactive npm session before any release ref or archive is sent', async () => {
    const { root, release, run } = await prepared();
    const commands: string[] = [];
    const registry: ReleaseCommand = async (cwd, program, args, options) => {
      commands.push([program, ...args].join(' '));
      if (program === 'npm' && args[0] === 'view') throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
      if (program === 'npm' && args[0] === 'whoami') throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E401"}}', '');
      return run(cwd, program, args, options);
    };
    await expect(preflightPreparedRelease(root, release.version, { interactive: true, run: registry })).rejects.toThrow('npm login');
    expect(commands.some(c => c.startsWith('npm whoami'))).toBe(true);
    expect(commands.some(c => c.startsWith('npm publish') || c.startsWith('git push'))).toBe(false);
  });

  it('keeps every archive local when the external reference cannot be committed', async () => {
    const { root, release, run } = await prepared();
    const actions: string[] = [];
    const registry: ReleaseCommand = async (cwd, program, args, options) => {
      if (program !== 'npm') return run(cwd, program, args, options);
      actions.push(args[0]!);
      throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
    };
    await expect(publishPreparedRelease(root, release.version, {
      run: registry, interactive: false,
      beforeUpload: async () => { actions.push('commit-ref'); throw new Error('Reference rejected'); },
    })).rejects.toThrow('Reference rejected');
    expect(actions).toEqual([...release.artifacts.flatMap(() => ['view', 'view']), 'commit-ref']);
  });

  it('never treats an unavailable registry as an absent package', async () => {
    const { root, release, run } = await prepared();
    let published = 0;
    const failing: ReleaseCommand = async (cwd, executable, args, options) => {
      if (executable === 'npm') {
        if (args[0] === 'publish') published++;
        throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E503"}}', 'registry unavailable');
      }
      return run(cwd, executable, args, options);
    };
    await expect(publishPreparedRelease(root, release.version, { run: failing, registry: 'http://127.0.0.1:1' })).rejects.toThrow('Cannot verify registry state');
    expect(published).toBe(0); await verifyReleaseArtifact(release.artifacts[0]!);
  });
  it('reconciles GitHub after a lost response and leaves existing drafts unchanged', async () => {
    const root = await repository(), remote = await temporary();
    await releaseCommand(remote, 'git', ['init', '--bare']);
    await releaseCommand(root, 'git', ['remote', 'add', 'origin', remote]);
    await ensureReleaseTag(root, '1.0.0-rc.1'); await pushReleaseRefs(root, '1.0.0-rc.1');
    const notes = await releaseNotes(root, '1.0.0-rc.1', 'fixture/repository');
    expect(notes).toContain('fixture source'); expect(notes).toContain('@fixture/a@1.0.0-rc.1');
    let exists = false, draft = false, creates = 0, unavailable = false;
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      if (executable !== 'gh') return releaseCommand(cwd, executable, args, options);
      if (args[0] === 'api') {
        if (unavailable) throw new ReleaseCommandError('gh', 1, '', 'API unavailable');
        return exists ? 'v1.0.0-rc.1' : '';
      }
      if (args[1] === 'create') {
        expect(args).toContain('--verify-tag'); expect(args).toContain('--prerelease');
        expect(await readFile(args[args.indexOf('--notes-file') + 1]!, 'utf8')).toBe(notes);
        exists = true; creates++;
        throw new ReleaseCommandError('gh', 1, '', 'lost response after write');
      }
      expect(args[1]).toBe('view');
      return JSON.stringify({ tagName: 'v1.0.0-rc.1', isDraft: draft, isPrerelease: true, url: 'https://github.com/fixture/repository/releases/tag/v1.0.0-rc.1' });
    };
    expect(await createGithubRelease(root, '1.0.0-rc.1', 'fixture/repository', notes, run)).toContain('/releases/');
    await createGithubRelease(root, '1.0.0-rc.1', 'fixture/repository', notes, run); expect(creates).toBe(1);
    draft = true;
    await expect(createGithubRelease(root, '1.0.0-rc.1', 'fixture/repository', notes, run)).rejects.toThrow('release kind differs');
    unavailable = true;
    await expect(createGithubRelease(root, '1.0.0-rc.1', 'fixture/repository', notes, run)).rejects.toThrow('API unavailable');
    expect(creates).toBe(1);
  });
  it('commits only version files, preserves workspace ranges and refuses dirty input', async () => {
    const root = await repository();
    await commitReleaseVersion(root, '1.0.0');
    expect((await releaseCommand(root, 'git', ['show', '--pretty=', '--name-only', 'HEAD'])).split('\n')).toEqual(['packages/a/package.json', 'packages/b/package.json']);
    const manifest = JSON.parse(await readFile(join(root, 'packages/b/package.json'), 'utf8'));
    expect(manifest.dependencies['@fixture/a']).toBe('workspace:*');
    await writeFile(join(root, 'unrelated.txt'), 'retain this');
    await expect(commitReleaseVersion(root, '1.0.1')).rejects.toThrow('clean');
    expect(await readFile(join(root, 'unrelated.txt'), 'utf8')).toBe('retain this');
  });

  it('commits root and public package changelogs with versions once, preserving private history', async () => {
    const root = await repository();
    const pending = '# Changes\n\n## Unreleased\n\n- Preserve interrupted operation identity.\n\n## [0.9.0] - 2026-01-01\n\n- Previous history.\n';
    await writeFile(join(root, 'CHANGELOG.md'), pending);
    await writeFile(join(root, 'packages/a/CHANGELOG.md'), pending);
    await writeFile(join(root, 'packages/b/CHANGELOG.md'), '# Changes\n\n## Unreleased\n');
    await mkdir(join(root, 'packages/private'));
    await writeFile(join(root, 'packages/private/package.json'), JSON.stringify({ name: '@fixture/private', private: true, version: '0.1.0' }));
    await writeFile(join(root, 'packages/private/CHANGELOG.md'), pending);
    await releaseCommand(root, 'git', ['add', '.']);
    await releaseCommand(root, 'git', ['commit', '-m', 'authored release notes']);
    const before = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    await commitReleaseVersion(root, '1.0.0');
    const after = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD^'])).toBe(before);
    expect((await releaseCommand(root, 'git', ['show', '--pretty=', '--name-only', 'HEAD'])).split('\n')).toEqual([
      'CHANGELOG.md', 'packages/a/CHANGELOG.md', 'packages/a/package.json', 'packages/b/package.json',
    ]);
    for (const file of ['CHANGELOG.md', 'packages/a/CHANGELOG.md']) {
      const text = await readFile(join(root, file), 'utf8');
      expect(text).toMatch(/## Unreleased\n\n## \[1\.0\.0\] - \d{4}-\d{2}-\d{2}\n\n- Preserve/);
      expect(text).toContain('## [0.9.0] - 2026-01-01\n\n- Previous history.');
    }
    expect(await readFile(join(root, 'packages/private/CHANGELOG.md'), 'utf8')).toBe(pending);
    await commitReleaseVersion(root, '1.0.0');
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD'])).toBe(after);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
  });

  it('rejects a malformed later changelog without changing any manifest, history or Git index', async () => {
    const root = await repository();
    await writeFile(join(root, 'packages/a/CHANGELOG.md'), '## Unreleased\n\n- Good.\n');
    await writeFile(join(root, 'packages/b/CHANGELOG.md'), '## Unreleased\n\n- A.\n\n## Unreleased\n\n- B.\n');
    await releaseCommand(root, 'git', ['add', '.']);
    await releaseCommand(root, 'git', ['commit', '-m', 'ambiguous history']);
    const before = await releaseCommand(root, 'git', ['rev-parse', 'HEAD']);
    await expect(commitReleaseVersion(root, '1.0.0')).rejects.toThrow('Invalid release changelog: packages/b/CHANGELOG.md');
    expect(await releaseCommand(root, 'git', ['rev-parse', 'HEAD'])).toBe(before);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
  });

  it('identifies an SSH authentication failure before examining or changing release refs', async () => {
    const refused = new ReleaseCommandError('git', 128, '', 'Permission denied (publickey).');
    const run: ReleaseCommand = async (_cwd, executable, args) => {
      expect([executable, ...args]).toEqual(['git', 'ls-remote', '--tags', 'origin', 'refs/tags/v1.0.0']);
      throw refused;
    };
    await expect(verifyRemoteReleaseTag('.', '1.0.0', false, run)).rejects.toMatchObject({
      message: expect.stringContaining('git ls-remote --tags origin refs/tags/v1.0.0'), cause: refused,
    });
  });
  it('pushes just the release tag even with followTags and divergent historical tags', async () => {
    const root = await repository(), remote = await temporary();
    await releaseCommand(remote, 'git', ['init', '--bare']);
    await releaseCommand(root, 'git', ['remote', 'add', 'origin', remote]);
    await releaseCommand(root, 'git', ['tag', '-a', 'v0.1.0', '-m', 'historical']);
    await releaseCommand(root, 'git', ['push', 'origin', 'refs/tags/v0.1.0']);
    await releaseCommand(root, 'git', ['tag', '-f', '-a', 'v0.1.0', '-m', 'local rewritten history']);
    await releaseCommand(root, 'git', ['tag', '-a', 'v9.0.0', '-m', 'unrelated']);
    await releaseCommand(root, 'git', ['config', 'push.followTags', 'true']);
    await ensureReleaseTag(root, '1.0.0-rc.1');
    await pushReleaseRefs(root, '1.0.0-rc.1');
    expect((await releaseCommand(root, 'git', ['ls-remote', '--tags', 'origin'])).includes('v9.0.0')).toBe(false);
    await pushReleaseRefs(root, '1.0.0-rc.1');
    await releaseCommand(root, 'git', ['commit', '--allow-empty', '-m', 'later']);
    await expect(assertReleaseHead(root, '1.0.0-rc.1')).rejects.toThrow('differs');
  });
  it('never seals archives rejected or changed by package acceptance', async () => {
    const root = await repository(), runner = fixtureRunner();
    const options = { run: runner.run, build: { executable: process.execPath, args: ['build.mjs'] } };
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', { ...options, verifyArtifact: async () => { throw new Error('acceptance failed'); } })).rejects.toThrow('acceptance failed');
    await expect(prepareReleaseArtifacts(root, '1.0.0-rc.1', { ...options, verifyArtifact: async ({ artifact }) => { await writeFile(artifact.file, 'changed during validation'); } })).rejects.toThrow('changed');
    const release = await prepareReleaseArtifacts(root, '1.0.0-rc.1', options);
    expect(release.artifacts).toHaveLength(2);
    expect(await releaseCommand(root, 'git', ['status', '--porcelain'])).toBe('');
  });
  it('builds a snapshot, verifies entries and reuses identical archives on resume', async () => {
    const { root, release, run, builds } = await prepared();
    expect(builds()).toBe(1);
    await expect(readFile(join(root, 'packages/a/dist/index.js'))).rejects.toMatchObject({ code: 'ENOENT' });
    const resumed = await prepareReleaseArtifacts(root, release.version, { run, build: { executable: process.execPath, args: ['build.mjs'] } });
    expect(resumed).toEqual(release); expect(builds()).toBe(1);
    await chmod(release.artifacts[0]!.file, 0o600); await writeFile(release.artifacts[0]!.file, 'changed');
    await expect(verifyReleaseArtifact(release.artifacts[0]!)).rejects.toThrow('changed');
    await expect(prepareReleaseArtifacts(root, release.version, { run, build: { executable: 'never', args: [] } })).rejects.toThrow('changed');
  });
  it('does not steal an existing writer lock', async () => {
    const root = await temporary(), unlock = await acquireReleaseLock(root);
    try { await expect(acquireReleaseLock(root)).rejects.toThrow('locked'); }
    finally { await unlock(); }
    await (await acquireReleaseLock(root))();
  });
  it('redacts credentials and bounds a process that ignores SIGTERM', async () => {
    await expect(releaseCommand(process.cwd(), process.execPath, ['-e', "console.error('123456'); process.exit(2)"], { redact: ['123456'] }))
      .rejects.toMatchObject({ status: 2, stderr: '[redacted]\n' });
    const started = Date.now();
    await expect(releaseCommand(process.cwd(), process.execPath, ['-e', "process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)"], { timeoutMs: 50 })).rejects.toBeInstanceOf(ReleaseCommandError);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});

// Each scenario owns its repository, packed archives, npm cache, journal and loopback server.
async function publicationRegistry() {
  const { root, release, run: execute } = await prepared();
  const versions = new Map<string, { name: string; version: string; dist: { integrity: string } }>();
  const downloads = new Map<string, Buffer>();
  const tags = new Map<string, string>(), channelOverrides = new Map<string, string>();
  const state = { puts: 0, loseResponse: false, rejectedName: '', unavailable: false, laggingIndex: false, staleReads: 0 };
  const server = createServer((request, response) => {
    const name = decodeURIComponent(request.url!.split('?')[0]!).replace(/^\//, '');
    response.setHeader('content-type', 'application/json');
    if (request.method === 'GET') {
      if (state.unavailable) { response.statusCode = 503; response.end('{"error":"unavailable"}'); return; }
      const bytes = downloads.get(name);
      if (bytes) { response.setHeader('content-type', 'application/octet-stream'); response.end(bytes); return; }
      const value = versions.get(name);
      if (!value) { response.statusCode = 404; response.end(JSON.stringify({ error: 'not found' })); }
      else if (state.laggingIndex && request.headers.accept?.includes('application/vnd.npm.install-v1+json')) {
        state.staleReads++;
        response.setHeader('vary', 'Accept');
        response.end(JSON.stringify({ name, versions: { '0.9.0': { ...value, version: '0.9.0' } }, 'dist-tags': { latest: '0.9.0' } }));
      }
      else {
        const channel = channelOverrides.get(name) ?? value.version;
        response.end(JSON.stringify({ name, versions: { [value.version]: value, [channel]: { ...value, version: channel } }, 'dist-tags': { [tags.get(name)!]: channel } }));
      }
    } else if (request.method === 'PUT') {
      if (name === state.rejectedName) { request.resume(); response.statusCode = 403; response.end('{"error":"fixture write denied"}'); return; }
      const chunks: Buffer[] = []; request.on('data', chunk => chunks.push(Buffer.from(chunk)));
      request.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString());
        const record = Object.values(body.versions)[0] as { name: string; version: string; dist: { integrity: string } };
        const archive = Object.values(body._attachments)[0] as { data: string };
        const integrity = artifactIntegrity(Buffer.from(archive.data, 'base64'));
        if (integrity !== record.dist.integrity) { response.statusCode = 400; response.end('{"error":"integrity"}'); return; }
        const pathname = new URL((record.dist as { tarball?: string }).tarball!).pathname;
        downloads.set(decodeURIComponent(pathname).slice(1), Buffer.from(archive.data, 'base64'));
        state.puts++; versions.set(name, record); tags.set(name, Object.keys(body['dist-tags'])[0]!);
        if (state.loseResponse) { state.loseResponse = false; response.statusCode = 503; response.end('{"error":"reply lost after write"}'); }
        else response.end('{"ok":true}');
      });
    } else { response.statusCode = 405; response.end('{}'); }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  onTestFinished(() => new Promise<void>(resolve => {
    server.close(() => resolve());
    server.closeAllConnections();
  }));
  const address = server.address() as { port: number };
  const registry = `http://127.0.0.1:${address.port}/`;
  const userconfig = join(root, '.release-artifacts', 'test-user.npmrc'), globalconfig = userconfig + '.global';
  await writeFile(userconfig, `//127.0.0.1:${address.port}/:_authToken=isolated-fixture-token\n`); await writeFile(globalconfig, '');
  const env = {
    NPM_CONFIG_USERCONFIG: userconfig, NPM_CONFIG_GLOBALCONFIG: globalconfig, NPM_CONFIG_REGISTRY: registry,
    npm_config_fetch_retries: '0', npm_config_cache: join(root, '.release-artifacts/cache'),
  };
  const run: ReleaseCommand = async (cwd, executable, args, options) => {
    if (executable === 'npm' && args[0] === 'publish') {
      expect(args[args.indexOf('--registry') + 1]).toBe(registry);
      expect(args).toContain('--@fixture:registry=' + registry);
    }
    return execute(cwd, executable, args, options);
  };
  return { root, release, run, registry, env, state, versions, tags, channelOverrides };
}

it('recovers partial publication and lost replies without replay or overwriting conflicts', async () => {
  const { root, release, run, registry, env, state, versions, tags } = await publicationRegistry();
  state.loseResponse = true;
  state.rejectedName = '@fixture/b';
  versions.set('@fixture/b', { name: '@fixture/b', version: release.version, dist: { integrity: artifactIntegrity(Buffer.from('conflict before the first write')) } });
  tags.set('@fixture/b', 'rc');
  await expect(publishPreparedRelease(root, release.version, { run, registry, env })).rejects.toThrow('differs');
  expect(state.puts).toBe(0); versions.clear(); tags.clear();
  await expect(publishPreparedRelease(root, release.version, { run, registry, env })).rejects.toThrow('Publication interrupted');
  expect(state.puts).toBe(1); await assertReleaseHead(root, release.version);
  state.rejectedName = '';
  await publishPreparedRelease(root, release.version, { run, registry, env });
  expect(state.puts).toBe(2); expect([...tags.values()]).toEqual(['rc', 'rc']);
  const journal = await readFile(join(dirname(release.artifacts[0]!.file), 'publication.jsonl'), 'utf8');
  expect(journal).toContain('dispatching'); expect(journal).toContain('registry-confirmed');
  await publishPreparedRelease(root, release.version, { run, registry, env }); expect(state.puts).toBe(2);
}, 60_000);

it('rechecks a published release without replay or retagging when the index lags or changes', async () => {
  const { root, release, run, registry, env, state, versions, channelOverrides } = await publicationRegistry();
  await publishPreparedRelease(root, release.version, { run, registry, env });
  expect(state.puts).toBe(2);
  state.laggingIndex = true;
  const pending = await publishPreparedRelease(root, release.version, { run, registry, env, confirmationTimeoutMs: 0 }).catch((error: unknown) => error);
  expect(pending).toBeInstanceOf(Error);
  const message = (pending as Error).message;
  expect(message).toContain('npm version index');
  expect(message).not.toContain('npm stage');
  expect(message).toContain(join(dirname(release.artifacts[0]!.file), 'publication.jsonl'));
  expect(message).toContain('Resume this prepared release');
  const inspection = message.split('\n').find(line => line.startsWith('npm view '));
  expect(inspection).toBeDefined();
  // This fixture uses only simple argv tokens. Execute the suggested read with
  // the real npm CLI and loopback registry, and prove it performs no PUT.
  const observed = JSON.parse(await run(root, 'npm', inspection!.split(' ').slice(1), { env }));
  expect(observed.version).toBe(release.version);
  expect(JSON.stringify(observed)).toContain(release.artifacts[0]!.integrity);
  expect(state.staleReads).toBeGreaterThan(0); expect(state.puts).toBe(2);
  state.laggingIndex = false;
  channelOverrides.set('@fixture/a', '1.0.0-rc.2');
  const progress: string[] = [];
  await publishPreparedRelease(root, release.version, { run, registry, env, progress: message => progress.push(message) });
  expect(progress.join(' ')).toContain('preserving newer'); expect(state.puts).toBe(2);
  state.unavailable = true;
  await expect(publishPreparedRelease(root, release.version, { run, registry, env })).rejects.toThrow('Cannot verify registry state');
  expect(state.puts).toBe(2); state.unavailable = false;
  versions.get('@fixture/a')!.dist.integrity = artifactIntegrity(Buffer.from('different bytes'));
  await expect(registryArtifactMatches(root, release.artifacts[0]!, { run, registry, env })).rejects.toThrow('differs');
  await expect(publishPreparedRelease(root, release.version, { run, registry, env })).rejects.toThrow('differs');
  expect(state.puts).toBe(2);
}, 60_000);

it.each(['dispatching', 'unconfirmed'])('reconciles an interrupted %s upload without a second PUT', async state => {
  const { root, release, run: real } = await prepared();
  const [first, second] = release.artifacts;
  const writes: string[] = [];
  let visible = false, interrupted = false;
  const run: ReleaseCommand = async (cwd, executable, args, options) => {
    if (executable !== 'npm') return real(cwd, executable, args, options);
    if (args[0] === 'publish') {
      writes.push(args[1]!);
      if (writes.length === 1) {
        interrupted = state === 'dispatching';
        throw new Error('Connection closed after upload');
      }
      return '';
    }
    if (interrupted) { interrupted = false; throw new Error('Registry offline'); }
    const pkg = release.artifacts.find(a => args[1]!.startsWith(a.name + '@'))!;
    if (!visible || !writes.includes(pkg.file)) throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
    if (args[0] === 'pack') {
      await copyFile(pkg.file, join(args[args.indexOf('--pack-destination') + 1]!, 'verified.tgz'));
      return '[{"filename":"verified.tgz"}]';
    }
    return JSON.stringify(args.includes('dist-tags') ? { rc: pkg.version } :
      { name: pkg.name, version: pkg.version, dist: { integrity: pkg.integrity } });
  };
  let uploadsStarted = 0;
  const options = { run, interactive: false, confirmationTimeoutMs: 0, beforeUpload: async () => { uploadsStarted++; } };
  const publish = () => publishPreparedRelease(root, release.version, options);
  await expect(publish()).rejects.toThrow(state === 'dispatching' ? 'Cannot verify registry state' : 'Publication interrupted');
  await expect(publish()).rejects.toThrow('Upload outcome unknown');
  expect(uploadsStarted).toBe(1);
  expect(writes).toEqual([first!.file]);
  visible = true;
  await publish();
  expect(writes).toEqual([first!.file, second!.file]);
}, 30_000);

it.each(['accepted', 'reserved'])('waits for a %s upload and resumes without another PUT', async outcome => {
  const fixture = await prepared();
  const artifacts = fixture.release.artifacts;
  const uploads = new Set<string>();
  let visible = false, downloadable = false, writes = 0;
  const run: ReleaseCommand = async (cwd, executable, args, options) => {
    if (executable !== 'npm') return fixture.run(cwd, executable, args, options);
    if (args[0] === 'publish') {
      const pkg = artifacts.find(a => a.file === args[1])!;
      writes++; uploads.add(pkg.name);
      if (outcome === 'reserved') throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E409"}}', 'Cannot publish over previously staged version');
      return '';
    }
    const pkg = artifacts.find(a => args[1]!.startsWith(a.name + '@'))!;
    if (!visible || !uploads.has(pkg.name)) throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
    if (args[0] === 'pack') {
      if (!downloadable) throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', 'tarball is not available yet');
      const directory = args[args.indexOf('--pack-destination') + 1]!;
      expect(args[args.indexOf('--cache') + 1]).toBe(join(directory, 'cache'));
      await copyFile(pkg.file, join(directory, 'verified.tgz'));
      return JSON.stringify([{ filename: 'verified.tgz' }]);
    }
    return args.includes('dist-tags') ? JSON.stringify({rc:pkg.version}) :
      JSON.stringify({name:pkg.name, version:pkg.version, dist:{integrity:pkg.integrity}});
  };
  const options = {run, confirmationTimeoutMs:0, confirmationIntervalMs:1};
  await expect(publishPreparedRelease(fixture.root, fixture.release.version, options)).rejects.toThrow('Registry confirmation pending');
  await expect(publishPreparedRelease(fixture.root, fixture.release.version, options)).rejects.toThrow('Registry confirmation pending');
  const submitted = outcome === 'accepted' ? artifacts.length : 1;
  expect(writes).toBe(submitted);
  visible = true;
  await expect(publishPreparedRelease(fixture.root, fixture.release.version, options)).rejects.toThrow('downloadable tarball');
  expect(writes).toBe(submitted);
  downloadable = true;
  await publishPreparedRelease(fixture.root, fixture.release.version, options);
  expect(writes).toBe(artifacts.length);
}, 30000);

it.each(['browser', 'expired browser grant', 'numeric', 'expired numeric code', 'automation'])(
  'submits in dependency order with %s authentication before waiting for registry scans', async mode => {
    const { root, release, run: real } = await prepared();
    const accepted = new Set<string>();
    const registry = 'http://127.0.0.1:1/';
    const browser = mode.includes('browser');
    const expire = mode.startsWith('expired');
    let prompts = 0, terminalApprovals = 0;
    const run: ReleaseCommand = async (cwd, executable, args, options) => {
      if (executable !== 'npm') return real(cwd, executable, args, options);
      expect(args).toContain('--@fixture:registry=' + registry);
      const artifact = release.artifacts.find(a => args[1] === a.file || args[1]?.startsWith(a.name + '@'))!;
      if (args[0] === 'publish') {
        const required = expire && accepted.size ? 2 : 1;
        if (options?.interactive) {
          expect(browser).toBe(true);
          expect(args).toContain('--auth-type=web');
          expect(args).not.toContain('--json');
          terminalApprovals++;
        }
        if (mode !== 'automation' && (browser ? terminalApprovals < required : options?.env?.['npm_config_otp'] !== String(100000 + required))) {
          throw new ReleaseCommandError('npm', 1, '{"error":{"code":"EOTP"}}', 'authentication required');
        }
        if (options?.env?.['npm_config_otp']) {
          expect(args).not.toContain(options.env['npm_config_otp']);
          expect(options.redact).toContain(options.env['npm_config_otp']);
        }
        expect(accepted.has(artifact.name)).toBe(false);
        accepted.add(artifact.name);
        return '';
      }
      expect(options?.interactive).toBeFalsy();
      expect(options?.env?.['npm_config_otp']).toBeUndefined();
      // Neither metadata nor archive is visible until all the uploads have been accepted.
      if (accepted.size !== release.artifacts.length) throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
      if (args[0] === 'pack') {
        await copyFile(artifact.file, join(args[args.indexOf('--pack-destination') + 1]!, 'verified.tgz'));
        return '[{"filename":"verified.tgz"}]';
      }
      return JSON.stringify(args.includes('dist-tags') ? { rc: artifact.version } :
        { name: artifact.name, version: artifact.version, dist: { integrity: artifact.integrity } });
    };
    await publishPreparedRelease(root, release.version, { run, registry, interactive: browser,
      confirmationTimeoutMs: 0, otp: async () => String(100000 + ++prompts) });
    expect([...accepted]).toEqual(release.artifacts.map(a => a.name));
    expect(prompts).toBe(mode.includes('numeric') ? (expire ? 2 : 1) : 0);
    expect(terminalApprovals).toBe(browser ? (expire ? 2 : 1) : 0);
    const journal = await readFile(join(dirname(release.artifacts[0]!.file), 'publication.jsonl'), 'utf8');
    expect(journal).not.toMatch(/100001|100002/);
    expect(journal.match(/"state":"registry-confirmed"/g)).toHaveLength(accepted.size);
  }, 30000);
