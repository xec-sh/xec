import type { ShipReleaseOptions } from '../../src/release/index.js';

import { readFile } from 'node:fs/promises';
import { it, expect, describe } from 'vitest';

import { shipRelease, artifactIntegrity } from '../../src/release/index.js';

function fixture(version = '1.2.3') {
  const repository = 'fixture/tools', tag = `v${version}`, ref = `refs/tags/${tag}`;
  const commit = 'a'.repeat(40), object = 'b'.repeat(40);
  const notes = `# ${tag}\n\nChanges at ${commit}\n`;
  const repo = { full_name: repository, html_url: `https://github.com/${repository}`, permissions: { push: true },
    archived: false, disabled: false };
  const release = { tagName: tag, body: notes.replace(/\n/g, '\r\n'), isDraft: false,
    isPrerelease: version.includes('-'), url: `${repo.html_url}/releases/tag/${tag}` };
  const state = { previous: 'v0.4.0', historical: false, head: commit, local: object, remote: object, target: object, existing: false, committed: true,
    lost: false, offline: false, onCreate: () => {} };
  const ci = { headSha: commit, headBranch: 'main', event: 'push', status: 'completed', conclusion: 'success' };
  const events: string[] = [];
  const options: ShipReleaseOptions = {
    version, commit, repository, notes,
    artifacts: ['core', 'cli'].map(name => ({ name: `@fixture/${name}`, version, integrity: artifactIntegrity(Buffer.from(name)) })),
    publish: async () => { events.push('publish'); },
    verifyRegistry: async () => { events.push('verify'); },
    run: async (_root, executable, args) => {
      const command = args.join(' ');
      if (executable === 'git') {
        if (command === `ls-remote --tags origin ${ref}`) return state.remote ? `${state.remote}\t${ref}` : '';
        if (command === `tag --list ${tag}`) return state.local ? tag : '';
        if (command === `rev-parse ${ref}^{commit}`) return state.head;
        if (command === `rev-parse ${ref}`) return state.local;
        if (command === 'rev-parse HEAD') return state.head;
      }
      if (executable === 'gh') {
        if (command === `run list --repo ${repository} --workflow ci.yml --event push --branch main --commit ${commit} --limit 1 --json headSha,headBranch,event,status,conclusion`)
          return JSON.stringify([ci]);
        if (state.offline) throw new Error('GitHub unavailable');
        if (command === `api repos/${repository}/git/ref/tags/${tag}`)
          return JSON.stringify({ ref, object: { sha: state.target, type: state.target === commit ? 'commit' : 'tag' } });
        if (command === `api repos/${repository}`) return JSON.stringify(repo);
        if (command === `api --paginate repos/${repository}/releases --jq .[].tag_name`)
          return state.existing ? `${state.previous}\r\n${tag}` : state.previous;
        if (command.startsWith(`release create ${tag} --repo ${repository} --verify-tag `)) {
          events.push('create');
          expect(await readFile(args[args.indexOf('--notes-file') + 1]!, 'utf8')).toBe(notes);
          expect(args.includes('--prerelease')).toBe(release.isPrerelease);
          expect(args.includes('--latest=false')).toBe(release.isPrerelease || state.historical);
          state.existing = state.committed;
          state.onCreate();
          if (state.lost) throw new Error('Lost response');
          return release.url;
        }
        if (command.startsWith(`release view ${tag} --repo ${repository} --json `)) {
          if (!state.existing) throw new Error('Missing release');
          return JSON.stringify(release);
        }
      }
      throw new Error(`Unexpected command ${executable} ${command}`);
    },
  };
  return { options, events, state, repo, release, ci };
}

describe('verified registry and GitHub publication', () => {
  it.each(['1.2.3', '1.2.3-rc.1'])('verifies %s on both sides, then resumes without a duplicate release', async version => {
    const { options, events, release, state } = fixture(version);
    if (release.isPrerelease) state.local = state.remote = state.target = options.commit;
    const receipt = { version, commit: options.commit, sources: ['registry', 'github'], packages: 2, url: release.url };
    await expect(shipRelease('.', options)).resolves.toEqual(receipt);
    expect(events).toEqual(['publish', 'verify', 'create']);
    await expect(shipRelease('.', options)).resolves.toEqual(receipt);
    expect(events).toEqual(['publish', 'verify', 'create', 'publish', 'verify']);
  });

  it('checks the push workflow for the exact commit before publishing', async () => {
    const { options, events, ci } = fixture();
    options.requiredCI = { branch: 'main', workflow: '../ci.yml' };
    await expect(shipRelease('.', options)).rejects.toThrow('Invalid CI');
    options.requiredCI.workflow = 'ci.yml';
    const success = { ...ci };
    for (const change of [{ headSha: 'c'.repeat(40) }, { headBranch: 'feature' }, { event: 'pull_request' },
      { status: 'in_progress' }, { conclusion: 'failure' }]) {
      Object.assign(ci, success, change);
      await expect(shipRelease('.', options)).rejects.toThrow('Expected a successful');
      expect(events).toEqual([]);
    }
    Object.assign(ci, success);
    await expect(shipRelease('.', options)).resolves.toMatchObject({ packages: 2 });
  });

  it('pins the CI policy before any request and validates the entire job list locally', async () => {
    const { options, events, ci } = fixture();
    const run = options.run!;
    const jobs = ['lint', 'audit'];
    let commands = 0;
    options.run = async (root, executable, args, settings) => {
      commands++;
      jobs.pop();
      if (executable === 'gh' && args[0] === 'run')
        return JSON.stringify([{ ...ci, databaseId: 23, attempt: 2 }]);
      if (executable === 'gh' && args[1]?.includes('/jobs?'))
        return JSON.stringify({ jobs: [{ name: 'lint', conclusion: 'success' }] });
      return run(root, executable, args, settings);
    };
    for (const invalid of [[], ['  '], ['lint', 'lint'], new Array<string>(1)]) {
      options.requiredCI = { branch: 'main', workflow: 'ci.yml', jobs: invalid };
      await expect(shipRelease('.', options)).rejects.toThrow('Invalid CI job');
    }
    expect(commands).toBe(0);
    options.requiredCI = { branch: 'main', workflow: 'ci.yml', jobs };
    await expect(shipRelease('.', options)).rejects.toThrow('missing a required successful job');
    expect(events).toEqual([]);
  });

  it('binds successful jobs to the latest push attempt and notices a rerun during that check', async () => {
    const { options, events, ci } = fixture();
    const run = options.run!;
    options.requiredCI = { branch: 'main', workflow: 'ci.yml', jobs: ['lint'] };
    const record = { ...ci, databaseId: 23, attempt: 2 };
    let rerun = true;
    options.run = async (root, executable, args, settings) => {
      if (executable === 'gh' && args[0] === 'run') {
        expect(args.at(-1)).toContain('databaseId,attempt');
        return JSON.stringify([record]);
      }
      if (executable === 'gh' && args[1]?.includes('/jobs?')) {
        expect(args[1]).toBe('repos/fixture/tools/actions/runs/23/attempts/2/jobs?per_page=100');
        if (rerun) record.attempt++;
        return JSON.stringify({ jobs: [{ name: 'lint', conclusion: 'success' }] });
      }
      return run(root, executable, args, settings);
    };
    await expect(shipRelease('.', options)).rejects.toThrow('attempt changed');
    expect(events).toEqual([]);
    record.attempt = 2;
    rerun = false;
    await expect(shipRelease('.', options)).resolves.toMatchObject({ sources: ['registry', 'github'] });
    expect(events).toEqual(['publish', 'verify', 'create']);
  });

  it('keeps a newer stable release marked latest when restoring a historical release', async () => {
    for (const previous of ['v1.3.0', 'v1.3.0-beta.2', 'v0.13.4', 'cli-v2.0.0']) {
      const { options, state } = fixture();
      state.previous = previous;
      state.historical = previous === 'v1.3.0';
      await expect(shipRelease('.', options)).resolves.toMatchObject({ packages: 2 });
    }
  });

  it('requires full registry verification even when only repairing GitHub', async () => {
    const { options, events } = fixture();
    options.publish = async () => {};
    await expect(shipRelease('.', options)).resolves.toMatchObject({ packages: 2 });
    expect(events).toEqual(['verify', 'create']);
  });

  it('rejects unsafe or unverifiable input before any publication', async () => {
    const { options, events } = fixture();
    const [one] = options.artifacts;
    for (const patch of [
      { version: '../1' }, { commit: 'bad' }, { repository: 'project/..' }, { notes: '  ' }, { notes: '界'.repeat(42_000) },
      { artifacts: [] }, { artifacts: [one!, one!] }, { artifacts: [{ ...one!, version: '1.0.0' }] },
      { artifacts: [{ ...one!, integrity: 'sha512-unknown' }] }, { artifacts: [{ ...one!, name: '-bad' }] },
    ]) await expect(shipRelease('.', { ...options, ...patch })).rejects.toThrow();
    expect(events).toEqual([]);
  });

  it.each(['head', 'local', 'remote', 'target'] as const)('rejects an unverified %s before publish', async key => {
    const { options, events, state } = fixture();
    state[key] = key === 'head' ? 'c'.repeat(40) : '';
    await expect(shipRelease('.', options)).rejects.toThrow();
    expect(events).toEqual([]);
  });

  it('requires an accessible matching GitHub repository with write access before the first upload', async () => {
    const { options, events, repo, state } = fixture();
    state.offline = true;
    await expect(shipRelease('.', options)).rejects.toThrow('GitHub unavailable');
    state.offline = false;
    repo.permissions.push = false;
    await expect(shipRelease('.', options)).rejects.toThrow('GitHub write access');
    repo.full_name = 'fixture/other';
    await expect(shipRelease('.', options)).rejects.toThrow('GitHub repository');
    expect(events).toEqual([]);
  });

  it.each([{ body: '' }, { body: 'different' }, { isDraft: true }, { isPrerelease: true },
    { tagName: 'v1.0.0' }, { url: 'https://github.com/fixture/tools/releases/tag/v1.2.30' }])(
    'leaves both channels untouched on conflicting existing metadata %j', async change => {
      const { options, events, release, state } = fixture();
      state.existing = true;
      Object.assign(release, change);
      await expect(shipRelease('.', options)).rejects.toThrow('GitHub release');
      expect(events).toEqual([]);
    });

  it.each(['publish', 'verifyRegistry'] as const)('stops on partial registry work in %s', async step => {
    const { options, events } = fixture();
    options[step] = async () => { throw new Error('Partial batch'); };
    await expect(shipRelease('.', options)).rejects.toThrow('Partial batch');
    expect(events).not.toContain('create');
  });

  it('rejects substitution of either the selected inventory or the tag after registry publication', async () => {
    const { options, events, state } = fixture();
    const original = options.artifacts;
    options.publish = async () => { options.artifacts = original.slice(1); };
    await expect(shipRelease('.', options)).rejects.toThrow('inventory changed');
    options.artifacts = original;
    options.publish = async () => { state.local = state.remote = state.target = 'c'.repeat(40); };
    await expect(shipRelease('.', options)).rejects.toThrow('differs from the selected source');
    expect(events).not.toContain('create');
  });

  it('accepts a lost response only after reading back the exact release', async () => {
    const { options, events, state } = fixture();
    state.lost = true;
    state.committed = false;
    await expect(shipRelease('.', options)).rejects.toThrow('unconfirmed');
    expect(events).toEqual(['publish', 'verify', 'create']);
    state.committed = true;
    await expect(shipRelease('.', options)).resolves.toMatchObject({ packages: 2 });
    expect(events.filter(event => event === 'create')).toHaveLength(2);
  });

  it('withholds the receipt if notes or remote ref changed after creation', async () => {
    for (const key of ['notes', 'ref']) {
      const { options, state, release } = fixture();
      state.onCreate = () => {
        if (key === 'notes') release.body = 'Different notes';
        else state.remote = 'c'.repeat(40);
      };
      await expect(shipRelease('.', options)).rejects.toThrow('differs');
    }
  });
});
