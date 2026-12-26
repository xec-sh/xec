import type { ReleaseCommand, PreparedRelease } from '@xec-sh/ops/release';

import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { tmpdir, userInfo } from 'node:os';
import { createRequire } from 'node:module';
import { rm, lstat, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { releaseCommand, verifyReleaseArtifact } from '@xec-sh/ops/release';

export const privateRegistry = 'https://registry.omnitron.dev/';
const scope = '--@xec-sh:registry=' + privateRegistry;

interface ControllerClient {
  service(name: 'OmnitronSecrets'): Promise<{
    get(options: { key: 'OMNITRON_REGISTRY_PUBLISHER' }): Promise<{ value?: unknown }>;
  }>;
  disconnect(): Promise<void>;
}

async function owned(file: string, directory = false): Promise<void> {
  const stat = await lstat(file);
  if ((directory ? !stat.isDirectory() : !stat.isFile()) || stat.uid !== process.getuid?.() ||
      (stat.mode & 0o022) || await realpath(file) !== file)
    throw new Error('Unsafe installed controller path');
}

// Use the installed launcher's read-only selection and the same admitted client
// as Omnitron. The secret CLI can fall back to files when its daemon is offline.
async function controllerPassword(): Promise<string> {
  const user = userInfo().homedir;
  const home = join(user, '.omnitron');
  const socket = join(home, 'daemon.sock');
  const runtime = join(home, 'runtime');
  const launcher = join(runtime, 'bin/omnitron');
  if ((process.env['OMNITRON_HOME'] !== undefined && process.env['OMNITRON_HOME'] !== home) ||
      (process.env['OMNITRON_SOCKET'] !== undefined && process.env['OMNITRON_SOCKET'] !== socket))
    throw new Error('Unexpected controller endpoint');
  await owned(home, true);
  await owned(launcher);
  const selection = JSON.parse(await releaseCommand(user, launcher, ['--json', 'backend', 'installation'], {
    envMode: 'replace', env: { HOME: user, OMNITRON_HOME: home, PATH: '/usr/bin:/bin' }, timeoutMs: 30_000
  })) as { ok?: boolean; data?: { directory?: string; activation?: unknown; selection?: { current?: unknown } } };
  const id = selection.data?.selection?.current;
  if (selection.ok !== true || selection.data?.directory !== runtime || selection.data.activation !== null ||
      typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))
    throw new Error('No stable controller selection');
  const release = join(runtime, 'releases', id);
  const dist = join(release, 'packages/0/dist');
  const verifier = join(dist, 'shared/runtime-artifact.js');
  const selector = join(dist, 'daemon/runtime-installation.js');
  const entry = join(dist, 'daemon/daemon-client.js');
  await owned(release, true);
  for (const file of [verifier, selector, entry]) await owned(file);
  const { verifyRuntimeArtifact } = await import(pathToFileURL(verifier).href) as {
    verifyRuntimeArtifact: (root: string, hash: string) => Promise<{ sha256: string }>
  };
  const manifest = await verifyRuntimeArtifact(release, id);
  if (manifest.sha256 !== id) throw new Error('Controller hash mismatch');
  const { selectedControlClient } = await import(pathToFileURL(selector).href) as {
    selectedControlClient: (home: string, purpose: 'control') => Promise<{
      runtimeHash: string; cliEntry: string; execPath: string
    } | null>
  };
  const { createDaemonClient } = await import(pathToFileURL(entry).href) as {
    createDaemonClient: (socket: string, requestTimeout: number, connectTimeout: number) => ControllerClient
  };
  const selected = await selectedControlClient(home, 'control');
  if (selected?.runtimeHash !== id || selected.execPath !== join(release, 'node') ||
      selected.cliEntry !== join(dist, 'cli/omnitron.js'))
    throw new Error('Controller selection changed');
  const endpoint = await lstat(socket);
  if (!endpoint.isSocket() || endpoint.uid !== process.getuid?.()) throw new Error('Invalid controller socket');
  const client: ControllerClient = createDaemonClient(socket, 240_000, 30_000);
  try {
    const secrets = await client.service('OmnitronSecrets');
    const { value } = await secrets.get({ key: 'OMNITRON_REGISTRY_PUBLISHER' });
    if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) throw new Error('Missing account');
    return value;
  } finally {
    await client.disconnect();
  }
}

// Use the installed controller, never a repository shim. Only the publisher
// login runs with the controller credential. Never attach its output or the
// npm profile error to diagnostics.
async function publisherSession(): Promise<string> {
  if (process.env['GITHUB_ACTIONS'] || process.env['CI'] || process.platform === 'win32')
    throw new Error('Managed publication requires the local operator');
  const npm = join(dirname(process.execPath), '../lib/node_modules/npm');
  const profile = createRequire(join(npm, 'package.json'))('npm-profile');
  const password = await controllerPassword().catch(() => { throw new Error('The managed registry publisher is unavailable'); });
  const response = await profile.loginCouch('publisher', password, {
    registry: privateRegistry, cache: false, retry: { retries: 0 }, timeout: 30_000, redirect: 'error',
  }).catch(() => { throw new Error('Publisher login failed'); });
  const token: unknown = response?.token;
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~+/=-]{24,8192}$/.test(token))
    throw new Error('Invalid publisher session');
  const who = await fetch(privateRegistry + '-/whoami', {
    headers: { authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(16000),
  });
  if (!who.ok || (await who.json()).username !== 'publisher') throw new Error('Unexpected registry identity');
  return token;
}

/** Bind the publisher to non-interactive uploads from the sealed local release.
 * Registry reads, builds, Git and archive verification keep their original profile. */
export function managedUploads(
  root: string,
  batch: PreparedRelease,
  run: ReleaseCommand,
  acquire = publisherSession,
  operatorRoot = root,
): ReleaseCommand {
  if (!batch.artifacts.length || batch.artifacts.some(pkg =>
    !/^@xec-sh\/[a-z0-9][a-z0-9-]*$/.test(pkg.name) || pkg.version !== batch.version))
    throw new Error('Unsupported managed release scope');
  let session: Promise<string> | undefined;
  return async (cwd, command, args, options) => {
    if (command !== 'npm' || args[0] !== 'publish') return run(cwd, command, args, options);
    const archive = batch.artifacts.find(pkg => pkg.file === args[1]);
    const expected = ['publish', archive?.file, '--json', '--ignore-scripts', '--access', 'restricted', '--tag',
      'latest', '--registry', privateRegistry, scope];
    if (cwd !== root || options?.interactive || !archive || args.length !== expected.length ||
        expected.some((value, index) => args[index] !== value))
      throw new Error('Unbound managed registry upload');
    await verifyReleaseArtifact(archive);
    const token = await (session ??= acquire());
    const directory = await mkdtemp(join(tmpdir(), 'xec-publisher-'));
    const config = join(directory, 'publisher.npmrc');
    try {
      await writeFile(config, 'registry=' + privateRegistry + '\n//registry.omnitron.dev/:_authToken=' + token + '\n',
        { mode: 0o600, flag: 'wx' });
      await verifyReleaseArtifact(archive);
      return await run(operatorRoot, command, args, {
        ...options, env: { npm_config_userconfig: config, NPM_CONFIG_USERCONFIG: config },
        redact: [...(options?.redact ?? []), token],
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };
}

// A newer driver may finish a tagged release after the original one failed.
// Both checkouts must use the same physical seal, journal and release lock.
// Only the operator's checkout can supply npm configuration during a PUT.
export async function verifyManagedSource(operator: string, source: string, version: string, run = releaseCommand): Promise<void> {
  const reference = 'refs/tags/v' + version;
  const origin = await run(operator, 'git', ['remote', 'get-url', 'origin']);
  if (!['https://github.com/xec-sh/xec.git', 'git@github.com:xec-sh/xec.git'].includes(origin) ||
      await run(source, 'git', ['remote', 'get-url', 'origin']) !== origin)
    throw new Error('Unexpected managed publication origin');
  const object = await run(operator, 'git', ['rev-parse', reference]);
  if (!/^[0-9a-f]{40}$/.test(object) || await run(source, 'git', ['rev-parse', reference]) !== object ||
      await run(operator, 'git', ['rev-parse', reference + '^{commit}']) !== await run(source, 'git', ['rev-parse', 'HEAD']))
    throw new Error('Managed publication requires the original release tag');
  // Windows can expand the short name of a parent directory during realpath.
  const directory = join(await realpath(operator), '.release-artifacts');
  if (!(await lstat(directory)).isDirectory() || await realpath(join(source, '.release-artifacts')) !== await realpath(directory))
    throw new Error('Managed publication requires the original release directory');
}
