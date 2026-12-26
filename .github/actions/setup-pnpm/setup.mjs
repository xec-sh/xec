// This runs before dependency installation, including in a Docker build.
import { EOL } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { rm, mkdir, access, mkdtemp, readFile, writeFile, appendFile } from 'node:fs/promises';

const registry = 'https://registry.omnitron.dev/';
const auth = /^(?:OMNITRON_REGISTRY_.*(?:TOKEN|PASSWORD)|NODE_AUTH_TOKEN|NPM_TOKEN|NPM_AUTH_TOKEN|(?:NPM|PNPM)_CONFIG_(?:.*:)?(?:_?AUTH(?:_?TOKEN)?|_?PASSWORD|TOKEN))$/i;
if (Object.keys(process.env).some(key => auth.test(key) && process.env[key])) {
  throw new Error('The public registry bootstrap requires a credential-free environment');
}

async function managerArchive() {
  const { packageManager } = JSON.parse(await readFile('package.json', 'utf8'));
  const version = typeof packageManager === 'string' && /^pnpm@(\d+\.\d+\.\d+)$/.exec(packageManager)?.[1];
  if (!version) throw new Error('Expected an exact pnpm version');
  // Only the manager document is authoritative. Snapshots repeat the package names.
  const [manager] = (await readFile('pnpm-lock.yaml', 'utf8')).replaceAll('\r\n', '\n').split('\n---\n');
  const [importers, packages, duplicate] = manager.split('\npackages:\n');
  const pin = '\n    packageManagerDependencies:\n      pnpm:\n        specifier: ' + version +
    '\n        version: ' + version + '\n';
  if (!packages || duplicate !== undefined || !importers.includes(pin) ||
      importers.split('\n    packageManagerDependencies:').length !== 2)
    throw new Error('Package manager lock mismatch');
  const base = 'exe.' + process.platform + '-' + process.arch;
  const name = '@pnpm/' + base;
  const id = name + '@' + version;
  const [archives] = packages.split('\nsnapshots:\n');
  const entries = ('\n' + archives).split("\n  '" + id + "':");
  const integrity = /^\n    resolution: \{integrity: (sha512-[A-Za-z0-9+/]{86}==)\}\n/.exec(entries[1] ?? '')?.[1];
  if (entries.length !== 2 || !integrity) throw new Error('Expected one lock integrity for ' + id);
  const response = await fetch(registry + name + '/-/' + base + '-' + version + '.tgz', {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error('Package manager download failed: ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if ('sha512-' + createHash('sha512').update(bytes).digest('base64') !== integrity)
    throw new Error('Manager integrity mismatch');
  return { version, bytes };
}

async function provision(location, version, bytes) {
  const bin = join(location, 'bin');
  const executable = process.platform === 'win32' ? 'pnpm.exe' : 'pnpm';
  const settings = {
    PNPM_CONFIG_HOME: location,
    NPM_CONFIG_USERCONFIG: join(location, 'public.npmrc'),
    NPM_CONFIG_GLOBALCONFIG: join(location, 'global.npmrc'),
    NPM_CONFIG_REGISTRY: registry,
  };
  const create = { flag: 'wx', mode: 0o600 };
  await writeFile(settings.NPM_CONFIG_USERCONFIG, 'registry=' + registry + '\n', create);
  await writeFile(settings.NPM_CONFIG_GLOBALCONFIG, '', create);
  await mkdir(bin, { mode: 0o700 });
  const archive = join(location, 'pnpm.tgz');
  await writeFile(archive, bytes, create);
  execFileSync('tar', ['-xzf', 'pnpm.tgz', '-C', 'bin', '--strip-components=1', 'package/' + executable],
    { cwd: location, timeout: 30000 });
  await rm(archive);
  const actual = execFileSync(join(bin, executable), ['--version'], {
    cwd: location, env: { ...process.env, ...settings }, encoding: 'utf8', timeout: 30000,
  });
  if (actual.trim() !== version) throw new Error('Package manager version mismatch');
  return { bin, settings };
}

const { RUNNER_TEMP, GITHUB_PATH, GITHUB_ENV, XEC_NODE_GYP = 'false' } = process.env;
const docker = process.argv[2] === '--docker';
if (process.argv.length !== (docker ? 3 : 2)) throw new Error('Expected no arguments or --docker');
if (!docker && (!RUNNER_TEMP || !GITHUB_PATH || !GITHUB_ENV)) throw new Error('Expected a GitHub Actions runner');
if (!['true', 'false'].includes(XEC_NODE_GYP)) throw new Error('Expected node-gyp to be true or false');
const { version, bytes } = await managerArchive();
const location = docker ? '/opt/manager' : await mkdtemp(join(RUNNER_TEMP, 'pnpm-manager-'));
if (docker) await mkdir(location, { mode: 0o700 });
try {
  const { bin, settings } = await provision(location, version, bytes);
  if (!docker) {
    const paths = [bin];
    if (process.platform === 'linux' && XEC_NODE_GYP === 'true') {
      const nodeRoot = dirname(dirname(process.execPath));
      const gypBin = join(nodeRoot, 'lib/node_modules/npm/bin/node-gyp-bin');
      await access(join(nodeRoot, 'include/node/node.h'));
      execFileSync(join(gypBin, 'node-gyp'), ['--version'], { timeout: 10000 });
      paths.push(gypBin);
      settings.npm_config_nodedir = nodeRoot;
    }
    await appendFile(GITHUB_PATH, paths.join(EOL) + EOL);
    await appendFile(GITHUB_ENV, Object.entries(settings).map(([key, value]) => key + '=' + value + EOL).join(''));
  }
} catch (error) {
  await rm(location, { recursive: true, force: true });
  throw error;
}
