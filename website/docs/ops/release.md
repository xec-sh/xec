---
title: Verified package releases
description: Prepare immutable package archives, publish with registry confirmation, and resume partial npm or GitHub releases.
---

# Verified package releases {#verified-package-releases}

`@xec-sh/ops/release` provides optional release automation for pnpm workspaces.
It discovers public packages, builds an exact Git snapshot, checks the packed
entry points and records immutable archives before publication. Other Ops imports
do not load release automation. Install the published Ops package before using this subpath in another repository.

## Release Xec {#release-xec}

This repository defines `release` in `.xec/commands/release.ts`.
`pnpm release` and `pnpm exec xec release` invoke the same recipe
when run in this checkout. Other projects register their own recipe using the
shared Ops API.

The recipe declares arguments and options through Xec's project command API.
Run `pnpm exec xec release --help` for generated usage and defaults. Unknown options,
extra arguments and mutually exclusive modes are rejected before release work
begins. The recipe uses the built-in parser.

Use Node.js 22.18 or later, the pnpm version in `packageManager`, Git, npm,
`tar`, Bun and Zig 0.15.2. GitHub publication also needs an authenticated
`gh` CLI. Run from a clean checkout of the intended release branch. If the
current installation serves applications, use a separate release checkout.

To install a published package, use the [public registry settings](../introduction/installation.md#project-installation).
The steps below are for maintainers of the Xec repository.

The recipe targets `https://registry.omnitron.dev/` and passes
`--access restricted` for npm uploads. The registry's access rules allow
anyone to download the packages and reserve writes for the publisher.
You can prepare the archives and verify their contents without a registry login.
Keep publisher credentials outside the repository.

Set `VERSION` to an unused release version. The frozen installation supplies
the pinned published CLI, Ops and Kit before the candidate CLI has been built.

```bash
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm release "$VERSION" --prepare --dry-run
pnpm release "$VERSION" --prepare
```

The dry run reads local evidence only. It reports package inventory,
source commit and blockers, with a nonzero exit code for a dirty tree or a
conflicting release. It does not run hooks, create a lockfile, build, tag, push,
or contact a registry. Remote readiness is checked during execution.

`--prepare` commits the synchronized package versions and pending changelog
entries, preserving `workspace:` declarations in source. Normal commit hooks
still apply. It installs the frozen lockfile without lifecycle scripts in a
temporary snapshot, builds every publishable workspace and packs in dependency
order. Before sealing, the recipe checks the archives in temporary consumers.

- The exact Core and SSH pair must pass the public type boundary, hostile-peer
  and SFTP failure checks. Native crypto and rekey tests run separately.
- For `@xec-sh/linux-fs`, the verifier compares packed bytes with build outputs,
  checks executable modes and static ELF headers for x64 and arm64, and runs
  the package's rename and tree tests. CI also exercises the packed helpers
  on native Linux runners for both architectures.

Preparation creates a local tag after acceptance. Resume verifies the identity
and SHA-512 of the sealed bytes. Qualify the candidate with the relevant
tests, lint and documentation checks separately before publication.

The version change refreshes pnpm's workspace metadata from the frozen lockfile with lifecycle scripts disabled. Package compilation takes place in the temporary checkout. If a previous preparation ended with `ERR_PNPM_VERIFY_DEPS_BEFORE_RUN`, run `pnpm install --frozen-lockfile` in the tagged checkout, then resume the same version. The saved archives are verified again.

All archives must pass identity, dependency and exported-entry checks before the
sealed record is written. Local artifacts live at:

:::filetree{title=".release-artifacts/<version>/<source-commit>/"}
- `release.json` — Accepted archive identities
- `%40scope%2Fpackage.tgz` — Immutable package archive
- `publication.jsonl` — Publication observations, created during publication
:::

Archive filenames encode the package name: `%40scope%2Fpackage.tgz` represents
`@scope/package`. The encoding is part of the stored filename, not text to paste
into a package import.

Keep this directory backed up until publication and recovery are complete.
Archives are read-only and checked by SHA-512 on every resume. A different
archive for an already published version is a conflict, even if its source
looks equivalent. Rebuilding a missing archive is not proof of equivalence.

### Publish to the Omnitron registry {#private-registry}

After acceptance, inspect the registry-only plan. Use a separate authorized
publisher profile for the upload if you manage credentials yourself.

```bash
pnpm release "$VERSION" --resume --registry-only --dry-run
pnpm release "$VERSION" --resume --registry-only
```

Execution requires the exact local tag and read access to `origin`. A missing
remote tag is allowed. A remote tag at a different commit blocks publication.
The command leaves remote refs and GitHub releases unchanged. It rejects
`--prepare`, `--skip-npm`, `--github-only` and `--notes-from` in this mode.

For a stable version on a local Omnitron controller with the publisher role,
use the managed upload path. Review the dry run before executing the second
command. Choose one upload path for the batch.

```bash
pnpm release "$VERSION" --resume --registry-only --managed-registry --dry-run
pnpm release "$VERSION" --resume --registry-only --managed-registry
```

Only a verified upload of a sealed `@xec-sh` archive receives a temporary
publisher profile. Reads and verification need no publisher credentials. Managed
publication requires the installed controller and a local checkout. It refuses
Windows, CI, prereleases and `--workspace`. Add `--dry-run` to inspect the
plan without requesting a publisher session.

### Complete a GitHub and registry release {#full-release}

To run CI on the tagged source before a managed upload, push the exact
branch and tag, then wait for the source and website checks. Use the
[managed upload](#private-registry) after those checks pass. Finally, create
the GitHub release from the same clean checkout. Set `BASE` to the full
commit ID of the previous verified release.

```bash
pnpm release "$VERSION" --resume --skip-npm --skip-github
```

Wait for CI to pass on the pushed commit. Then publish and verify the
sealed registry batch before creating the GitHub release.

```bash
pnpm release "$VERSION" --resume --registry-only --managed-registry
pnpm release "$VERSION" --github-only --no-push --notes-from "$BASE"
```

After publication, record the tagged commit, version, archive length and
SHA-512 integrity of `@xec-sh/linux-fs` from the sealed batch in
`.github/linux-fs-release.json`. Push that change to `main` in a separate
commit. The [Linux release check](https://github.com/xec-sh/xec/blob/main/.github/workflows/released-linux-fs.yml)
verifies the downloaded archive and runs the consumer on native x64 and
arm64. This check uses the published bytes.

For a single invocation with an authorized npm publisher profile and
GitHub access, run the full recipe.

```bash
pnpm release "$VERSION" --resume
```

This pushes only the exact release commit and selected annotated tag, atomically,
without force or `--tags`. Divergent historical tags do not participate. An
already advanced remote branch is preserved on resume. npm uploads the prepared
archives to the Omnitron registry. GitHub release notes use the committed changes
and package inventory.

If pushing separately, push the reviewed commit and tag, then use
`--resume --no-push`. `--github-only` requires the exact version and a clean
checkout of its release commit; it completes GitHub without republishing npm.
`--notes-from <full-commit>` selects the published ancestor used as the release
notes baseline. Xec verifies that it is a full commit and an ancestor; the caller
is responsible for choosing the published baseline. Without it, notes explicitly
cover committed history, not a guessed release delta. The driver
bounds generated notes to complete commit entries within GitHub's body limit,
preserves source and package identity, and links to the full history. Oversized
supplied notes are rejected before remote writes.
`--skip-npm` and `--skip-github` are explicit stage selections. `--offline` makes
pnpm install from its local store. The packed Core and SSH test uses
`npm install` in an isolated consumer, so plan for registry access.
`--yes` accepts the displayed execution plan in noninteractive use.
All checks still run.

## Changelog and release notes {#changelog-and-release-notes}

Package changelogs describe authored user-facing changes. GitHub release notes
are generated separately from committed history and the package inventory;
`--notes-from` selects their baseline. A GitHub release does not edit source
changelogs.

Starting with **Ops 0.13.2**, `commitReleaseVersion` moves a nonempty
`## Unreleased` or `## [Unreleased]` section into
`## [<version>] - YYYY-MM-DD` in the same commit as the public package versions.
The date is UTC. It visits an existing root `CHANGELOG.md` and the existing
changelogs of public packages. It preserves prior history, keeps an empty
Unreleased section for future work and does not invent entries for packages
without pending notes. Private workspace changelogs remain project-owned.

Duplicate pending sections, an existing target release, untracked/nonregular
changelog files and unsupported Unreleased comparison links are rejected before
any version file is written. Standard `compare/<base>...HEAD` links advance to
the new tag and gain a link for that release. Markdown examples inside fenced
code blocks are not release headings. Publication and resume never rewrite
changelogs or change accepted archives.

## Published driver and producer reuse {#published-driver}

The root manifest identifies the pinned published driver. This repository uses
`verifyArtifact` for the Core/SSH pair and Linux helpers before sealing the
accepted release. Retained-producer reuse requires separate adoption by the
recipe.

The 0.13.0 Ops API provides `RELEASE_PRODUCER_PROTOCOL === 1` and an optional
`retainProducer` contract for recipes that explicitly adopt it. It saves
validated, read-only archives and `producer.json` before consumer acceptance.
The final `release.json` appears after acceptance and temporary workspace cleanup
succeed. A producer receipt alone does not authorize publication.

For a recipe using that contract, retry verifies the exact source, package
inventory, runtime, build arguments, callback identity, declared policy/input
digests and every archive's SHA-512. It reruns acceptance in a fresh source-only
checkout and reuses the producer's archives instead of rebuilding. Changed inputs
or bytes cause refusal, not an implicit rebuild or replacement. A successful
consumer result is not reused merely because an older attempt passed.

For this repository's `verifyArtifact` recipe, a rejected preparation may require
producing its archives again. After an interrupted attempt, inspect the writer
lock, temporary workspace and existing evidence before resuming. Keep accepted
archives intact and use the pinned published CLI throughout recovery.

## Failure and recovery {#failure-and-recovery}

The first `SIGINT` or `SIGTERM` cancels execution and waits for the command's
`finally` blocks, temporary workspace cleanup and resource disposal. Xec reports
elapsed cleanup time instead of imposing a separate wall-clock cutoff; individual
operations retain their own timeouts. A second termination signal explicitly
forces exit and reports incomplete cleanup. Exit codes preserve the first signal
(`130` for `SIGINT`, `143` for `SIGTERM`). After cooperative cleanup, the writer
lock is released and the same preparation can be retried. After a forced exit or
crash, inspect the remaining lock and archives before recovery.

| Evidence | Behavior and operator action |
| --- | --- |
| npm already contains matching SHA-512 | Record confirmation; do not publish again. |
| Publish command fails after the registry stored the archive | Read the registry before retrying; matching bytes confirm success. |
| Network or authorization prevents reading registry state | Stop with an unknown outcome. Restore connectivity/access and resume. |
| A later package fails after earlier packages succeeded | Preserve every archive, version commit and tag. Resume the same batch; confirmed packages are skipped. |
| Existing version has different bytes | Stop before publishing the batch. Recover the original archives or prepare a new version. Never unpublish as rollback. |
| GitHub create response is lost | Read back the exact release. A matching published release confirms completion. |
| Existing GitHub draft or release kind differs | Leave it unchanged and report the mismatch for review. |
| Source, archive or tag changed | Refuse to continue until the original clean release checkout and artifacts are restored. |
| Complete `producer.json`, no `release.json` | Retry `--prepare` with the same source, toolchain and declared inputs. Recheck retained archives and rerun acceptance; do not publish. |
| Incomplete artifact directory or writer lock remains after a crash | Inspect the prior process and evidence. The tool never steals a lock or silently repacks an incomplete batch. |

Stable versions use `latest`. Named prereleases use their lane, such as `rc` or
`beta`; numeric, reserved `latest`, and semver-like lane names use `next`.
Publication verifies the lane independently of archive integrity. It refuses an
observed channel downgrade and preserves a newer channel when resuming a version
that is already present. A missing or older lane for an existing archive requires
explicit operator review; the tool does not silently retag it.

npm does not provide a multi-package transaction or compare-and-set for mutable
dist-tags. Serialize publishers for the same package family in CI or through one
release operator. The local writer lock protects one checkout only; it is not a
distributed lock. Consumers may observe a partially published batch until recovery
finishes. Unknown outcomes are never reported as a complete release.

Use the authorized npm or GitHub profile for the selected stage. Xec does not
accept tokens as release flags. If authentication fails, retain the receipts,
renew the appropriate session and resume the same prepared release. For a
managed upload, check the local controller's publisher role without exporting
the credential.

### An upload is still awaiting the registry {#an-upload-is-still-awaiting-the-registry}

A successful upload response or HTTP 409 can precede a successful read.
Xec records accepted uploads and submits the next archive in dependency order.
After submission it polls the outstanding batch for up to 30 minutes. An
unverified version reservation or an earlier ambiguous outcome is checked
before further submission. Resume reconciles the recorded uploads.

A matching SHA-512 and release channel
are required before a package is confirmed. The publisher downloads by exact
package name and version from a fresh npm cache. If the version metadata is
visible but that download reports `ETARGET`, the progress line shows
`npm version index`. Xec waits for consumers to be able to resolve the version
and continues with the original upload receipt.

An updated checkout of the release tool can resume an older tagged checkout
with `pnpm release <version> --resume --workspace <tagged-checkout>`. The selected
checkout supplies the immutable tag, prepared archives and publication receipts.
The release tool verifies them before dispatch. Use `--no-push` when the release
tag already exists on the remote. With GitHub publication enabled, the selected
checkout's `origin` identifies the repository for the release notes.

### Resume when GitHub rejects the SSH key {#resume-when-github-rejects-the-ssh-key}

Run `git ls-remote --heads origin` in the tagged checkout. If it also returns
`Permission denied (publickey)`, check the SSH identity assigned to this
repository. An existing GitHub CLI login with a configured Git credential
helper can alternatively use HTTPS just for the release command. Check the
login's repository permission with `gh api repos/xec-sh/xec --jq .permissions.push`.
For an origin beginning with `git@github.com:`, run the following from the
checkout holding the prepared archives.

```sh
(
  export GIT_CONFIG_COUNT=1
  export GIT_CONFIG_KEY_0='url.https://github.com/.insteadOf'
  export GIT_CONFIG_VALUE_0='git@github.com:'
  pnpm release "$VERSION" --resume
)
```

Use the version on the prepared tag. The temporary Git settings apply to this
one shell and its children.

## Use the library in another workspace {#use-the-library-in-another-workspace}

Add `.release-artifacts/` to that repository's `.gitignore`. The release module
uses pnpm's workspace discovery and never parses workspace globs itself. Public
package dependency cycles and packages outside the checkout are rejected.

The following example uses the generic Ops defaults for a workspace that
publishes to public npm. The Xec repository binds the Omnitron registry and
the restricted upload option in its own recipe.

```typescript
import {
  acquireReleaseLock, commitReleaseVersion, ensureReleaseTag,
  prepareReleaseArtifacts, pushReleaseRefs,
  publishPreparedRelease,
} from '@xec-sh/ops/release';

const root = process.cwd();
const version = '1.2.0';
const unlock = await acquireReleaseLock(root);
try {
  await commitReleaseVersion(root, version);
  await prepareReleaseArtifacts(root, version, {
    build: { executable: 'pnpm', args: ['--recursive', 'run', 'build'] },
    progress: console.log,
  });
  await ensureReleaseTag(root, version);
  await publishPreparedRelease(root, version, {
    beforeUpload: () => pushReleaseRefs(root, version),
    progress: console.log,
  });
} finally {
  await unlock();
}
```

For a plan, call `planRelease(root, version)` before acquiring the writer lock.
It returns `blockers`, inventory, source commit and npm lane without mutating the
repository. For resume, use `loadPreparedRelease`; never call a custom rebuild as
an error fallback. Hold the same writer lock across preparation and publication.

`publishPreparedRelease` validates the batch and the destination once before calling `beforeUpload`. A failed callback stops publication before the first registry write. Use `preflightPreparedRelease` on its own for a read-only check.

`preparePackage` is an optional per-package recipe, called only inside the
isolated snapshot. It returns a package directory and `npm` or `pnpm` packer.
The returned archive still goes through the shared checks. Repository-specific
packaging belongs here; version, Git, registry and recovery logic remain shared. `verifyArtifact` can
run acceptance against each packed archive before sealing; rejection or a change
to those bytes prevents preparation from completing.

The 0.13.0 `validatePackedPackage` API returns the checked package manifest,
so consumers can use the validated metadata without reading it again.

The 0.13.0 API also exports `packReleaseArtifacts(workspace, temporary,
packages, options)` for independent builders and archive-only CI checks. It
uses the same per-package producer as `prepareReleaseArtifacts`; callers own the
private temporary directory and await its cleanup. `prepareArchive` may normalize
an archive or add source provenance before identity/export validation and hashing.
Acceptance receives these final bytes. Do not repack them for a consumer or
publication. Changes to the archive hook invalidate retained producer identity.

For the retained-producer API described above, pass
`retainProducer: { policy, inputs, verify }` instead of `verifyArtifact`. `policy` is a SHA-256 digest of the owner's verification
policy; each named `inputs` value is a SHA-256 digest of an actual external
build, packaging or verifier input. Committed inputs are already bound by the
source commit. The owner must include toolchain configuration, inherited
configuration and imported verifier/fixture revisions outside that snapshot.
Function text is additionally bound; it cannot reveal arbitrary JavaScript
closures. Changing a closure without updating its declared input is a broken
recipe contract, not something the library can infer.

`verify({ source, artifacts, run, signal })` receives a fresh committed source
snapshot with **no** producer `dist` or `node_modules`, both initially and on
retry. It must exercise the immutable archives and await all security-relevant
resource cleanup before returning. Archive bytes and the producer receipt are
checked again afterward. Keep consumer checks outside the opaque `build`
command: a failure inside that command precedes producer retention. The
`verifyArtifact` callback receives its built workspace and cannot be
combined with `retainProducer`.

Hold `acquireReleaseLock` over the whole operation as in the example. Retention
uses the existing release ownership interval and portable filesystem operations;
it adds no generic Pipeline checkpoint, distributed lock or automatic stale-lock
recovery. Inspect a forced-exit writer lock using the existing recovery procedure.

`releaseNotes` and `createGithubRelease` provide the independent GitHub stage.
`ReleaseCommand` can inject a transport for tests or a controlled execution
context. Its default implementation uses Xec; adapters must preserve exit codes,
finite deadlines and credential redaction.

In the **0.13.0 API**, pass
`releaseCommand(cwd, executable, args, { envMode: 'replace', env })` when a build
must receive only declared variables. Omitted `env` then means an empty map;
process, engine and adapter defaults are excluded. Set `PATH` explicitly when
resolving tools by name, or pass an absolute executable path. Default `merge`
behavior remains unchanged. This local process-input contract preserves output,
redaction and cancellation; it is not a sandbox or a way to clear a remote
session's environment. Bind the chosen environment and toolchain to the
producer's declared inputs before reusing it.

Build verification does not replace the owning project's lint, security,
interoperability and application acceptance tests. Xec's CI runs the release
failure suite and its packaged SSH security gate. A source change is not a
published package and does not activate a running daemon or application.

## Run the recipe through Xec {#run-the-recipe-through-xec}

`pnpm release` is an alias for the pinned published `xec release` command.
The complete project policy lives in `.xec/commands/release.ts`; there is no
forwarding release script or dependency on the candidate CLI's `dist` directory.
The project also declares build, test, types and documentation tasks in
`.xec/config.yaml`. Xec executes those tasks; Turbo retains ownership of the
package build graph and cache.

```sh
pnpm install --frozen-lockfile
pnpm exec xec inspect tasks
pnpm exec xec verify --ci --dry-run
pnpm exec xec release --list-packages
pnpm exec xec run build
```

The `verify` command previews its steps as JSON with `--dry-run`. By default
it runs offline project type checks and local contract tests. `--ci` extends
them with build and release fixtures, which can require registry read access.
Failure or cancellation stops the sequence before any later check starts.

Consumer repositories register their own `.xec/commands/release.ts` and compose
the published release functions with their qualification policy. Keep
project-specific build/CI decisions in that command and use the shared release
API for locking, version commits, exact refs, archive sealing and registry
reconciliation. A project command should not introduce another process
launcher, SSH client or release state machine.

## See also {#see-also}

- [Configuration tasks](/docs/configuration/tasks/overview)
- [Pipeline](/docs/ops/pipeline)
- [npm dist-tags](https://docs.npmjs.com/adding-dist-tags-to-packages/)
- [GitHub verified-tag publication](https://cli.github.com/manual/gh_release_create)
