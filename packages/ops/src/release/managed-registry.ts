import type { ReleaseCommand } from './command.js';
import type { PreparedRelease, ReleaseArtifact } from './artifacts.js';

import { pathToFileURL } from 'node:url';
import { tmpdir, userInfo } from 'node:os';
import { createRequire } from 'node:module';
import { join, dirname, resolve, basename } from 'node:path';
import { rm, lstat, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';

import { distributionTag, validPackageName } from './packages.js';
import { releaseCommand, ReleaseCommandError } from './command.js';
import { assertReleaseHead, assertCleanReleaseTree } from './git.js';
import { artifactIntegrity, validatePackedPackage, verifyReleaseArtifact } from './artifacts.js';

export const omnitronRegistry = 'https://registry.omnitron.dev/';
export interface OmnitronRegistryOptions {
  /** An npm scope, including its leading @. */
  scope: string;
  /** Allow anonymous verification only. No controller or publisher access. */
  readOnly?: boolean;
}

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

async function publisherSession(cli: string): Promise<string> {
  const require = createRequire(cli);
  const profile = await realpath(require.resolve('npm-profile'));
  if (!profile.startsWith(join(dirname(dirname(cli)), 'node_modules/npm-profile') + '/'))
    throw new Error('Unexpected npm client');
  const { loginCouch } = require(profile) as {
    loginCouch(account: string, password: string, options: Record<string, unknown>): Promise<{ token?: unknown }>;
  };
  const { token } = await loginCouch('publisher', await controllerPassword(), {
    registry: omnitronRegistry, cache: false, retry: { retries: 0 }, timeout: 30_000, redirect: 'error',
  });
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~+/=-]{24,8192}$/.test(token)) throw new Error('Invalid publisher session');
  const who = await fetch(omnitronRegistry + '-/whoami', {
    headers: { authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(16_000),
  });
  const identity: unknown = who.ok && await who.json();
  if (!identity || typeof identity !== 'object' || !('username' in identity) || identity.username !== 'publisher')
    throw new Error('Unexpected registry identity');
  return token;
}

function matches(args: readonly string[], expected: readonly string[]): boolean {
  return args.length === expected.length && expected.every((value, index) => value === args[index]);
}

// Keep publishConfig from changing the destination, auth, lifecycle or channel.
// Access is always supplied explicitly by the trusted command.
function assertPublishConfig(value: unknown): void {
  if (value === undefined) return;
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => key !== 'access' && key !== 'registry') ||
      ('registry' in value && value.registry !== omnitronRegistry) ||
      ('access' in value && value.access !== 'public' && value.access !== 'restricted'))
    throw new Error('Unsafe registry publishConfig');
}

/** Operate under the caller's release lock, on the sealed batch selected by
 * shipRelease. Do not let a caller-supplied runner, environment or event sink
 * observe the publisher. Registry reads always run in an empty npm home. */
export function omnitronRegistryCommand(
  root: string, batch: PreparedRelease, { scope, readOnly = false }: OmnitronRegistryOptions,
): ReleaseCommand {
  const { version, commit } = batch;
  const tag = distributionTag(version);
  if (batch.schema !== 1 || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) || /^0+$/.test(commit) ||
      typeof scope !== 'string' || !/^@[a-z0-9][a-z0-9._-]*$/.test(scope) || typeof readOnly !== 'boolean' ||
      !Array.isArray(batch.artifacts) || !batch.artifacts.length)
    throw new Error('Invalid managed registry scope or release');
  const directory = join(root, '.release-artifacts', version, commit);
  const registry = ['--registry', omnitronRegistry, '--' + scope + ':registry=' + omnitronRegistry];
  const names = new Map<string, ReleaseArtifact>();
  const files = new Map<string, ReleaseArtifact>();
  for (const pkg of batch.artifacts) {
    const { name, file, integrity } = pkg;
    if (typeof name !== 'string' || !validPackageName.test(name) || !name.startsWith(scope + '/') ||
        pkg.version !== version || names.has(name) || files.has(file) || typeof file !== 'string' ||
        file !== join(directory, basename(file)) || !/^[A-Za-z0-9_.%-]+\.tgz$/.test(basename(file)) ||
        typeof integrity !== 'string' || !/^sha512-[A-Za-z0-9+/]{85}[AQgw]==$/.test(integrity))
      throw new Error('Unbound or duplicate managed registry artifact');
    const archive = { name, version, file, integrity };
    names.set(name, archive);
    files.set(file, archive);
  }

  async function admitRead(args: string[]): Promise<void> {
    const target = args[1] ?? '';
    const pkg = names.get(target.slice(0, target.lastIndexOf('@')));
    if (!pkg) throw new Error('Unbound registry read');
    const spec = pkg.name + '@' + version;
    if (matches(args, ['view', spec, '--json', '--prefer-online', ...registry]) ||
        matches(args, ['view', pkg.name + '@' + tag, 'dist-tags', '--json', '--prefer-online', ...registry])) return;
    const dest = args[6];
    if (!dest || dirname(dest) !== tmpdir() || !/^xec-registry-check-[a-zA-Z0-9]{6}$/.test(basename(dest)) ||
        !matches(args, ['pack', spec, '--json', '--ignore-scripts', '--prefer-online',
          '--pack-destination', dest, '--cache', join(dest, 'cache'), ...registry]))
      throw new Error('Unexpected registry read');
    const stat = await lstat(dest);
    if (!stat.isDirectory() || (process.platform !== 'win32' && ((stat.mode & 0o077) || stat.uid !== process.getuid?.())))
      throw new Error('Unsafe registry verification directory');
  }

  async function assertSource(): Promise<void> {
    await assertCleanReleaseTree(root);
    if (!await assertReleaseHead(root, version) || await releaseCommand(root, 'git', ['rev-parse', 'HEAD']) !== commit)
      throw new Error('Managed release source changed');
  }

  let session: Promise<string> | undefined;
  return async (cwd, executable, input, options) => {
    if (executable !== 'npm') return await releaseCommand(cwd, executable, input, options);
    const args = [...input];
    if (resolve(cwd) !== resolve(root) || options?.interactive || options?.onEvent || options?.env ||
        process.env['NODE_TLS_REJECT_UNAUTHORIZED'] === '0') throw new Error('Unexpected managed registry options');
    const archive = args[0] === 'publish' ? files.get(args[1] ?? '') : undefined;
    if (args[0] === 'publish') {
      if (readOnly || tag !== 'latest' || !archive || process.env['GITHUB_ACTIONS'] || process.env['CI'] ||
          process.platform === 'win32' || !['public', 'restricted'].some(access => matches(args,
            ['publish', archive.file, '--json', '--ignore-scripts', '--access', access, '--tag', tag, ...registry])))
        throw new Error('Unbound managed registry upload');
    } else await admitRead(args);
    const cli = await realpath(join(dirname(process.execPath),
      process.platform === 'win32' ? 'node_modules/npm/bin/npm-cli.js' : 'npm'));
    if (cli !== join(dirname(dirname(cli)), 'bin/npm-cli.js')) throw new Error('Expected npm beside Node');
    const home = await mkdtemp(join(tmpdir(), 'xec-registry-'));
    const config = join(home, 'registry.ini');
    const env = {
      HOME: home, TMPDIR: home, npm_config_globalconfig: join(home, 'global.ini'),
      npm_config_userconfig: config, NPM_CONFIG_USERCONFIG: config, npm_config_ignore_scripts: 'true',
      npm_config_logs_max: '0', npm_config_fetch_retries: '0', npm_config_update_notifier: 'false',
    };
    const isolated = { env, envMode: 'replace' as const, timeoutMs: 120_000, signal: options?.signal };
    try {
      if (!archive) return await releaseCommand(home, process.execPath, [cli, ...args], isolated);
      // Never hand npm the caller's path. Validate the exact copy before login.
      if (await realpath(archive.file) !== archive.file) throw new Error('Unsafe managed archive path');
      const bytes = await readFile(archive.file);
      if (artifactIntegrity(bytes) !== archive.integrity) throw new Error('Managed release archive changed');
      const file = join(home, 'sealed.tgz');
      await writeFile(file, bytes, { flag: 'wx', mode: 0o400 });
      const manifest = await validatePackedPackage(home, file, archive,
        async (location, _bin, argv) => await releaseCommand(location, '/usr/bin/tar', argv, isolated));
      assertPublishConfig(manifest['publishConfig']);
      await assertSource();
      const token = await (session ??= publisherSession(cli).catch(() => {
        // No npm publish process has been started. Allow a fresh authenticated attempt.
        throw new ReleaseCommandError('npm', 1, '{"error":{"code":"ENEEDAUTH"}}', '');
      }));
      await assertSource();
      await verifyReleaseArtifact(archive);
      await verifyReleaseArtifact({ ...archive, file });
      await writeFile(config, 'registry=' + omnitronRegistry + '\n//registry.omnitron.dev/:_authToken=' + token + '\n',
        { mode: 0o600, flag: 'wx' });
      try {
        await releaseCommand(home, process.execPath, [cli, 'publish', file, '--json', '--ignore-scripts',
          '--access', 'restricted', '--tag', tag, ...registry], { ...isolated, redact: [token] });
        return '';
      } catch (error) {
        // Keep only the refusal and immutable conflict codes understood by the journal.
        let code: unknown;
        if (error instanceof ReleaseCommandError) {
          try { code = JSON.parse(error.stdout)?.error?.code; } catch { /* Untrusted npm output. */ }
        }
        if (typeof code === 'string' && ['E409', 'EPUBLISHCONFLICT', 'E401', 'E403', 'ENEEDAUTH', 'EOTP'].includes(code))
          throw new ReleaseCommandError('npm', 1, JSON.stringify({ error: { code } }), '');
        throw new ReleaseCommandError('npm', 1, '', 'Managed registry publication failed');
      }
    } finally { await rm(home, { recursive: true, force: true }); }
  };
}
