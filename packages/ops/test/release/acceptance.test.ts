import type { ReleaseCommand, PreparedRelease } from '../../src/release/index.js';

import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { it, expect, afterEach } from 'vitest';
import { rm, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';

import {
  artifactIntegrity, verifyReleaseJobs, publicationProgress, ReleaseCommandError, inspectPackedPackage,
  packReleaseArtifacts, publishPreparedRelease, prepareReleaseArtifacts,
} from '../../src/release/index.js';

const directory = new Set<string>();
afterEach(async () => {
  for (const path of directory) await rm(path, { recursive: true, force: true });
  directory.clear();
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'ops-progress-'));
  directory.add(root);
  const registry = 'https://registry.example/';
  const version = '1.0.0';
  const release: PreparedRelease = { schema: 1, version, commit: 'a'.repeat(40),
    artifacts: ['a', 'b', 'c', 'd', 'e'].map(name => ({ name, version, file: join(root, name + '.tgz'), integrity: artifactIntegrity(Buffer.from(name)) })) };
  const journal = join(root, 'publication.jsonl');
  const entry = (index: number, state: string, extra = {}) => {
    const { name, integrity } = release.artifacts[index]!;
    return { registry, name, integrity, state, ...extra };
  };
  const save = (...records: unknown[]) => writeFile(journal, records.map(record => JSON.stringify(record)).join('\n') + '\n');
  return { root, registry, release, journal, entry, save };
}

it('reads the local receipt without writing to it or exposing a result from another registry', async () => {
  const { registry, release, journal, entry, save } = await fixture();
  await expect(publicationProgress(release, registry)).resolves.toMatchObject({ total: 5, unattempted: 5 });
  await expect(readFile(journal)).rejects.toMatchObject({ code: 'ENOENT' });
  await save(
    entry(0, 'registry-confirmed'), entry(1, 'dispatching'), entry(1, 'unconfirmed', { code: 'E403', integrity: undefined }),
    entry(2, 'dispatching'), entry(2, 'awaiting-registry', { accepted: false }),
    entry(3, 'dispatching'), entry(3, 'unconfirmed', { code: 'ECONNRESET' }),
    entry(4, 'registry-confirmed', { registry: 'https://elsewhere.example/' }),
  );
  const previous = await readFile(journal, 'utf8');
  await expect(publicationProgress(release, registry)).resolves.toEqual({
    registry, total: 5, unattempted: 1, confirmed: 1, waiting: ['c'], uncertain: ['d'], rejected: [{ name: 'b', code: 'E403' }],
  });
  expect(await readFile(journal, 'utf8')).toBe(previous);
});

it('permits a fresh attempt after an authorization refusal and retains later proof of publication', async () => {
  const { registry, release, entry, save } = await fixture();
  await save(entry(0, 'dispatching', { attempt: 1 }), entry(0, 'unconfirmed', { code: 'EOTP', attempt: 1 }),
    entry(0, 'dispatching', { attempt: 2 }), entry(0, 'awaiting-registry', { accepted: true, attempt: 2 }), entry(0, 'registry-confirmed'));
  await expect(publicationProgress(release, registry)).resolves.toMatchObject({ confirmed: 1, rejected: [], uncertain: [] });
});

it('never converts an unmatched refusal into permission to replay an upload', async () => {
  const { registry, release, entry, save } = await fixture();
  const started = entry(0, 'dispatching', { attempt: 2 });
  const unknown = entry(0, 'unconfirmed', { code: 'ECONNRESET', attempt: 2 });
  const refused = entry(0, 'unconfirmed', { code: 'E403', attempt: 2 });
  for (const records of [[started, unknown, refused], [started, unknown, started], [started, started], [refused],
    [started, { ...refused, attempt: 1 }], [started, { ...refused, attempt: undefined }],
    [started, { ...refused, integrity: 'other' }]]) {
    await save(...records);
    await expect(publicationProgress(release, registry)).rejects.toThrow('journal differs');
  }
});

it('rejects an extra result or another dispatch after acknowledgement, including a stale waiting receipt', async () => {
  const { registry, release, entry, save } = await fixture();
  const dispatch = entry(0, 'dispatching', { attempt: 1 });
  const refused = entry(0, 'unconfirmed', { attempt: 1, code: 'ENEEDAUTH' });
  const waiting = entry(0, 'awaiting-registry', { attempt: 1, accepted: true });
  const confirmed = entry(0, 'registry-confirmed');
  for (const prefix of [[dispatch, waiting], [dispatch, waiting, confirmed], [confirmed]]) {
    for (const tail of [refused, waiting, dispatch]) {
      await save(...prefix, tail);
      await expect(publicationProgress(release, registry)).rejects.toThrow('journal differs');
    }
  }
  // A concurrent matching publication can become visible immediately after refusal.
  await save(dispatch, refused, waiting, confirmed, confirmed, entry(1, 'registry-confirmed'));
  await expect(publicationProgress(release, registry)).resolves.toMatchObject({ confirmed: 2, waiting: [], rejected: [] });
});

it('prevents replay in the actual publisher after a timeout followed by a stray refusal', async () => {
  const { root, registry, release, entry } = await fixture();
  const { version, commit } = release;
  const target = join(root, '.release-artifacts', version, commit);
  await mkdir(target, { recursive: true });
  const artifact = { ...release.artifacts[0]!, file: 'a.tgz' };
  await writeFile(join(target, artifact.file), artifact.name);
  await writeFile(join(target, 'release.json'), JSON.stringify({ ...release, artifacts: [artifact] }));
  await writeFile(join(root, 'package.json'), JSON.stringify({ name: artifact.name, version }));
  const journal = join(target, 'publication.jsonl');
  const save = (...records: unknown[]) => writeFile(journal, records.map(record => JSON.stringify(record)).join('\n') + '\n');
  let sends = 0;
  const run: ReleaseCommand = async (_cwd, executable, args) => {
    if (executable === 'git') return args[0] === 'status' ? '' : commit;
    if (executable === 'pnpm') return JSON.stringify([{ path: root }]);
    if (executable === 'tar') return args[0] === '-xOf' ? JSON.stringify(artifact) : 'package/package.json';
    if (executable === 'npm' && args[0] === 'view') throw new ReleaseCommandError('npm', 1, '{"error":{"code":"E404"}}', '');
    if (executable === 'npm' && args[0] === 'publish') { sends++; throw new Error('Socket closed'); }
    throw new Error('Unexpected command');
  };
  const publish = () => publishPreparedRelease(root, version, { registry, run, interactive: false });
  const dispatch = entry(0, 'dispatching');
  const refusal = entry(0, 'unconfirmed', { code: 'E403' });
  await save(dispatch, entry(0, 'unconfirmed', { code: 'ETIMEDOUT' }), refusal);
  await expect(publish()).rejects.toThrow('journal differs');
  expect(sends).toBe(0);
  await save(dispatch, refusal);
  await expect(publish()).rejects.toThrow('Publication interrupted');
  await expect(publish()).rejects.toThrow('Upload outcome unknown');
  expect(sends).toBe(1);
});

it('shares one validated inventory including files used by package-specific hook checks', async () => {
  const manifest = { name: '@example/tools', version: '1.0.0', main: 'dist/index.js' };
  let entries = 'package/package.json\r\npackage/dist/\r\npackage/dist/index.js\r\npackage/binding.gyp';
  const commands: string[] = [];
  const run: ReleaseCommand = async (_cwd, command, args) => {
    commands.push([command, ...args].join(' '));
    return args[0] === '-xOf' ? JSON.stringify(manifest) : entries;
  };
  const inspect = () => inspectPackedPackage('.', 'tools.tgz', manifest, run);
  await expect(inspect()).resolves.toEqual({ manifest, files: new Set(['package.json', 'dist/index.js', 'binding.gyp']) });
  expect(commands).toEqual(['tar -xOf ./tools.tgz package/package.json', 'tar -tzf ./tools.tgz']);
  entries += '\npackage/../outside';
  await expect(inspect()).rejects.toThrow('Unsafe archive path');
  entries = 'package/package.json';
  await expect(inspect()).rejects.toThrow('no exported entry');
});

it('passes one verified, immutable batch to the workspace verifier after all individual checks', async () => {
  const { root } = await fixture();
  const jobs: string[] = [];
  const packages = ['a', 'b'].map(name => ({ name, version: '1.0.0', dependencies: [], path: name }));
  const controller = new AbortController();
  const run: ReleaseCommand = async (cwd, command, args, options) => {
    if (command === 'pnpm') {
      const name = packages.find(pkg => cwd === join(root, pkg.path))!.name;
      await writeFile(join(args.at(-1)!, name + '.tgz'), name);
      return '';
    }
    if (command === 'tar') {
      if (args[0] === '-tzf') { jobs.push('list'); return 'package/package.json'; }
      return JSON.stringify({ name: args[1]!.slice(2, -4), version: '1.0.0' });
    }
    expect(command).toBe('verify-pair');
    expect(cwd).toBe(root);
    expect(options?.signal).toBe(controller.signal);
    expect(await Promise.all(args.map(file => readFile(file, 'utf8')))).toEqual(['a', 'b']);
    jobs.push('verified');
    return '';
  };
  const result = await packReleaseArtifacts(root, root, packages, {
    run, signal: controller.signal,
    async verifyArtifact({ artifact, manifest, files }) {
      expect(manifest['name']).toBe(artifact.name);
      expect(files.has('package.json')).toBe(true);
      jobs.push(artifact.name);
    },
    async verifyArtifacts({ artifacts, workspace, run: execute, signal }) {
      expect(artifacts.map(item => item.name)).toEqual(['a', 'b']);
      expect(Object.isFrozen(artifacts)).toBe(true);
      expect(artifacts.every(Object.isFrozen)).toBe(true);
      expect(signal).toBe(controller.signal);
      await execute(workspace, 'verify-pair', artifacts.map(item => item.file));
    },
  });
  expect(jobs).toEqual(['list', 'a', 'list', 'b', 'verified']);
  expect(result.map(item => item.name)).toEqual(['a', 'b']);
});

it.each(['changed bytes', 'inventory', 'rejection', 'cancelled'])('rejects a failed batch before retention: %s', async scenario => {
  const { root, release } = await fixture();
  const { commit, version } = release;
  const controller = new AbortController();
  const manifest = { name: 'a', version };
  await writeFile(join(root, 'package.json'), JSON.stringify(manifest));
  const run: ReleaseCommand = async (_cwd, command, args) => {
    if (command === 'git') return args[0] === 'rev-parse' ? commit : '';
    if (command === 'pnpm' && args.includes('list')) return JSON.stringify([{ path: root }]);
    if (command === 'pnpm' && args.includes('pack')) await writeFile(join(args.at(-1)!, 'a.tgz'), 'a');
    if (command === 'tar' && args[0] === '-tzf') return 'package/package.json';
    if (command === 'tar' && args[0] === '-xOf') return JSON.stringify(manifest);
    return '';
  };
  await expect(prepareReleaseArtifacts(root, version, {
    run, signal: controller.signal, build: { executable: 'build', args: [] },
    async verifyArtifacts({ artifacts }) {
      if (scenario === 'changed bytes') await writeFile(artifacts[0]!.file, 'other');
      if (scenario === 'inventory') Object.assign(artifacts[0]!, { name: 'other' });
      if (scenario === 'rejection') throw new Error('rejection');
      if (scenario === 'cancelled') controller.abort(new Error('cancelled'));
    },
  })).rejects.toThrow(scenario === 'inventory' ? TypeError : scenario === 'changed bytes' ? 'archive changed' : scenario);
  await expect(readFile(join(root, '.release-artifacts', version, commit, 'release.json'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('refuses a retained producer mixed with a built-workspace batch before executing anything', async () => {
  const { root, release } = await fixture();
  await expect(prepareReleaseArtifacts(root, release.version, {
    build: { executable: 'never', args: [] },
    run: async () => { throw new Error('unexpected command'); },
    retainProducer: { policy: '1'.repeat(64), inputs: {}, verify: async () => {} },
    verifyArtifacts: async () => {},
  })).rejects.toThrow('verifyArtifacts');
});

it('rejects missing, skipped, duplicated, truncated and unrelated job results', async () => {
  const options = { repository: 'example/tools', id: 2, attempt: 4, jobs: ['test'] };
  const test = { name: 'test', conclusion: 'success', run_id: 2, run_attempt: 4 };
  const verify = (reply: unknown) => verifyReleaseJobs('.', options, async () => JSON.stringify(reply));
  await expect(verify({ jobs: [test], total_count: 1 })).resolves.toBeUndefined();
  for (const reply of [{ jobs: [] }, { jobs: [{ ...test, conclusion: 'skipped' }] }, { jobs: [test, test] },
    { jobs: [test], total_count: 101 }, { jobs: [{ ...test, run_id: 3 }] }, { jobs: [{ ...test, run_attempt: 3 }] }])
    await expect(verify(reply)).rejects.toThrow('required successful job');
  await expect(verifyReleaseJobs('.', { ...options, jobs: [] }, async () => '')).rejects.toThrow('Invalid CI job');
});
