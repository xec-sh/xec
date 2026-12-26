import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';

const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_SHA: head, GITHUB_REPOSITORY: repo,
  DISPATCH_RELEASE, GITHUB_WORKFLOW_REF, GITHUB_EVENT_PATH, GITHUB_OUTPUT, CI_WORKFLOW: workflow, EXPECTED_RELEASE: expected, GH_TOKEN } = process.env;
delete process.env.GH_TOKEN;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function git(...args) {
  return execFileSync('git', ['--no-replace-objects', ...args], { encoding: 'utf8' }).trim();
}

async function github(path, body) {
  const response = await fetch('https://api.github.com/repos/' + repo + (path ? '/' + path : ''), {
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
    headers: { authorization: 'Bearer ' + GH_TOKEN, 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
    redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  check(response.ok, 'Cannot verify GitHub response (' + response.status + ')');
  if (body) {
    check(response.status === 204, 'GitHub did not confirm the Pages dispatch');
    return;
  }
  return response.json();
}

async function checkDocs(base) {
  // Whole tree IDs cover file contents, additions, removals, executable bits and symlink targets.
  const trees = revision => git('ls-tree', revision, '--', 'apps', 'packages');
  const released = trees(base);
  check(/^040000 tree [a-f0-9]{40}\tapps\n040000 tree [a-f0-9]{40}\tpackages$/.test(released) &&
    trees(head) === released, 'The apps and packages trees must match the release');
  check(/^[A-Za-z0-9_-]+\.ya?ml$/.test(workflow), 'Missing CI workflow');
  // Query the latest attempt, without filtering away pending or failed runs.
  const { workflow_runs: runs } = await github('actions/workflows/' + workflow +
    '/runs?branch=main&event=push&head_sha=' + head + '&per_page=1');
  const run = Array.isArray(runs) && runs.length === 1 && runs[0];
  check(run && run.path === '.github/workflows/' + workflow && run.head_sha === head &&
    run.event === 'push' && run.head_branch === 'main' && run.status === 'completed' && run.conclusion === 'success' &&
    Number.isSafeInteger(run.id) && run.id > 0 && Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0,
    'Expected successful push CI for the selected main commit');
  return [workflow, run.id, run.run_attempt];
}

async function published() {
  const { action, inputs, release } = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'));
  const manual = event === 'workflow_dispatch';
  const dispatch = DISPATCH_RELEASE === 'true';
  check([undefined, 'false', 'true'].includes(DISPATCH_RELEASE) && (!dispatch || (!manual && !expected)),
    'Dispatch requires a new release event');
  const tag = manual ? inputs?.tag : release?.tag_name;
  check(manual ? ref === 'refs/heads/main' :
    event === 'release' && action === 'published' && ref === 'refs/tags/' + tag &&
    release?.draft === false && release.prerelease === false, 'Expected a stable release or dispatch on main');
  if (manual) check([undefined, 'true', 'false'].includes(inputs?.include_docs), 'Invalid include_docs option');
  check(typeof tag === 'string' && /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag), 'Invalid stable tag');
  check(/^[\w.-]+\/[\w.-]+$/.test(repo) && /^[a-f0-9]{40}$/.test(head) &&
    (dispatch || git('rev-parse', 'HEAD') === head),
    'Unexpected checkout');
  const latest = await github('releases/latest');
  check(latest.draft === false && latest.prerelease === false && Number.isSafeInteger(latest.id) &&
    latest.id > 0 && !!latest.published_at && typeof latest.tag_name === 'string', 'Invalid publication');
  // Backfilling an old GitHub release must never roll back the current site.
  if (!manual && !expected && latest.tag_name !== tag) return;
  check(latest.tag_name === tag && (manual || latest.id === release.id), 'Expected the latest published release');

  const stable = 'refs/tags/' + tag;
  if (dispatch) {
    // Never give the released tree a token with actions:write. The dispatched
    // workflow independently proves the tagged source before build and deploy.
    check(/^[A-Za-z0-9_-]+\.ya?ml$/.test(workflow) &&
      GITHUB_WORKFLOW_REF === repo + '/.github/workflows/' + workflow + '@' + ref,
      'Only the triggering Pages workflow can dispatch itself');
    const repository = await github('');
    check(repository.full_name === repo && repository.default_branch === 'main',
      'Expected the current repository with main as its default branch');
    await github('actions/workflows/' + workflow + '/dispatches', {
      ref: 'main', inputs: { tag, include_docs: 'false' },
    });
    return;
  }
  const object = git('rev-parse', '--verify', stable);
  const commit = git('rev-parse', '--verify', stable + '^{commit}');
  const main = git('rev-parse', '--verify', 'refs/remotes/origin/main');
  git('merge-base', '--is-ancestor', commit, main);
  check(manual ? main === head : commit === head, 'The selected source has changed');
  const docs = manual && inputs.include_docs === 'true';
  const ci = docs ? await checkDocs(commit) : [];
  // A checkout can replay the event SHA even after the remote branch moved.
  if (manual) {
    const branch = await github('git/ref/heads/main');
    check(branch.ref === ref && branch.object?.type === 'commit' && branch.object.sha === head,
      'The workflow dispatch is stale. Start a new run from main');
  }
  const remote = await github('git/ref/tags/' + tag);
  check(remote.ref === stable && remote.object?.sha === object &&
    remote.object.type === (object === commit ? 'commit' : 'tag'), 'The remote release tag has changed');
  const source = docs ? head : commit;
  check(JSON.parse(git('show', source + ':packages/core/package.json')).version === tag.slice(1),
    'Core version does not match the published tag');
  const proof = [latest.id, tag, object, commit, source, ...ci].join(':');
  check(!expected || proof === expected, 'Release changed after the verified build');
  appendFileSync(GITHUB_OUTPUT, 'source=' + source + '\nproof=' + proof + '\n');
}

await published();
