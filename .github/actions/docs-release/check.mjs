import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { realpathSync, readFileSync, appendFileSync } from 'node:fs';

const { PUBLISHED_SITE: site, SITE_PRODUCT: product, PAGES_ARTIFACT: artifact, GITHUB_STEP_SUMMARY } = process.env;
const { PLATFORM_REPOSITORY: platform, PLATFORM_REVISION: suppliedRevision, PLATFORM_PACKAGES: packages } = process.env;
const separate = Boolean(platform);
const stableTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const commitId = /^[a-f0-9]{40}$/;
const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_SHA: head, GITHUB_REPOSITORY: repo,
  DISPATCH_RELEASE, GITHUB_WORKFLOW_REF, GITHUB_EVENT_PATH, GITHUB_OUTPUT, CI_WORKFLOW: workflow, EXPECTED_RELEASE: expected, GH_TOKEN } = process.env;
delete process.env.GH_TOKEN;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function git(...args) {
  // The committed API index of a standalone site can exceed Node's 1 MiB default.
  return execFileSync('git', ['--no-replace-objects', ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 }).trim();
}

async function github(path, body, repository = repo) {
  const response = await fetch('https://api.github.com/repos/' + repository + (path ? '/' + path : ''), {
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

async function releaseVisible(page, label, href) {
  const link = page.locator('a.release');
  if (await link.count() !== 1 || !await link.isVisible() || await link.getAttribute('href') !== href)
    return false;
  // A separate tagline can appear on the next rendered line.
  const [text] = (await link.innerText()).trim().split(/\r?\n/);
  return text.trim() === label;
}

// Render the staged HTML with its own CSS. No listener, remote assets or CDN cache.
async function checkArtifact(chromium, env, label, href) {
  check(separate ? artifact === 'build' : /^website\/(?:build|dist)$/.test(artifact), 'Unexpected Pages directory');
  const index = resolve(artifact, 'index.html');
  const files = new Map();
  const read = path => {
    check(realpathSync(path) === path, 'Unexpected Pages symlink');
    if (!files.has(path)) files.set(path, readFileSync(path));
    return files.get(path);
  };
  const html = read(index);
  const browser = await chromium.launch({ env, ...(separate && { channel: 'chromium' }) });
  try {
    const context = await browser.newContext({ offline: true, javaScriptEnabled: false, serviceWorkers: 'block' });
    const page = await context.newPage();
    let invalidStyle = false;
    await context.route('**/*', route => {
      const request = route.request();
      if (request.url() === site && request.resourceType() === 'document')
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      if (request.resourceType() === 'stylesheet') {
        const url = new URL(request.url());
        const file = resolve(artifact, '.' + url.pathname);
        if (url.origin + '/' === site && file.endsWith('.css')) {
          try {
            return route.fulfill({ contentType: 'text/css', body: read(file) });
          } catch {
            // A missing or linked stylesheet cannot establish visibility.
          }
        }
        invalidStyle = true;
      }
      return route.abort();
    });
    await page.goto(site, { waitUntil: 'load', timeout: 20_000 });
    check(!invalidStyle && page.url() === site && await releaseVisible(page, label, href),
      'Built home page does not show the selected release and link. ' +
      (separate ? 'Review the site on main.' : 'Review main and retry with include_docs.'));
  } finally {
    await browser.close();
  }
  await published();
  for (const [path, bytes] of files)
    check(realpathSync(path) === path && bytes.equals(readFileSync(path)), 'Pages files changed during verification');
}

// The action may be pinned from another repository. Resolve the published
// tools from the checked-out workspace, not from the action's own directory.
async function observeSite({ tag, source }) {
  check(typeof product === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9 .-]{0,63}$/.test(product) &&
    product.trim() === product, 'Expected a plain product name');
  const root = separate ? '.' : 'website';
  const host = git('show', source + (separate ? ':static/CNAME' : ':website/static/CNAME'));
  check(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && site === 'https://' + host + '/' &&
    new URL(site).hostname === host, 'Unexpected public site for this repository');
  const label = product + ' ' + tag.slice(1);
  const href = 'https://github.com/' + (platform || repo) + '/releases/tag/' + tag;
  const { chromium } = createRequire(resolve(root, 'package.json'))('@playwright/test');
  const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot']
    .filter(key => process.env[key]).map(key => [key, process.env[key]]));
  if (artifact) return checkArtifact(chromium, env, label, href);
  const workspace = createRequire(resolve('package.json'));
  const manifest = workspace.resolve('@xec-sh/ops/package.json');
  // The public health subpath is import-only in 0.13.10. require.resolve
  // can locate its exported manifest but cannot select that import condition.
  const health = workspace(manifest).exports['./health'].import;
  check(/^\.\/dist\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.js$/.test(health), 'Invalid health entry point');
  const entry = new URL(health, pathToFileURL(manifest));
  check(realpathSync(entry) === fileURLToPath(entry), 'Unexpected health entry symlink');
  const { HealthChecker } = await import(entry);
  const start = Date.now();
  const timeout = 12 * 60_000;
  const deadline = AbortSignal.timeout(timeout);
  const browser = await chromium.launch({
    env, ...(separate ? { channel: 'chromium' } : process.env.PLAYWRIGHT_BROWSERS_PATH ? {} : { channel: 'chrome' }),
  });
  const stop = () => { void browser.close().catch(() => {}); };
  deadline.addEventListener('abort', stop, { once: true });
  let attempts = 0;
  const samples = [];
  try {
    await HealthChecker.create().custom('published documentation', async () => {
      attempts++;
      samples.length = 0;
      // A fresh browser cache for each attempt, then an ordinary second
      // navigation in the same context. No reload, routing or query nonce.
      const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        for (let i = 0; i < 2; i++) {
          const before = Date.now();
          const response = await page.goto(site, { waitUntil: 'load', timeout: 20_000 });
          if (response?.status() !== 200 || response.request().redirectedFrom() || page.url() !== site ||
              !await releaseVisible(page, label, href))
            return false;
          samples.push(Date.now() - before);
        }
        return true;
      } catch {
        // Do not echo browser errors, page text or response headers to Actions.
        return false;
      } finally {
        await context.close();
      }
    }).waitUntilHealthy({ timeout, interval: 10_000, signal: deadline });
    return '### Verified Pages delivery\n\n[' + label + '](' + href + ') on ' + site +
      ' — HTTP 200 twice without JavaScript. First and repeat navigation: ' + samples.join(' / ') +
      ' ms. Attempts: ' + attempts + '. Elapsed: ' + (Date.now() - start) + ' ms.\n';
  } finally {
    deadline.removeEventListener('abort', stop);
    await browser.close();
  }
}

async function currentMain() {
  const branch = await github('git/ref/heads/main');
  check(branch.ref === ref && branch.object?.type === 'commit' && branch.object.sha === head,
    separate ? 'The site checkout is stale. Start a new run from main' : 'The workflow dispatch is stale. Start a new run from main');
}

// Read only committed data. Deploy can repeat this check without loading any
// site dependencies or checking out the platform with the Pages token.
function platformTag(inputs) {
  check(!workflow && DISPATCH_RELEASE !== 'true' && !Object.keys(inputs ?? {}).length &&
    (event === 'push' || event === 'workflow_dispatch') && ref === 'refs/heads/main',
    'A separate site requires a push or manual run on main without release inputs');
  const owner = repo.split('/')[0];
  check(/^[a-z0-9][a-z0-9-]*\/[a-z0-9_][a-z0-9_-]*$/i.test(platform) &&
    platform.startsWith(owner + '/') && platform.toLowerCase() !== repo.toLowerCase() &&
    !git('ls-tree', head, '--', 'packages/core/package.json'), 'Expected a separate site under the platform owner');
  check(Boolean(suppliedRevision) === Boolean(expected), 'Pass platform-revision and expected together');
  check(git('rev-parse', 'HEAD') === head, 'Unexpected checkout');
  const { revision } = JSON.parse(git('show', head + ':src/data/api-index.json'));
  check(typeof revision === 'string' && commitId.test(revision) && (!suppliedRevision || revision === suppliedRevision),
    'The platform revision differs from the committed API index');
  const names = (packages || '').split(' ');
  check(new Set(names).size === names.length && names.every(name => name.length <= 214 &&
    /^@[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*$/.test(name) && name.startsWith('@' + owner.toLowerCase() + '/')),
    'Expected unique space-separated platform packages under the repository owner');
  const { dependencies } = JSON.parse(git('show', head + ':package.json'));
  const version = dependencies?.[names[0]];
  check(typeof version === 'string' && names.every(name => dependencies[name] === version), 'Expected matching platform versions');
  return { tag: 'v' + version, revision, names };
}

async function platformRelease(id, tag, revision, names) {
  const remote = await github('git/ref/tags/' + tag, undefined, platform);
  const object = remote.object;
  check(remote.ref === 'refs/tags/' + tag && typeof object?.sha === 'string' && commitId.test(object.sha) &&
    ['tag', 'commit'].includes(object.type), 'Invalid platform tag reference');
  let target = object;
  if (object.type === 'tag') {
    const annotated = await github('git/tags/' + object.sha, undefined, platform);
    check(annotated.sha === object.sha && annotated.tag === tag, 'Invalid annotated platform tag');
    target = annotated.object;
  }
  check(target?.type === 'commit' && target.sha === revision, 'The published tag does not select the indexed platform revision');
  await currentMain();
  const proof = [platform, id, tag, object.sha, revision, repo, head, names.sort().join(',')].join(':');
  check(!expected || proof === expected, 'Release changed after the verified build');
  return { source: head, revision, proof, tag };
}

async function published() {
  const { action, inputs, release } = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'));
  const manual = event === 'workflow_dispatch';
  const dispatch = DISPATCH_RELEASE === 'true';
  check([undefined, 'false', 'true'].includes(DISPATCH_RELEASE) && (!dispatch || (!manual && !expected)),
    'Dispatch requires a new release event');
  check(/^[\w.-]+\/[\w.-]+$/.test(repo) && commitId.test(head), 'Unexpected repository or commit');
  check(separate || (!suppliedRevision && !packages), 'Platform inputs require platform-repository');
  if (site || product || artifact) check(site && product && (manual || separate) && !dispatch && expected,
    separate ? 'Site verification requires the build proof' : 'Site verification requires a dispatch on main and the build proof');
  const { tag, revision, names } = separate ? platformTag(inputs) : { tag: manual ? inputs?.tag : release?.tag_name };
  if (!separate) {
    check(workflow, 'Missing CI workflow');
    check(manual ? ref === 'refs/heads/main' :
      event === 'release' && action === 'published' && ref === 'refs/tags/' + tag &&
      release?.draft === false && release.prerelease === false, 'Expected a stable release or dispatch on main');
    if (manual) check([undefined, 'true', 'false'].includes(inputs?.include_docs), 'Invalid include_docs option');
  }
  check(typeof tag === 'string' && stableTag.test(tag), 'Invalid stable tag');
  // The published event can reach Actions before releases/latest catches up.
  // Only retry that read. A POST with an unknown outcome must never be replayed.
  let latest;
  for (const delay of [0, 2000, 4000, 8000, 16000]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    latest = await github('releases/latest', undefined, platform || repo);
    check(latest.draft === false && latest.prerelease === false && Number.isSafeInteger(latest.id) &&
      latest.id > 0 && !!latest.published_at && typeof latest.tag_name === 'string' &&
      stableTag.test(latest.tag_name), 'Invalid publication');
    if (separate || manual || expected || latest.tag_name === tag) break;
    // A historical release or a superseded event must never roll back Pages.
    if (latest.tag_name.localeCompare(tag, 'en', { numeric: true }) > 0) return;
    if (!dispatch) break;
  }
  check(latest.tag_name === tag && (separate || manual || latest.id === release.id), 'Expected the latest published release');
  if (separate) return platformRelease(latest.id, tag, revision, names);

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
  if (manual) await currentMain();
  const remote = await github('git/ref/tags/' + tag);
  check(remote.ref === stable && remote.object?.sha === object &&
    remote.object.type === (object === commit ? 'commit' : 'tag'), 'The remote release tag has changed');
  const source = docs ? head : commit;
  // Only the pre-upload step runs inside the restored release checkout.
  check(git('rev-parse', 'HEAD') === (artifact ? source : head), 'Unexpected checkout');
  check(JSON.parse(git('show', source + ':packages/core/package.json')).version === tag.slice(1),
    'Core version does not match the published tag');
  const proof = [latest.id, tag, object, commit, source, ...ci].join(':');
  check(!expected || proof === expected, 'Release changed after the verified build');
  return { source, proof, tag };
}

const accepted = await published();
if (accepted) {
  if (site) {
    const summary = await observeSite(accepted);
    // A newer release, moved tag, changed branch or rerun can supersede a
    // deployment while its public caches are still being refreshed.
    if (artifact) appendFileSync(GITHUB_OUTPUT, 'artifact=' + artifact + '\n');
    else {
      await published();
      appendFileSync(GITHUB_STEP_SUMMARY, summary);
    }
  }
  if (accepted.revision) appendFileSync(GITHUB_OUTPUT, 'revision=' + accepted.revision + '\n');
  appendFileSync(GITHUB_OUTPUT, 'source=' + accepted.source + '\nproof=' + accepted.proof + '\n');
}
