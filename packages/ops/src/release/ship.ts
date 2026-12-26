import type { ReleaseCommand } from './command.js';

import { releaseCommand } from './command.js';
import { createGithubRelease } from './github.js';
import { verifyRemoteReleaseTag } from './git.js';
import { releaseTag, distributionTag, validPackageName } from './packages.js';

export interface ShipReleaseOptions {
  version: string;
  commit: string;
  repository: string;
  notes: string;
  /** For push-based CI, require the latest run on the selected branch and commit. */
  requiredCI?: { workflow: string; branch: string };
  /** Complete, accepted inventory from the project's immutable producer. */
  artifacts: readonly { name: string; version: string; integrity: string }[];
  /** Reconcile existing publications. A no-op is allowed for GitHub recovery. */
  publish: () => Promise<unknown>;
  /** Independently verify the whole inventory against the registry or throw. */
  verifyRegistry: () => Promise<void>;
  run?: ReleaseCommand;
}

export interface ShippedRelease {
  version: string;
  commit: string;
  sources: ['registry', 'github'];
  packages: number;
  url: string;
}

function inventory(artifacts: ShipReleaseOptions['artifacts'], version: string): string {
  if (!Array.isArray(artifacts) || !artifacts.length) throw new Error('Missing release inventory');
  const names = new Set<string>();
  const entries: string[][] = [];
  for (const item of artifacts) {
    if (!item || typeof item.name !== 'string' || !validPackageName.test(item.name) || names.has(item.name)
        || item.version !== version || typeof item.integrity !== 'string'
        || !/^sha512-[A-Za-z0-9+/]{85}[AQgw]==$/.test(item.integrity))
      throw new Error('Invalid or duplicate release artifact. Expected unique names, exact versions and canonical SHA-512 integrity');
    names.add(item.name);
    entries.push([item.name, item.version, item.integrity]);
  }
  return JSON.stringify(entries);
}

const normalize = (text: string) => text.replace(/\r\n/g, '\n');
const objectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** Run under the project's release lock, after the exact tag has been pushed.
 * Resume with the same source and archives. Never roll back a published side. */
export async function shipRelease(root: string, options: ShipReleaseOptions): Promise<ShippedRelease> {
  const { version, commit, repository, notes, publish, verifyRegistry, run = releaseCommand } = options;
  const tag = releaseTag(version);
  if (typeof commit !== 'string' || !objectId.test(commit) || /^0+$/.test(commit))
    throw new Error('Release source must be a full lowercase commit ID');
  if (typeof repository !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repository)
      || /\/\.{1,2}$/.test(repository)) throw new Error('Invalid GitHub repository');
  if (typeof notes !== 'string' || !notes.trim() || notes.includes('\0') || Buffer.byteLength(notes, 'utf8') > 125_000)
    throw new Error('Expected non-empty GitHub notes within the 125000-byte limit');
  if (typeof publish !== 'function' || typeof verifyRegistry !== 'function') throw new Error('Registry publication and verification are required');
  const ci = options.requiredCI;
  if (ci !== undefined && (!ci || typeof ci.workflow !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*\.ya?ml$/.test(ci.workflow)
      || typeof ci.branch !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(ci.branch) || ci.branch.includes('..')))
    throw new Error('Invalid CI workflow or branch');
  const expected = inventory(options.artifacts, version);
  const count = options.artifacts.length;
  const repoUrl = `https://github.com/${repository}`;
  const url = `${repoUrl}/releases/tag/${tag}`;
  const prerelease = distributionTag(version) !== 'latest';

  function assertInventory(): void {
    if (inventory(options.artifacts, version) !== expected) throw new Error('Release inventory changed during publication');
  }

  async function readGithub<T>(args: string[]): Promise<T> {
    const output = await run(root, 'gh', args);
    try { return JSON.parse(output) as T; }
    catch (error) { throw new Error(`Invalid GitHub response for ${repository} ${tag}`, { cause: error }); }
  }

  async function verifySource(pinned?: string): Promise<string> {
    assertInventory();
    await verifyRemoteReleaseTag(root, version, true, run);
    const ref = `refs/tags/${tag}`;
    const object = await run(root, 'git', ['rev-parse', ref]);
    if (!objectId.test(object) || (pinned && object !== pinned) || await run(root, 'git', ['rev-parse', `${ref}^{commit}`]) !== commit)
      throw new Error(`Release tag ${tag} differs from the selected source`);
    // The Git remote may be a fork. Check the actual API destination as well.
    const github = await readGithub<{ ref: string; object: { sha: string; type: string } }>(['api', `repos/${repository}/git/ref/tags/${tag}`]);
    if (github?.ref !== ref || github.object?.sha !== object || github.object.type !== (object === commit ? 'commit' : 'tag'))
      throw new Error(`GitHub tag ${tag} differs from the selected source`);
    return object;
  }

  async function verifyRelease(): Promise<void> {
    const record = await readGithub<{ tagName: string; isDraft: boolean; isPrerelease: boolean; url: string; body: string }>(
      ['release', 'view', tag, '--repo', repository, '--json', 'tagName,isDraft,isPrerelease,url,body']);
    if (record?.tagName !== tag || record.isDraft !== false || record.isPrerelease !== prerelease || record.url !== url
        || typeof record.body !== 'string' || normalize(record.body) !== normalize(notes))
      throw new Error(`GitHub release ${tag} differs in identity, publication state, kind or notes`);
  }

  const source = await verifySource();
  const repo = await readGithub<{ full_name: string; html_url: string; archived: boolean; disabled: boolean; permissions?: { push?: boolean } }>(
    ['api', `repos/${repository}`]);
  if (repo?.full_name !== repository || repo.html_url !== repoUrl || repo.archived !== false || repo.disabled !== false)
    throw new Error(`GitHub repository ${repository} is unavailable or differs`);
  const tags = await run(root, 'gh', ['api', '--paginate', `repos/${repository}/releases`, '--jq', '.[].tag_name']);
  const existing = tags.split(/\r?\n/).includes(tag);
  if (existing) await verifyRelease();
  else if (repo.permissions?.push !== true) throw new Error(`GitHub write access to ${repository} is unconfirmed`);

  if (ci) {
    const runs = await readGithub<{ headSha: string; headBranch: string; event: string; status: string; conclusion: string }[]>(
      ['run', 'list', '--repo', repository, '--workflow', ci.workflow, '--event', 'push', '--branch', ci.branch, '--commit', commit,
        '--limit', '1', '--json', 'headSha,headBranch,event,status,conclusion']);
    const latest = Array.isArray(runs) && runs.length === 1 ? runs[0] : undefined;
    if (latest?.headSha !== commit || latest.headBranch !== ci.branch || latest.event !== 'push'
        || latest.status !== 'completed' || latest.conclusion !== 'success')
      throw new Error(`Expected a successful ${ci.workflow} push on ${ci.branch} at ${commit} before publication`);
  }
  assertInventory();
  await publish();
  assertInventory();
  if (await verifyRegistry() !== undefined) throw new Error('Unexpected registry verification result');
  await verifySource(source);
  if (!existing) await createGithubRelease(root, version, repository, notes, run);
  await verifyRelease();
  await verifySource(source);
  assertInventory();
  return { version, commit, sources: ['registry', 'github'], packages: count, url };
}
