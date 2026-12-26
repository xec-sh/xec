import test from 'node:test';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { releaseCommand, ReleaseCommandError } from '@xec-sh/ops/release';
import { rm, mkdir, mkdtemp, readdir, readFile, writeFile, rename } from 'node:fs/promises';

import { runChecks } from '../commands/verify.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
const invoke = (...args) => releaseCommand(root, process.execPath, [cli, 'verify', ...args], { timeoutMs: 30_000 });

test('the installed driver previews the local and extended checks without running them', async () => {
  const local = JSON.parse(await invoke('--dry-run'));
  const ci = JSON.parse(await invoke('--ci', '--dry-run'));
  assert.equal(local.mode, 'local');
  assert.equal(ci.mode, 'ci');
  assert.deepEqual(
    local.steps.map((step) => step.name),
    ['project-types', 'verification', 'first-automation']
  );
  assert.deepEqual(ci.steps.slice(0, local.steps.length), local.steps);
  assert.deepEqual(
    ci.steps.slice(local.steps.length).map((step) => step.name),
    ['package-build', 'repository-bootstrap']
  );
  for (const step of ci.steps) {
    assert.equal(step.command, process.execPath);
    assert.ok(Number.isSafeInteger(step.timeoutMs) && step.timeoutMs > 0);
    assert.ok(step.args.every((arg) => typeof arg === 'string' && arg !== 'verify'));
  }
  assert.deepEqual(JSON.parse(await invoke('--audit', '--dry-run')), { source: 'pnpm-lock.yaml', service: 'OSV' });
  await assert.rejects(invoke('--audit', '--ci', '--dry-run'), /cannot be used with/);
  await assert.rejects(invoke('--dry-run', '--c1'), /unknown option/);
  await assert.rejects(invoke('--dry-run', 'extra'), /too many arguments/);
});

const check = (source) => ({ name: 'probe', command: process.execPath, args: ['-e', source], timeoutMs: 10_000 });

test('a failed check preserves its exit status and stops the queue', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'xec-verify-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const marker = join(directory, 'continued');
  const steps = [
    check('process.exitCode = 7'),
    check(`require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`),
  ];
  await assert.rejects(runChecks(steps), (error) => error instanceof ReleaseCommandError && error.status === 7);
  assert.equal(existsSync(marker), false);
});

test('cancellation interrupts a running child and rejects verification', { timeout: 8_000 }, async () => {
  const signal = AbortSignal.timeout(500);
  await assert.rejects(runChecks([check('setInterval(() => {}, 1000)')], signal), (error) => {
    assert.ok(signal.aborted);
    return error instanceof ReleaseCommandError;
  });
});

test('the manager pin belongs to the selected checkout and the bootstrap stays in the action', async () => {
  const { parse } = await import('yaml');
  const { inputs, runs } = parse(await readFile(join(root, '.github/actions/setup-pnpm/action.yml'), 'utf8'));
  assert.equal(inputs['working-directory'].default, '.');
  assert.equal(runs.steps.length, 1);
  assert.equal(runs.steps[0]['working-directory'], '${{ inputs.working-directory }}');
  assert.equal(runs.steps[0].run, 'node "$GITHUB_ACTION_PATH/setup.mjs"');
});

test('the pnpm bootstrap retries only gateway errors, verifies the pin and limits simultaneous downloads', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pnpm-bootstrap-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { packageManager } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const version = packageManager.slice('pnpm@'.length);
  const base = 'exe.' + process.platform + '-' + process.arch;
  const key = "'@pnpm/" + base + '@' + version + "':";
  const lock = (await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).replaceAll('\r\n', '\n').split('\n---\n')[0];
  assert.ok(lock.includes(key));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ packageManager }));

  // Use the actual entry point and GitHub env files. Simulate the registry,
  // clock and native platform executable in this isolated child only.
  const env = { RUNNER_TEMP: cwd, GITHUB_PATH: join(cwd, 'path'), GITHUB_ENV: join(cwd, 'env') };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const probe = async (content, statuses, reason, extra = {}) => {
    await writeFile(join(cwd, 'pnpm-lock.yaml'), content);
    const offline = `
      import assert from 'node:assert/strict';
      import timers from 'node:timers/promises';
      import child from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      const statuses = ${JSON.stringify(statuses)};
      let signal;
      timers.setTimeout = async (ms, _, options) => {
        assert.equal(options.signal, signal);
        assert.ok(ms >= 1000 && ms < 5000);
      };
      child.execFileSync = (file, args) => {
        if (file === 'tar') return;
        assert.deepEqual(args, ['--version']);
        return '${version}';
      };
      syncBuiltinESMExports();
      globalThis.fetch = async (url, init) => {
        assert.equal(url, 'https://registry.omnitron.dev/@pnpm/${base}/-/${base}-${version}.tgz');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.redirect, 'error');
        assert.equal(init.headers, undefined);
        signal ??= init.signal;
        assert.equal(init.signal, signal);
        assert.ok(statuses.length, 'Unexpected retry');
        return new Response('fixture archive', { status: statuses.shift() });
      };
      process.on('exit', () => { if (statuses.length) process.exitCode = 2; });
    `;
    const args = ['--import', 'data:text/javascript,' + encodeURIComponent(offline),
      join(root, '.github/actions/setup-pnpm/setup.mjs')];
    const run = releaseCommand(cwd, process.execPath, args, {
      env: { ...env, ...extra }, envMode: 'replace', timeoutMs: 10_000,
    });
    if (!reason) {
      await run;
      return;
    }
    await assert.rejects(run,
      error => error instanceof ReleaseCommandError && error.status === 1 && reason.test(error.stderr)
    );
    assert.deepEqual((await readdir(cwd)).sort(), ['package.json', 'pnpm-lock.yaml']);
  };
  await probe(lock, [], /credential-free/, { NODE_AUTH_TOKEN: 'fixture' });
  await probe(lock.replace('specifier: ' + version, 'specifier: 0.0.0'), [], /Package manager lock mismatch/);
  await probe(lock.replace(key, key + '\n  ' + key), [], /Expected one lock integrity/);
  await probe(lock.replace(key, "'missing':") + '\n---\n' + lock, [], /Expected one lock integrity/);
  await probe(lock.replaceAll('\n', '\r\n'), [200], /Manager integrity mismatch/);
  await probe(lock, [502, 200], /Manager integrity mismatch/);
  await probe(lock, [403], /Package manager download failed: 403/);
  await probe(lock, [502, 503, 504, 502], /Package manager download failed: 502/);

  const digest = 'sha512-' + createHash('sha512').update('fixture archive').digest('base64');
  const integrity = lock.split(key)[1].match(/sha512-[A-Za-z0-9+/]+==/)[0];
  await probe(lock.replace(integrity, digest), [502, 503, 504, 200]);
  const settings = Object.fromEntries((await readFile(env.GITHUB_ENV, 'utf8')).trim()
    .split(/\r?\n/).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  assert.equal(settings.NPM_CONFIG_REGISTRY, 'https://registry.omnitron.dev/');
  for (const [option, expected] of Object.entries({
    registry: settings.NPM_CONFIG_REGISTRY, networkConcurrency: '6', fetchRetries: '4', fetchRetryFactor: '2',
    fetchRetryMintimeout: '3000', fetchRetryMaxtimeout: '20000',
  })) {
    const actual = await releaseCommand(settings.PNPM_CONFIG_HOME, 'pnpm', ['config', 'get', option], {
      env: { ...settings, PNPM_CONFIG_OFFLINE: 'true' }, timeoutMs: 10_000,
    });
    assert.equal(actual, expected, option);
  }
});

async function pagesFixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pages-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const git = (...args) => releaseCommand(cwd, 'git', args);
  await git('init', '--initial-branch', 'main');
  const commit = async (mode) => {
    await git('add', '--', 'apps', 'packages', 'website', 'package.json', 'pnpm-lock.yaml', '.github');
    if (mode) await git('update-index', '--chmod=' + mode, 'apps/cli/bin');
    await git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', 'fixture');
    await git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    return git('rev-parse', 'HEAD');
  };
  await mkdir(join(cwd, 'packages/core'), { recursive: true });
  await mkdir(join(cwd, 'website/docs'), { recursive: true });
  await mkdir(join(cwd, 'apps/cli'), { recursive: true });
  await mkdir(join(cwd, '.github'));
  await writeFile(join(cwd, 'apps/cli/bin'), 'cli');
  await writeFile(join(cwd, 'package.json'), '{"private":true}');
  await writeFile(join(cwd, 'pnpm-lock.yaml'), 'packages: {}');
  await writeFile(join(cwd, '.github/linux-fs-release.json'), '{}');
  const manifest = join(cwd, 'packages/core/package.json');
  await writeFile(manifest, '{"version":"1.0.0"}');
  await mkdir(join(cwd, 'website/static'), { recursive: true });
  await writeFile(join(cwd, 'website/static/CNAME'), 'docs.example.org\n');
  await writeFile(join(cwd, 'website/docs/guide.md'), '# Guide');
  const base = await commit();
  const tag = 'v1.0.0';
  await git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'tag', '-a', tag, '-m', tag);
  const release = { id: 17, draft: false, prerelease: false, tag_name: tag, published_at: '2026-01-01T00:00:00Z' };
  const published = { action: 'published', release };
  const manual = { inputs: { tag, include_docs: 'true' } };
  const object = await git('rev-parse', 'refs/tags/' + tag);
  // The action lives outside this fixture, like a pinned cross-repository
  // action. Exercise the real published HealthChecker with a short test clock.
  const ops = join(cwd, 'node_modules/@xec-sh/ops');
  const browser = join(cwd, 'node_modules/@playwright/test');
  await mkdir(join(ops, 'dist'), { recursive: true });
  await mkdir(browser, { recursive: true });
  await writeFile(join(ops, 'package.json'), JSON.stringify({ exports: { './package.json': './package.json', './health': { import: './dist/fixture.js' } }, type: 'module' }));
  await writeFile(join(ops, 'dist/fixture.js'), `
    import assert from 'node:assert/strict';
    import { HealthChecker } from '${import.meta.resolve('@xec-sh/ops/health')}';
    HealthChecker.prototype.waitUntilHealthy = async function (options) {
      assert.equal(options.timeout, 720000);
      assert.equal(options.interval, 10000);
      assert.ok(options.signal instanceof AbortSignal);
      for (let i = 0; i < 2; i++) if ((await this.run()).healthy) return;
      throw new Error('Public release not confirmed');
    };
    export { HealthChecker };
  `);
  await writeFile(join(browser, 'index.js'), `
    const assert = require('node:assert/strict');
    const { site, repo, label, readings } = globalThis.fixture;
    exports.chromium = {
      async launch(options) {
        assert.equal(process.env.GH_TOKEN, undefined);
        assert.equal(options.env.GITHUB_TOKEN, undefined);
        assert.equal(options.env.GH_TOKEN, undefined);
        const artifact = process.env.PAGES_ARTIFACT;
        assert.equal(options.channel, process.env.PLATFORM_REPOSITORY ? 'chromium' : artifact ? undefined : 'chrome');
        return {
          async newContext(options) {
            assert.equal(options.javaScriptEnabled, false);
            assert.equal(options.serviceWorkers, 'block');
            assert.equal(!!options.offline, !!artifact);
            let intercept;
            return {
              async route(pattern, callback) {
                assert.equal(pattern, '**/*');
                intercept = callback;
              },
              async newPage() {
                let state;
                return {
                  async goto(url) {
                    assert.equal(url, site);
                    if (artifact) {
                      const request = (path, type) => intercept({
                        request: () => ({ url: () => path, resourceType: () => type }),
                        fulfill: ({ body }) => body.toString(), abort: () => 'blocked',
                      });
                      assert.equal(await request(site, 'document'), 'local index');
                      assert.equal(await request(site + 'style.css', 'stylesheet'), 'local style');
                      assert.equal(await request('https://example.invalid/', 'image'), 'blocked');
                      if (readings[0] === 'changed') require('node:fs').writeFileSync(artifact + '/style.css', 'changed');
                    }
                    state = readings.shift() ?? 'missing';
                    if (state === 'network') throw Error('private-content');
                    return { status: () => state === 'error' ? 502 : 200,
                      request: () => ({ redirectedFrom: () => state === 'redirect' }) };
                  },
                  url: () => state === 'host' ? 'https://example.invalid/' : site,
                  locator(selector) {
                    assert.equal(selector, 'a.release');
                    return {
                      count: () => state === 'missing' ? 0 : state === 'duplicate' ? 2 : 1,
                      isVisible: () => state !== 'hidden',
                      getAttribute: name => name === 'href' && 'https://github.com/' + repo + '/releases/tag/v' +
                        (state === 'wrong' ? '1.0.1' : '1.0.0'),
                      innerText: () => label + (state === 'stale' ? ' 1.0.01' : ' 1.0.0') +
                        (label === 'Example' ? '\\nTypeScript · ESM' : ''),
                    };
                  },
                };
              },
              async close() {},
            };
          },
          async close() {},
        };
      },
    };
  `);
  const run = async (payload, {
    site = '', repo = 'test/docs', product = site ? 'Sample' : '', readings = [], after, artifact = '',
    current = release, expected = '', event, ref, head, main, ci, workflow = 'test.yml',
    directory = cwd, platform = '', revision = '', packages = '', annotated, post = false,
    remote = { type: 'tag', sha: object },
  } = {}) => {
    const dispatch = !!payload.inputs;
    const env = {
      PATH: process.env.PATH, GH_TOKEN: 'sensitive-token', GITHUB_TOKEN: 'sensitive-token',
      GITHUB_REPOSITORY: repo, EXPECTED_RELEASE: expected, PUBLISHED_SITE: site, SITE_PRODUCT: product,
      PAGES_ARTIFACT: artifact,
      PLATFORM_REPOSITORY: platform, PLATFORM_REVISION: revision, PLATFORM_PACKAGES: packages, DISPATCH_RELEASE: String(post),
      GITHUB_STEP_SUMMARY: join(cwd, 'summary'),
      CI_WORKFLOW: workflow,
      GITHUB_EVENT_NAME: event ?? (dispatch ? 'workflow_dispatch' : 'release'),
      GITHUB_REF: ref ?? (dispatch ? 'refs/heads/main' : 'refs/tags/' + tag),
      GITHUB_SHA: head ?? await git('rev-parse', 'HEAD'), GITHUB_EVENT_PATH: join(cwd, 'event.json'),
      GITHUB_OUTPUT: join(cwd, 'output'),
    };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    await writeFile(env.GITHUB_EVENT_PATH, JSON.stringify(payload));
    await writeFile(env.GITHUB_OUTPUT, '');
    await writeFile(env.GITHUB_STEP_SUMMARY, '');
    const api = {
      'releases/latest': current,
      ['git/tags/' + remote.sha]: annotated,
      ['git/ref/tags/' + tag]: { ref: 'refs/tags/' + tag, object: remote },
      'git/ref/heads/main': { ref: 'refs/heads/main', object: { type: 'commit', sha: main ?? env.GITHUB_SHA } },
      ['actions/workflows/' + workflow + '/runs?branch=main&event=push&head_sha=' + env.GITHUB_SHA + '&per_page=1']: {
        workflow_runs: ci === null ? [] : [{
          id: 21, run_attempt: 1, path: '.github/workflows/' + workflow, head_sha: env.GITHUB_SHA,
          event: 'push', head_branch: 'main', status: 'completed', conclusion: 'success', ...ci,
        }],
      },
    };
    const offline = `
      import assert from 'node:assert/strict';
      const api = ${JSON.stringify(api)};
      const base = 'https://api.github.com/repos/' + ${JSON.stringify(repo)} + '/';
      const releases = 'https://api.github.com/repos/' + ${JSON.stringify(platform || repo)} + '/';
      globalThis.fixture = ${JSON.stringify({ site, repo: platform || repo, label: product, readings })};
      let checks = 0;
      globalThis.fetch = async (url, init) => {
        const owner = url === base + 'git/ref/heads/main' ? base : releases;
        assert.ok(url.startsWith(owner));
        assert.equal(init.method, undefined);
        assert.equal(init.redirect, 'error');
        assert.equal(init.headers.authorization, 'Bearer sensitive-token');
        const name = url.slice(owner.length);
        if (name === 'releases/latest' && ++checks > 1) return Response.json(${JSON.stringify(after ?? current)});
        return Response.json(api[name]);
      };
    `;
    await releaseCommand(directory, process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(offline),
      join(root, '.github/actions/docs-release/check.mjs')], { envMode: 'replace', env, timeoutMs: 10_000 });
    return Object.fromEntries((await readFile(env.GITHUB_OUTPUT, 'utf8')).split('\n').filter(Boolean).map(row => row.split('=')));
  };
  return { cwd, git, commit, manifest, base, tag, release, published, manual, object, run };
}

test('Pages rechecks the published release, immutable package trees and the same successful main CI at deploy', async t => {
  const { cwd, git, commit, manifest, base, tag, release, published, manual, run } = await pagesFixture(t);
  const accepted = await run(published);
  await assert.rejects(run(published, { workflow: '' }), /Missing CI workflow/);
  assert.equal(accepted.source, base);
  assert.ok(accepted.proof);
  assert.deepEqual(await run(published, { expected: accepted.proof }), accepted);
  const current = { ...release, tag_name: 'v1.0.1' };
  assert.deepEqual(await run(published, { current }), {});
  await assert.rejects(run(published, { current, expected: accepted.proof }), /latest published release/);
  await assert.rejects(run(published, { current: { ...release, id: 18 } }), /latest published release/);
  await assert.rejects(run(published, { event: 'push' }), /stable release/);
  await assert.rejects(run(published, { event: 'pull_request' }), /stable release/);
  await assert.rejects(run(manual, { ref: 'refs/heads/feature' }), /dispatch on main/);
  await assert.rejects(run({ inputs: { tag: 'main', include_docs: 'true' } }), /Invalid stable tag/);
  await assert.rejects(run(manual, { current }), /latest published release/);
  await assert.rejects(run(manual, { current: { ...release, prerelease: true } }), /Invalid publication/);
  await writeFile(join(cwd, 'website/docs/guide.md'), '# Revised');
  await writeFile(join(cwd, 'website/package.json'), '{"private":true}');
  await writeFile(join(cwd, 'pnpm-lock.yaml'), 'packages: {example: {}}');
  await writeFile(join(cwd, 'package.json'), '{"private":true,"devDependencies":{"example":"1.0.0"}}');
  await writeFile(join(cwd, '.github/linux-fs-release.json'), '{"version":"1.0.0"}');
  const docs = await commit();
  const hotfix = await run(manual);
  assert.equal(hotfix.source, docs);
  const site = 'https://docs.example.org/', repo = 'test/docs';
  const live = { site, repo, expected: hotfix.proof };
  const summary = () => readFile(join(cwd, 'summary'), 'utf8');
  await assert.rejects(run(manual, { site, repo }), /requires a dispatch/);
  await assert.rejects(run(manual, { ...live, product: '' }), /requires a dispatch/);
  await assert.rejects(run(manual, { ...live, product: '[malformed]' }), /plain product name/);
  for (const address of ['http://docs.example.org/', 'https://docs.example.org/?bust=1', 'https://other.example.org/', 'https://docs.example.org.attacker.test/'])
    await assert.rejects(run(manual, { ...live, site: address }), /Unexpected public site/);
  for (const state of ['missing', 'stale', 'wrong', 'hidden', 'duplicate', 'host', 'redirect', 'error', 'network']) {
    await assert.rejects(run(manual, { ...live, readings: ['ok', state] }), error =>
      /Public release not confirmed/.test(error.message) && !/private-content|sensitive-token/.test(error.message));
    assert.equal(await summary(), '');
  }
  await assert.rejects(run(manual, { ...live, readings: ['ok', 'ok'], after: current }), /latest published release/);
  assert.equal(await summary(), '');
  assert.equal(await readFile(join(cwd, 'output'), 'utf8'), '');
  assert.deepEqual(await run(manual, { ...live, readings: ['stale', 'ok', 'ok'] }), hotfix);
  assert.match(await summary(), /Sample 1\.0\.0.*releases\/tag\/v1\.0\.0.*Attempts: 2/);
  assert.doesNotMatch(await summary(), /private-content|sensitive-token/);
  const alternative = await run(manual, { workflow: 'ci.yml' });
  await run(manual, { site, product: 'Example', workflow: 'ci.yml',
    expected: alternative.proof, readings: ['ok', 'ok'] });
  assert.match(await summary(), /Example 1\.0\.0.*test\/docs\/releases\/tag\/v1\.0\.0/);

  assert.deepEqual(await run(manual, { expected: hotfix.proof }), hotfix);
  assert.equal((await run(manual, { workflow: 'ci.yml' })).source, docs);
  for (const ci of [null, { status: 'queued' }, { conclusion: 'failure' }, { conclusion: 'skipped' },
    { head_sha: base }, { head_branch: 'feature' }, { event: 'pull_request' }, { path: '.github/workflows/other.yml' }])
    await assert.rejects(run(manual, { ci }), /Expected successful push CI/);
  for (const ci of [{ run_attempt: 2 }, { id: 22 }])
    await assert.rejects(run(manual, { expected: hotfix.proof, ci }), /changed after the verified build/);
  const exact = { inputs: { tag, include_docs: 'false' } };
  const selected = await run(exact);
  const local = { site, repo, head: docs, expected: selected.proof, artifact: 'website/build', readings: ['ok'] };
  await assert.rejects(run(exact, local), /Unexpected checkout/);
  await git('checkout', '--detach', base);
  for (const artifact of ['website/build', 'website/dist']) {
    const options = { ...local, artifact };
    await mkdir(join(cwd, artifact));
    await writeFile(join(cwd, artifact, 'index.html'), 'local index');
    await writeFile(join(cwd, artifact, 'style.css'), 'local style');
    assert.deepEqual(await run(exact, options), { ...selected, artifact });
    assert.equal(await summary(), '');
    for (const state of ['missing', 'wrong', 'stale', 'duplicate', 'hidden'])
      await assert.rejects(run(exact, { ...options, readings: [state] }), /Built home page/);
    await assert.rejects(run(exact, { ...options, after: current }), /latest published release/);
    await assert.rejects(run(exact, { ...options, readings: ['changed'] }), /Pages files changed/);
    assert.equal(await readFile(join(cwd, 'output'), 'utf8'), '');
  }
  await git('checkout', 'main');
  await assert.rejects(run(manual, { expected: hotfix.proof, main: base }), /dispatch is stale/);
  await assert.rejects(run(exact, { main: base }), /dispatch is stale/);
  await assert.rejects(run(manual, { remote: { type: 'commit', sha: base } }), /remote release tag/);
  await assert.rejects(run(published), /selected source has changed/);
  await commit('+x');
  await assert.rejects(run(manual), /trees must match/);
  await writeFile(manifest, '{"version":"1.0.1"}');
  await commit('-x');
  await assert.rejects(run(manual), /trees must match/);
  assert.equal((await run(exact, { ci: null })).source, base);
  await git('update-ref', 'refs/tags/' + tag, 'HEAD');
  const remote = { type: 'commit', sha: await git('rev-parse', 'HEAD') };
  await assert.rejects(run(published, { remote }), /Core version/);
});

test('Pages binds an independent site to its latest platform release before upload, deploy and public acceptance', async t => {
  const { cwd, run, base: revision, tag, release, manual, object } = await pagesFixture(t);
  const directory = await mkdtemp(join(tmpdir(), 'xec-pages-site-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const git = (...args) => releaseCommand(directory, 'git', args);
  await git('init', '--initial-branch', 'main');
  await mkdir(join(directory, 'src/data'), { recursive: true });
  await mkdir(join(directory, 'static'));
  await writeFile(join(directory, 'static/CNAME'), 'docs.example.org\n');
  const packages = '@test/sdk @test/engine @test/site-ui @test/ui';
  const snapshot = async (version = '1.0.0', commit = revision) => {
    const dependencies = Object.fromEntries(packages.split(' ').map(name => [name, name === '@test/ui' ? version : '1.0.0']));
    await writeFile(join(directory, 'package.json'), JSON.stringify({ dependencies }));
    await writeFile(join(directory, 'src/data/api-index.json'), JSON.stringify({ revision: commit, data: 'x'.repeat(1100000) }));
    await git('add', '--', 'package.json', 'static', 'src');
    await git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', 'site');
    return git('rev-parse', 'HEAD');
  };
  const head = await snapshot();
  const platform = 'test/platform';
  const remote = { type: 'commit', sha: revision };
  const annotated = { tag, sha: object, object: remote };
  const opts = { directory, platform, packages, head, annotated, workflow: '', event: 'push', ref: 'refs/heads/main' };
  // The site has no local release tags, platform checkout or installed dependencies.
  const accepted = await run({}, opts);
  assert.deepEqual(accepted, { source: head, revision,
    proof: [platform, release.id, tag, object, revision, 'test/docs', head, packages.split(' ').sort().join(',')].join(':') });
  const checked = { ...opts, revision, expected: accepted.proof };
  assert.deepEqual(await run({ inputs: {} }, { ...checked, event: 'workflow_dispatch' }), accepted);
  assert.equal((await run({}, { ...opts, remote })).revision, revision);
  await assert.rejects(run({}, { ...checked, remote }), /changed after the verified build/);
  await assert.rejects(run({}, { ...checked, current: { ...release, id: 18 } }), /changed after the verified build/);
  await assert.rejects(run({}, { ...opts, current: { ...release, tag_name: 'v1.0.1' } }), /latest published release/);
  await assert.rejects(run({}, { ...opts, main: revision }), /site checkout is stale/);
  await assert.rejects(run({}, { ...checked, revision: head }), /committed API index/);
  await assert.rejects(run({}, { ...checked, platform: '' }), /require platform-repository/);
  for (const option of [{ revision: '' }, { expected: '' }])
    await assert.rejects(run({}, { ...checked, ...option }), /platform-revision and expected/);
  for (const platform of ['other/repo', 'test/docs', 'test/DOCS', 'test/..', 'test/.', 'test/foo/bar'])
    await assert.rejects(run({}, { ...opts, platform }), /separate site/);
  for (const packages of ['', 'sdk', '@other/sdk', '@test/sdk @test/sdk', '@test/..', '@test/sdk\n@test/ui'])
    await assert.rejects(run({}, { ...opts, packages }), /unique space-separated/);
  await assert.rejects(run({}, { ...checked, packages: '@test/ui' }), /changed after the verified build/);
  await assert.rejects(run({}, { ...opts, packages: '@test/sdk @test/missing' }), /matching platform versions/);
  await assert.rejects(run({}, { ...opts, directory: cwd, head: revision }), /separate site/);
  await assert.rejects(run(manual, { ...opts, event: 'workflow_dispatch' }), /without release inputs/);
  for (const option of [{ event: 'pull_request' }, { ref: 'refs/heads/topic' }, { post: true }, { workflow: 'test.yml' }])
    await assert.rejects(run({}, { ...opts, ...option }), /without release inputs/);
  for (const change of [{ tag: 'v0.9.9' }, { sha: head }])
    await assert.rejects(run({}, { ...opts, annotated: { ...annotated, ...change } }), /annotated platform tag/);
  for (const target of [{ type: 'tree', sha: revision }, { type: 'commit', sha: head }])
    await assert.rejects(run({}, { ...opts, annotated: { ...annotated, object: target } }), /indexed platform revision/);
  await rename(join(cwd, 'node_modules'), join(directory, 'node_modules'));
  await mkdir(join(directory, 'build'));
  await writeFile(join(directory, 'build/index.html'), 'local index');
  await writeFile(join(directory, 'build/style.css'), 'local style');
  const live = { ...checked, site: 'https://docs.example.org/', product: 'Omnitron', readings: ['ok', 'ok'] };
  const local = { ...live, artifact: 'build' };
  assert.deepEqual(await run({}, local), { ...accepted, artifact: 'build' });
  assert.deepEqual(await run({}, live), accepted);
  await assert.rejects(run({}, { ...local, artifact: 'website/build' }), /Unexpected Pages directory/);
  await assert.rejects(run({}, { ...local, readings: ['wrong'] }), /Built home page/);
  await assert.rejects(run({}, { ...live, readings: ['ok', 'stale'] }), /Public release not confirmed/);
  await assert.rejects(run({}, { ...live, after: { ...release, tag_name: 'v1.0.1' } }), /latest published release/);
  assert.equal(await readFile(join(cwd, 'output'), 'utf8'), '');
  await assert.rejects(run({}, { ...opts, head: await snapshot('1.0.1') }), /matching platform versions/);
  await assert.rejects(run({}, { ...opts, head: await snapshot(undefined, 'ab12') }), /committed API index/);
});

test('Pages dispatch runs only trusted code and leaves build and deploy read-only on Actions', async () => {
  const { parse } = await import('yaml');
  const { jobs, permissions } = parse(await readFile(join(root, '.github/workflows/deploy-website.yml'), 'utf8'));
  assert.equal(permissions.actions, 'read');
  assert.deepEqual(jobs.dispatch.permissions, { contents: 'read', actions: 'write' });
  assert.match(jobs.dispatch.if, /github\.event_name == 'release'/);
  assert.equal(jobs.dispatch.steps.length, 2);
  const [checkout, dispatch] = jobs.dispatch.steps;
  assert.match(checkout.uses, /^actions\/checkout@[a-f0-9]{40}$/);
  assert.equal(checkout.with.ref, 'refs/heads/main');
  assert.equal(checkout.with['sparse-checkout'], '.github/actions/docs-release');
  assert.equal(checkout.with['persist-credentials'], false);
  assert.equal(dispatch.uses, './.github/actions/docs-release');
  assert.deepEqual(dispatch.with, { dispatch: 'true', workflow: 'deploy-website.yml' });
  for (const job of [jobs.build, jobs.deploy]) {
    assert.equal(job.permissions?.actions ?? permissions.actions, 'read');
    assert.doesNotMatch(job.if, /'release'/);
    assert.match(job.if, /github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/);
  }
  assert.match(jobs.deploy.if, /needs\.build\.outputs\.proof != ''/);
  const steps = jobs.build.steps;
  const upload = steps.findIndex(step => step.uses?.startsWith('actions/upload-pages-artifact@'));
  assert.match(steps[upload - 2].run, /git restore --source="\$GITHUB_SHA" --worktree -- \.github\/actions\/docs-release/);
  assert.equal(steps[upload - 1].id, 'preflight');
  assert.equal(steps[upload - 1].with.artifact, 'website/build');
  assert.equal(steps[upload - 1].with.expected, '${{ steps.release.outputs.proof }}');
  assert.equal(steps[upload].with.path, '${{ steps.preflight.outputs.artifact }}');
  assert.equal(jobs.build.outputs.proof, '${{ steps.preflight.outputs.artifact && steps.preflight.outputs.proof }}');
});

test('Pages dispatch only posts the latest stable tag to the same workflow on main', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'xec-pages-dispatch-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const tag = 'v1.0.0', repo = 'test/docs', ref = 'refs/tags/' + tag;
  const release = { id: 17, draft: false, prerelease: false, tag_name: tag, published_at: '2026-01-01T00:00:00Z' };
  const run = async ({
    workflow = 'deploy-website.yml', event = 'release', action = 'published', sent = release,
    latest = release, lag = [], branch = 'main', expected = '', status = 204, workflowRef, selected = ref,
  } = {}) => {
    const env = {
      PATH: cwd, GH_TOKEN: 'fixture', GITHUB_REPOSITORY: repo, EXPECTED_RELEASE: expected,
      DISPATCH_RELEASE: 'true', CI_WORKFLOW: workflow, GITHUB_EVENT_NAME: event, GITHUB_REF: selected,
      GITHUB_WORKFLOW_REF: workflowRef ?? repo + '/.github/workflows/' + workflow + '@' + ref,
      GITHUB_SHA: '1'.repeat(40), GITHUB_EVENT_PATH: join(cwd, 'event.json'), GITHUB_OUTPUT: join(cwd, 'output'),
    };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    await writeFile(env.GITHUB_EVENT_PATH, JSON.stringify({ action, release: sent }));
    await writeFile(env.GITHUB_OUTPUT, '');
    const offline = `
      import assert from 'node:assert/strict';
      import { appendFileSync } from 'node:fs';
      const base = 'https://api.github.com/repos/test/docs';
      const lag = ${JSON.stringify(lag)};
      globalThis.setTimeout = (resolve, delay) => { assert.ok(delay >= 1000); queueMicrotask(resolve); };
      globalThis.fetch = async (url, init) => {
        assert.equal(init.redirect, 'error');
        assert.equal(init.headers.authorization, 'Bearer fixture');
        if (!init.method && url === base + '/releases/latest') return Response.json(lag.shift() ?? ${JSON.stringify(latest)});
        if (!init.method && url === base) return Response.json({ full_name: 'test/docs', default_branch: ${JSON.stringify(branch)} });
        assert.equal(url, base + '/actions/workflows/' + ${JSON.stringify(workflow)} + '/dispatches');
        assert.equal(init.method, 'POST');
        assert.equal(init.headers['Content-Type'], 'application/json');
        assert.deepEqual(JSON.parse(init.body), { ref: 'main', inputs: { tag: 'v1.0.0', include_docs: 'false' } });
        appendFileSync(process.env.GITHUB_OUTPUT, 'once');
        return new Response(null, { status: ${status} });
      };
    `;
    await releaseCommand(cwd, process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(offline),
      join(root, '.github/actions/docs-release/check.mjs')], { envMode: 'replace', env, timeoutMs: 10_000 });
    return readFile(env.GITHUB_OUTPUT, 'utf8');
  };
  for (const workflow of ['deploy-website.yml', 'deploy-docs.yml']) {
    assert.equal(await run({ workflow }), 'once');
  }
  assert.equal(await run({ latest: { ...release, tag_name: 'v2.0.0' } }), '');
  const older = { ...release, id: 16, tag_name: 'v0.99.9' };
  assert.equal(await run({ lag: [older, older] }), 'once');
  assert.equal(await run({ lag: [older], latest: { ...release, tag_name: 'v1.0.1' } }), '');
  await assert.rejects(run({ latest: older }), /latest published release/);
  assert.equal(await readFile(join(cwd, 'output'), 'utf8'), '');
  for (const options of [
    { event: 'workflow_dispatch' }, { event: 'push' }, { event: 'pull_request' }, { action: 'edited' },
    { selected: 'refs/heads/main' }, { sent: { ...release, prerelease: true } }, { sent: { ...release, draft: true } },
    { latest: { ...release, id: 19 } }, { branch: 'trunk' }, { workflow: '../other.yml' }, { expected: 'proof' },
    { workflowRef: 'test/docs/.github/workflows/other.yml@' + ref },
  ]) {
    await assert.rejects(run(options));
    assert.equal(await readFile(join(cwd, 'output'), 'utf8'), '');
  }
  await assert.rejects(run({ status: 403 }), /GitHub response \(403\)/);
  await assert.rejects(run({ status: 202 }), /did not confirm/);
  assert.equal(await readFile(join(cwd, 'output'), 'utf8'), 'once');
});
