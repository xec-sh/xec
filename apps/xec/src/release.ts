import type { Command } from 'commander';
import type { PreparedRelease, ShipReleaseOptions, PrepareReleaseOptions } from '@xec-sh/ops/release';

import { resolve } from 'node:path';
import {
  releaseTag, planRelease, shipRelease, releaseNotes, releaseCommand, registryAddress, pushReleaseRefs,
  ensureReleaseTag, omnitronRegistry, assertReleaseHead, acquireReleaseLock, loadPreparedRelease,
  commitReleaseVersion, assertReleaseNotesBase, assertCleanReleaseTree, publishPreparedRelease, verifyPublishedRelease,
  discoverReleasePackages, prepareReleaseArtifacts, omnitronRegistryCommand,
} from '@xec-sh/ops/release';

export interface WorkspaceReleaseOptions {
  root: string;
  scope: string;
  repository: string;
  requiredCI: NonNullable<ShipReleaseOptions['requiredCI']>;
  /** Default: npm. The Omnitron registry requires explicit managed publication. */
  registry?: string;
  /** Default: build all public packages in dependency order. */
  build?: PrepareReleaseOptions['build'];
  verifyArtifact?: PrepareReleaseOptions['verifyArtifact'];
  /** Run one cross-package compatibility check after individual archive checks. */
  verifyArtifacts?: PrepareReleaseOptions['verifyArtifacts'];
  /** Refuse an incomplete inventory before changing package versions. */
  requiredPackages?: readonly string[];
}

interface Flags {
  listPackages?: boolean;
  prepare?: boolean;
  push?: boolean;
  ship?: boolean;
  resume?: boolean;
  githubOnly?: boolean;
  managedRegistry?: boolean;
  offline?: boolean;
  notesFrom?: string;
  workspace?: string;
  dryRun?: boolean;
  yes?: boolean;
}

function operation(flags: Flags) {
  const stages = [flags.prepare, flags.push, flags.ship, flags.resume, flags.githubOnly].filter(Boolean);
  if (stages.length > 1 || (flags.listPackages && stages.length)) throw new Error('Select only one release operation');
  if (flags.listPackages) return 'list';
  if (!stages.length && !flags.dryRun) throw new Error('Choose --prepare, --push, --ship or --github-only');
  if (flags.ship || flags.resume) return 'ship';
  if (flags.githubOnly) return 'github-only';
  return flags.push ? 'push' : 'prepare';
}

async function deliver(root: string, options: WorkspaceReleaseOptions, batch: PreparedRelease,
  registry: string, recover: boolean, from?: string) {
  const { version, commit, artifacts } = batch;
  const { repository, scope, requiredCI } = options;
  const transport = (readOnly: boolean) => registry === omnitronRegistry
    ? omnitronRegistryCommand(root, batch, { scope, readOnly })
    : releaseCommand;
  const notes = await releaseNotes(root, version, repository, { from });
  return shipRelease(root, {
    version, commit, artifacts, repository, notes, requiredCI: recover ? undefined : requiredCI,
    publish: async () => {
      if (recover) return;
      await publishPreparedRelease(root, version, {
        registry, run: transport(false), progress: console.log,
        ...(registry === omnitronRegistry ? { interactive: false } : {}),
      });
    },
    verifyRegistry: () => verifyPublishedRelease(root, batch, {
      registry, run: transport(true), progress: console.log,
    }),
  });
}

async function execute(options: WorkspaceReleaseOptions, version: string | undefined, flags: Flags) {
  const mode = operation(flags);
  if (!options.requiredCI?.workflow || !options.requiredCI.branch)
    throw new Error('A CI workflow and branch are required');
  const registry = registryAddress(options.registry);
  const managed = registry === omnitronRegistry;
  if (flags.workspace !== undefined && (mode !== 'github-only' || !flags.workspace.trim()))
    throw new Error('--workspace requires --github-only and a historical checkout');
  if (flags.offline && mode !== 'prepare') throw new Error('--offline applies only to preparation');
  if (flags.notesFrom !== undefined && mode !== 'ship' && mode !== 'github-only')
    throw new Error('--notes-from applies only to publication and recovery');
  if (!!flags.managedRegistry !== (mode === 'ship' && managed))
    throw new Error('--managed-registry is required only for Omnitron publication');
  if (flags.managedRegistry && (process.env['CI'] || process.env['GITHUB_ACTIONS'] || !/^\d+\.\d+\.\d+$/.test(version ?? '')))
    throw new Error('Managed publication requires a stable version outside CI');
  const root = resolve(flags.workspace ?? options.root);
  if (mode === 'list') {
    console.log(JSON.stringify(await discoverReleasePackages(root), null, 2));
    return;
  }
  if (!version) throw new Error('Specify an exact release version');
  releaseTag(version);
  const plan = await planRelease(root, version);
  const { packages, commit, blockers } = plan;
  if (!/^@[a-z0-9][a-z0-9._-]*$/.test(options.scope) || packages.some(p => !p.name.startsWith(options.scope + '/')))
    throw new Error('Unexpected public workspace outside the release scope');
  for (const name of options.requiredPackages ?? [])
    if (!packages.some(p => p.name === name)) throw new Error('Missing required package: ' + name);
  if (flags.notesFrom !== undefined) await assertReleaseNotesBase(root, flags.notesFrom, commit);
  console.log(JSON.stringify({
    ...plan, mode, registry, repository: options.repository, requiredCI: options.requiredCI,
    notesFrom: flags.notesFrom ?? null, push: mode === 'push', npm: mode === 'ship',
    github: mode === 'ship' || mode === 'github-only', remoteState: 'not checked by dry-run',
  }, null, 2));
  if (blockers.length) throw new Error(blockers.join('\n'));
  if (flags.dryRun) return;
  if (!flags.yes) throw new Error('Review --dry-run, then confirm with --yes');

  const unlock = await acquireReleaseLock(root);
  try {
    await assertCleanReleaseTree(root);
    if (await releaseCommand(root, 'git', ['rev-parse', 'HEAD']) !== commit)
      throw new Error('Source changed after the release plan');
    const tagged = await assertReleaseHead(root, version);
    if (mode === 'prepare') {
      await commitReleaseVersion(root, version);
      // pnpm validates installed workspace versions before invoking the next command.
      await releaseCommand(root, 'pnpm', ['install', '--frozen-lockfile', '--ignore-scripts',
        ...(flags.offline ? ['--offline'] : [])], { timeoutMs: 600000 });
      await assertCleanReleaseTree(root);
      await prepareReleaseArtifacts(root, version, {
        build: options.build ?? { executable: 'pnpm', args: ['--recursive',
          ...packages.flatMap(pkg => ['--filter', pkg.name]), 'run', 'build'] },
        verifyArtifact: options.verifyArtifact, verifyArtifacts: options.verifyArtifacts,
        offline: flags.offline, progress: console.log,
      });
      await ensureReleaseTag(root, version);
      return;
    }
    if (!tagged) throw new Error('A tagged release checkout is required');
    const batch = await loadPreparedRelease(root, version);
    if (batch.commit !== commit || batch.artifacts.length !== packages.length ||
        packages.some(pkg => pkg.version !== version || !batch.artifacts.some(file => file.name === pkg.name)))
      throw new Error('Sealed inventory differs from the reviewed source');
    if (mode === 'push') {
      if (await releaseCommand(root, 'git', ['branch', '--show-current']) !== options.requiredCI.branch)
        throw new Error('Expected the CI release branch');
      await pushReleaseRefs(root, version);
      return;
    }
    console.log(JSON.stringify(await deliver(root, options, batch, registry, mode === 'github-only', flags.notesFrom)));
  } finally {
    await unlock();
  }
}

/** Register the same staged release command in any pnpm workspace. */
export function workspaceRelease(options: WorkspaceReleaseOptions): (program: Command) => void {
  return program => {
    program.command('release [version]')
      .description('Prepare, push and ship a verified workspace release')
      .option('--list-packages', 'List public workspaces in dependency order')
      .option('--prepare', 'Commit versions, build and verify archives, then create the local tag')
      .option('--push', 'Push the branch and exact tag atomically for CI')
      .option('--ship', 'After CI, reconcile the registry and GitHub release')
      .option('--resume', 'Retry --ship from the same sealed release')
      .option('--github-only', 'Recover GitHub after verifying every published archive')
      .option('--workspace <path>', 'Historical tagged checkout for --github-only')
      .option('--notes-from <sha>', 'Commit of a verified prior release')
      .option('--offline', 'Install build dependencies from the local pnpm store')
      .option('--managed-registry', 'Use the local publisher for the configured Omnitron registry')
      .option('-d, --dry-run', 'Inspect the local plan without writes')
      .option('-y, --yes', 'Confirm the reviewed operation')
      .allowExcessArguments(false)
      .action((version: string | undefined, flags: Flags) => execute(options, version, flags));
  };
}
