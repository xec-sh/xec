import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { test, afterEach } from 'node:test';
import { createRequire } from 'node:module';
import { workspaceRelease } from '@xec-sh/cli/release';
import { releaseCommand, omnitronRegistry } from '@xec-sh/ops/release';
import { rm, mkdir, access, mkdtemp, symlink, readFile, copyFile, realpath, writeFile } from 'node:fs/promises';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(join(root, 'package.json'));
const driverManifest = require.resolve('@xec-sh/cli/package.json');
const cli = join(dirname(driverManifest), 'bin/xec');
const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});
const invoke = (cwd, args) => releaseCommand(cwd, process.execPath, [cli, ...args], { timeoutMs: 120_000 });

test('repository automation resolves the explicitly pinned published driver and API', async () => {
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const driver = require('@xec-sh/cli/package.json');
  const fromDriver = createRequire(driverManifest);
  assert.equal(fromDriver('@xec-sh/ops/package.json').version, driver.version);
  for (const name of ['cli', 'ops', 'kit']) {
    const specifier = manifest.devDependencies[`@xec-sh/${name}`];
    const installed = require(`@xec-sh/${name}/package.json`);
    assert.equal(installed.version, driver.version);
    assert.equal(specifier, `npm:@xec-sh/${name}@${installed.version}`);
    assert.notEqual(await realpath(dirname(require.resolve(`@xec-sh/${name}/package.json`))),
      await realpath(join(root, name === 'cli' ? 'apps/xec' : `packages/${name}`)));
  }
  assert.equal(typeof workspaceRelease, 'function');
  assert.equal(omnitronRegistry, 'https://registry.omnitron.dev/');
  assert.equal((await invoke(root, ['--version'])).trim(), require('@xec-sh/cli/package.json').version);
});

test('published Xec discovers the release policy and real project tasks before a candidate build', async () => {
  const packages = JSON.parse(await invoke(root, ['release', '--list-packages']));
  assert.deepEqual(packages.map(pkg => pkg.name).sort(), [
    '@xec-sh/core', '@xec-sh/kit', '@xec-sh/testing', '@xec-sh/loader', '@xec-sh/ops', '@xec-sh/cli', '@xec-sh/ssh', '@xec-sh/linux-fs',
  ].sort());
  const tasks = await invoke(root, ['inspect', 'tasks']);
  for (const task of ['bootstrap', 'build:full', 'docs:check', 'check:ssh-security']) assert.ok(tasks.includes(task));
  const help = await invoke(root, ['release', '--help']);
  assert.match(help, /release.*\[version\]/);
  assert.match(help, /--notes-from <sha>/);
  for (const mode of ['--prepare', '--push', '--ship', '--resume', '--github-only', '--managed-registry'])
    assert.ok(help.includes(mode), mode);
  for (const flag of ['--skip-npm', '--skip-github', '--no-push', '--registry-only'])
    await assert.rejects(invoke(root, ['release', '1.0.0', '--dry-run', flag]), /unknown option/);
  await assert.rejects(invoke(root, ['release', '--preapre']), /unknown option.*--preapre/);
  await assert.rejects(invoke(root, ['release', '1.0.0', 'extra']), /too many arguments/);
  for (const flags of [
    ['--prepare', '--resume'], ['--prepare', '--github-only'], ['--resume', '--github-only'],
    ['--push', '--ship'], ['--list-packages', '--prepare'],
  ]) await assert.rejects(invoke(root, ['release', '1.0.0', ...flags]), /Select only one release operation/);
  for (const mode of ['--ship', '--resume']) {
    await assert.rejects(invoke(root, ['release', '1.0.0', mode, '--dry-run']), /--managed-registry is required/);
    await assert.rejects(invoke(root, ['release', '1.0.0', mode, '--workspace', root, '--dry-run']), /--workspace requires --github-only/);
  }
  await assert.rejects(invoke(root, ['release', '1.0.0', '--prepare', '--notes-from', 'HEAD']), /--notes-from applies only/);
  await assert.rejects(invoke(root, ['release', 'not-a-version', '--dry-run']), /invalid|Invalid|version/);
  for (const obsolete of ['scripts/release.ts', '.xec/lib/managed-publisher.ts'])
    await assert.rejects(access(join(root, obsolete)), { code: 'ENOENT' });
});

test('published Xec exposes strict native SSH operations without executing a guard during help', async () => {
  const help = await invoke(root, ['ssh', '--help']);
  for (const command of ['boundary', 'security']) assert.ok(help.includes(command));
  const security = await invoke(root, ['ssh', 'security', '--help']);
  assert.match(security, /--core-archive <file>/);
  assert.match(security, /--ssh-archive <file>/);
  assert.match(security, /--consumer <manager>/);
  await assert.rejects(invoke(root, ['ssh', 'prepare']), /unknown command/);
  await assert.rejects(invoke(root, ['ssh', 'security', '--consumer', 'other']), /invalid|Allowed choices/);
  await assert.rejects(invoke(root, ['ssh', 'security', '--arhcive', 'unused']), /unknown option/);
  await assert.rejects(invoke(root, ['ssh', 'guard', 'packages/core']), /unknown command/);
  const core = JSON.parse(await readFile(join(root, 'packages/core/package.json'), 'utf8'));
  assert.equal(core.scripts.prepack, undefined);
  assert.equal(core.bundledDependencies, undefined);
  assert.equal(core.dependencies['@xec-sh/ssh'], 'workspace:*');
});

test('published release API propagates archive rejection through the actual project command', { timeout: 120_000 }, async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'xec-published-recipe-'));
  directories.push(fixture);
  const version = '1.0.0-ci.0';
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  await mkdir(join(fixture, '.xec/commands'), { recursive: true });
  await mkdir(join(fixture, 'packages/core'), { recursive: true });
  await mkdir(join(fixture, 'packages/ssh'), { recursive: true });
  await mkdir(join(fixture, '.xec/lib'), { recursive: true });
  await copyFile(join(root, '.xec/commands/release.ts'), join(fixture, '.xec/commands/release.ts'));
  await copyFile(join(root, '.xec/lib/packaged-maps.ts'), join(fixture, '.xec/lib/packaged-maps.ts'));
  await copyFile(join(root, '.xec/lib/linux-fs-archive.ts'), join(fixture, '.xec/lib/linux-fs-archive.ts'));
  await writeFile(join(fixture, '.xec/config.yaml'), "version: '1.0'\ntasks: {}\n");
  await writeFile(join(fixture, '.gitignore'), 'node_modules/\n.release-artifacts/\n.xec/cache/\n.xec/.tmp/\n');
  await writeFile(join(fixture, 'package.json'), JSON.stringify({
    name: 'release-rejection-fixture', private: true, type: 'module', packageManager: manifest.packageManager,
  }));
  // Only the project command needs the installed driver. Keep links out of the
  // lockfile so the sealed source still installs after moving to a clean root.
  const scope = join(fixture, '.xec/node_modules/@xec-sh');
  await mkdir(scope, { recursive: true });
  for (const name of ['cli', 'ops']) {
    const location = dirname(require.resolve('@xec-sh/' + name + '/package.json'));
    await symlink(await realpath(location), join(scope, name), 'junction');
  }
  await writeFile(join(fixture, 'pnpm-workspace.yaml'), "packages:\n  - packages/*\n");
  await writeFile(join(fixture, 'packages/core/package.json'), JSON.stringify({
    name: '@xec-sh/core', version, type: 'module', main: 'dist/index.js', files: ['dist', 'src'],
    scripts: { build: 'node build.js' },
  }));
  await writeFile(join(fixture, 'packages/core/build.js'),
    `import { mkdir, writeFile } from 'node:fs/promises';
     await mkdir('dist');
     await writeFile('dist/index.js', 'export const fixture = true;\\n//# sourceMappingURL=index.js.map');
     await writeFile('dist/index.js.map', JSON.stringify({ version: 3, mappings: 'AAAA', sources: ['../src/index.ts'] }));
     await mkdir('src');
     await writeFile('src/index.ts', 'export const fixture = true;');`);
  await writeFile(join(fixture, 'packages/ssh/package.json'), JSON.stringify({
    name: '@xec-sh/ssh', version, type: 'module', main: 'dist/index.js', files: ['dist', 'src'],
    scripts: { build: 'node build.js' },
  }));
  await copyFile(join(fixture, 'packages/core/build.js'), join(fixture, 'packages/ssh/build.js'));
  await writeFile(join(fixture, '.xec/lib/ssh-security.js'),
    "import { stat } from 'node:fs/promises'; export async function checkSSHSecurity(_root, { coreArchive, sshArchive }) { if (coreArchive === sshArchive || !(await stat(coreArchive)).isFile() || !(await stat(sshArchive)).isFile()) throw new Error('Both exact archives must be supplied'); throw new Error('SYNTHETIC_ARCHIVE_REJECTED'); }");
  // Bootstrap the fixture explicitly; a clean runner need not cache its pinned manager metadata.
  // The release below still runs offline and must reject the exact prepared archives.
  await releaseCommand(fixture, 'pnpm', ['install', '--ignore-scripts'], { timeoutMs: 60_000 });
  for (const args of [
    ['init', '--initial-branch', 'main'], ['config', 'user.name', 'Release fixture'],
    ['config', 'user.email', 'release-fixture@example.invalid'], ['config', 'commit.gpgsign', 'false'], ['add', '--', '.'], ['commit', '-m', 'Synthetic rejection fixture'],
  ]) await releaseCommand(fixture, 'git', args);
  const before = await releaseCommand(fixture, 'git', ['rev-parse', 'HEAD']);
  const dryRun = async (...args) => JSON.parse(await invoke(fixture, ['release', version, '--dry-run', ...args]));
  const recovery = await dryRun('--github-only', '--workspace', fixture, '--notes-from', before);
  assert.equal(recovery.notesFrom, before);
  assert.equal(recovery.mode, 'github-only');
  assert.equal(recovery.push, false);
  assert.equal(recovery.npm, false);
  assert.equal(recovery.github, true);
  assert.equal(recovery.registry, omnitronRegistry);
  const localOnly = await dryRun('--prepare');
  assert.equal(localOnly.mode, 'prepare');
  assert.deepEqual(localOnly.requiredCI.jobs, [
    'unit', 'windows', 'linux-fs-consumer (ubuntu-24.04)', 'linux-fs-consumer (ubuntu-24.04-arm)',
  ]);
  assert.equal(localOnly.push, false);
  assert.equal(localOnly.npm, false);
  assert.equal(localOnly.github, false);
  const push = await dryRun('--push');
  assert.equal(push.mode, 'push');
  assert.equal(push.commit, before);
  assert.equal(push.push, true);
  assert.equal(push.npm, false);
  assert.equal(push.github, false);
  assert.equal(push.remoteState, 'not checked by dry-run');
  assert.deepEqual(push.packages.map(pkg => pkg.name), ['@xec-sh/core', '@xec-sh/ssh']);
  await assert.rejects(invoke(fixture, ['release', version, '--push']), /confirm with --yes/);
  await assert.rejects(dryRun('--github-only', '--notes-from', 'HEAD'), /full lowercase commit/);
  assert.equal(await releaseCommand(fixture, 'git', ['status', '--porcelain']), '');
  assert.equal(await releaseCommand(fixture, 'git', ['rev-parse', 'HEAD']), before);
  assert.equal(await releaseCommand(fixture, 'git', ['tag', '--list']), '');
  await assert.rejects(access(join(fixture, '.release-artifacts')), { code: 'ENOENT' });
  await assert.rejects(invoke(fixture, ['release', version, '--prepare', '--offline', '--yes']), /SYNTHETIC_ARCHIVE_REJECTED/);
  assert.equal(await releaseCommand(fixture, 'git', ['rev-parse', 'HEAD']), before);
  assert.equal(await releaseCommand(fixture, 'git', ['tag', '--list', `v${version}`]), '');
  await assert.rejects(access(join(fixture, '.release-artifacts', version, before, 'release.json')), { code: 'ENOENT' });
  await assert.rejects(access(join(fixture, '.release-artifacts/running')), { code: 'ENOENT' });
});

test('pnpm packs the four Linux helpers as executable from non-executable files', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pack-modes-'));
  directories.push(cwd);
  const manifest = require('./packages/linux-fs/package.json');
  const { executableFiles, ...config } = manifest.publishConfig;
  await copyFile(join(root, '.pnpmfile.mjs'), join(cwd, '.pnpmfile.mjs'));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({
    ...manifest, packageManager: require('./package.json').packageManager, scripts: { prepack: 'exit 1' },
  }));
  await mkdir(join(cwd, 'dist'));
  for (const name of executableFiles) await writeFile(join(cwd, name), 'fixture', { mode: 0o644 });
  await releaseCommand(cwd, 'pnpm', ['--config.ignore-scripts=true', 'pack', '--json']);
  const file = 'xec-sh-linux-fs-' + manifest.version + '.tgz';
  for (const name of executableFiles) {
    const mode = await releaseCommand(cwd, 'tar', ['-tvf', file, 'package/' + name.slice(2)]);
    assert.match(mode, /^-rwxr-xr-x[ +@]/);
  }
  const packed = JSON.parse(await releaseCommand(cwd, 'tar', ['-xOf', file, 'package/package.json']));
  assert.deepEqual(packed.publishConfig, config);
});
