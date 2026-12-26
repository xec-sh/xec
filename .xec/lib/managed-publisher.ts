import type { ReleaseCommand, PreparedRelease } from '@xec-sh/ops/release';

import { join, dirname } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { createRequire } from 'node:module';
import { rm, mkdtemp, writeFile } from 'node:fs/promises';
import { releaseCommand, verifyReleaseArtifact } from '@xec-sh/ops/release';

export const privateRegistry = 'https://registry.omnitron.dev/';
const scope = '--@xec-sh:registry=' + privateRegistry;

// Use the installed controller, never a repository shim. Only the publisher
// login runs with the controller credential. Never attach its output or the
// npm profile error to diagnostics.
async function publisherSession(): Promise<string> {
  if (process.env['GITHUB_ACTIONS'] || process.env['CI'] || process.platform === 'win32')
    throw new Error('Managed publication requires the local operator');
  const launcher = join(homedir(), '.omnitron/runtime/bin/omnitron');
  const npm = join(dirname(process.execPath), '../lib/node_modules/npm');
  const profile = createRequire(join(npm, 'package.json'))('npm-profile');
  const password = await releaseCommand(homedir(), launcher, ['secret', 'get', 'OMNITRON_REGISTRY_PUBLISHER'], {
    timeoutMs: 120_000,
  }).catch(() => { throw new Error('The managed registry publisher is unavailable'); });
  if (!password || /[\r\n]/.test(password)) throw new Error('Invalid publisher account');
  const response = await profile.loginCouch('publisher', password, {
    registry: privateRegistry, cache: false, retry: { retries: 0 }, timeout: 30_000,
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
      return await run(root, command, args, {
        ...options, env: { npm_config_userconfig: config, NPM_CONFIG_USERCONFIG: config },
        redact: [...(options?.redact ?? []), token],
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };
}
