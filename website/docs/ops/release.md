---
title: Verified package releases
description: Declare a release policy once. Prepare sealed archives, confirm registry bytes and reconcile GitHub from the same Git tag.
---

# Verified package releases {#verified-package-releases}

A workspace has one release command. Its inputs are the intended version, a clean
commit and a policy. A completed release has two independently checked outputs:
the published package inventory and a public GitHub release for the same tag.
A pushed tag on its own proves neither.

For a new project, [register the workspace command](#use-the-library-in-another-workspace)
first. Run it from the repository root, alongside the project's lockfile.

## Release Xec {#release-xec}

Use the pinned published driver from the workspace root. The CLI discovers
`.xec/commands/release.ts`. Keep the package graph in pnpm and the build in
the project's existing task. Git, npm, pnpm, tar and an authenticated GitHub
CLI must be available. Xec itself also builds with Bun and Zig 0.15.2.

### Publish to the Omnitron registry {#private-registry}

A project sets its destination in the recipe. The Omnitron adapter uses public
reads and a local publisher for approved writes. The registry accepts all
three project scopes for reading without a token. Use the [installation
instructions](../introduction/installation.md#project-installation) for consumers.

For a stable managed release, pass `--managed-registry` on the publishing step.
A local controller provides a short-lived credential only for an approved upload.
Keep the publisher out of CI, the repository and the package build.

### Complete a GitHub and registry release {#full-release}

Choose an unused version and review the inventory and plan. These commands
assume the project uses the Omnitron registry. Replace VERSION with the exact
version, without a leading v.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Preparation commits version and changelog updates. It installs a frozen snapshot
with install scripts disabled, runs the selected build and checks the archives
before tagging. Pass `--offline` to preparation if the pnpm store has every
dependency. Review the resulting commit and digests before pushing.
The push sends the branch and exact tag atomically. Wait for the configured
push workflow on that commit to pass.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

A dry run reports local evidence. It cannot predict remote permissions, CI
status or the state of a registry. Shipping checks those separately, uploads
missing packages, verifies the archives and reconciles the release on GitHub.
The final receipt records both sources, the version, commit, package count and URL.

For Xec, the latest stable GitHub Release also requests a separate Pages
deployment. Check the **verify** job in the **Deploy Website** run on
`main` to confirm the site is live. For a retry or a documentation update,
follow the [website deployment guide](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog and release notes {#changelog-and-release-notes}

Commit changes under the first `## Unreleased` heading in each applicable
`CHANGELOG.md`. When versions change, preparation moves those entries into a
dated section. Review the result in the version commit.

GitHub notes come from Git history and the package inventory. Without a baseline,
they cover the committed history. For a release delta, pass `--notes-from` with
the full commit ID of the previous published release when shipping or recovering.
Keep the same baseline for retries. A different body on an existing GitHub release
stops the operation.

## Published driver and producer reuse {#published-driver}

Keep the driver pinned independently of the packages being built.
Retain `.release-artifacts/VERSION/COMMIT` and its journal until verification
finishes. Recovery consumes the original archives. Projects that need expensive
producer reuse across acceptance attempts can use the lower-level
`prepareReleaseArtifacts` option `retainProducer`. It requires a digest of all
external inputs and a separate acceptance function in a source-only snapshot.

## Failure and recovery {#failure-and-recovery}

| Evidence | Action |
| --- | --- |
| Preparation failed before sealing | Fix the cause, inspect the version commit and repeat preparation. |
| A pushed candidate failed its required CI | Fix the cause. Use a fresh version for changed source and keep the old tag immutable. |
| An upload or GitHub response was lost | Repeat the identical shipping command or use `--resume` in place of `--ship`. Keep the registry flags and note range. |
| All registry packages already exist, but GitHub is missing | Use `--github-only --yes` with the original sealed batch. Every registry artifact must verify before GitHub can be written. |

Use `--github-only` only when all uploads already succeeded. This operation
checks the exact tag and all registry bytes before reconciling GitHub. It skips
the push workflow check and never requests a registry publisher. Omit
`--managed-registry` even for the Omnitron registry.

For historical recovery, run the installed driver with `--workspace` pointing
to the clean tagged checkout containing the original release evidence.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

A successful preview still needs the sealed archives, exact remote tag and
registry readback when you confirm.

### An upload is still awaiting the registry {#an-upload-is-still-awaiting-the-registry}

Keep the journal. Compare the registry's integrity and downloaded bytes with the
sealed archive. A network timeout leaves an unknown result. Reconcile before
attempting another write. Never replace an existing version with different bytes.

If a submitted package is still missing after a timeout, `--resume` can stop
with `Upload outcome unknown`. Wait for the registry to expose the archive and
retry the same command. An absent package alone cannot authorize another upload.
Only a matching authorization refusal (`E401`, `ENEEDAUTH`, `E403` or `EOTP`)
allows a fresh attempt. If the journal contains conflicting results, retain it
and the original archives for investigation. Never delete entries to force a retry.

### Resume when GitHub rejects the SSH key {#resume-when-github-rejects-the-ssh-key}

Check `git ls-remote --tags origin` and `gh auth status` separately. Git transport
and GitHub API access are independent. Restore the approved identity and repeat
the interrupted stage with the original inputs.

## Use the library in another workspace {#use-the-library-in-another-workspace}

Suppose a pnpm workspace publishes `@example/catalog` to npm. Mark its root
`private` if it only manages the workspace. Give each public package a version
and a `build` script. Keep generated evidence out of Git by adding
`node_modules/`, `.release-artifacts/`, `.xec/cache/` and `.xec/.tmp/` to
`.gitignore`. Keep the accepted archives and journal available for retries.

[Configure package reads](../introduction/installation.md#project-installation)
and pin the driver at the workspace root.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Save the following as `.xec/commands/release.ts`. Replace the scope, required
package and GitHub repository together. Select a workflow that runs on pushes
to the release branch. A workflow triggered only by tags or pull requests
cannot satisfy this check.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

The default build runs the public workspaces in dependency order. Supply
`build` only to replace that build. To check the actual packed files before
sealing, use a [typed archive verifier](../scripting/basics/typescript-setup.md#complete-typescript-example)
as `verifyArtifact`.

The release destination defaults to npm even when pnpm installs dependencies
from a mirror. For an approved Omnitron scope, set `registry` to
`https://registry.omnitron.dev/` and follow the [managed release](#full-release)
steps. Managed publishing requires a stable version and runs outside CI.

## Run the recipe through Xec {#run-the-recipe-through-xec}

Commit the command, manifests, lockfile and ignore rules. Run the following
local checks from a clean checkout. Replace `1.2.0` with your proposed version.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Check the inventory, repository, registry and workflow. The list shows all
public workspaces. The plan also checks scope and required packages. Confirm
each step separately. For the example's npm destination, use these commands
with a configured npm publisher and an authenticated GitHub CLI.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Choose a public API {#public-release-api}

| Need | Public API |
| --- | --- |
| Register the complete pnpm workflow with native help and options | `workspaceRelease` from `@xec-sh/cli/release` |
| Inspect local Git and package evidence programmatically | `planRelease(root, version)` from `@xec-sh/ops/release`. Check `blockers` in its result. |
| Accept a project-specific archive | `PrepareReleaseOptions['verifyArtifact']` from `@xec-sh/ops/release` |
| Integrate an existing producer under its own release lock | `shipRelease` from `@xec-sh/ops/release` |

For the last case, supply the accepted inventory, exact commit, repository,
notes and CI policy. The caller's `publish` callback reconciles missing uploads.
The separate `verifyRegistry` callback must check the entire batch and throw on
any mismatch. GitHub creation runs only after that verification succeeds.

### Inspect an archive or accept a batch {#accept-a-batch}

These APIs are available in Xec 0.13.10. Upgrade the
pinned driver and Ops library together before using them.

Use `verifyArtifact` when the check owns a single package. Its `manifest` and
`files` come from the same validation pass that checked the packed entry
points. For example, `files.has('binding.gyp')` detects an implicit native
install input without starting another tar process. Paths are relative to the
package root and exclude directories. An independent consumer can call
`inspectPackedPackage(root, file, pkg, run)` to obtain the same pair. Check
the expected SHA-512 with `verifyReleaseArtifact(artifact)` when reading a
previously sealed file.

Use `verifyArtifacts({ workspace, artifacts, run, signal })` for an integration
check that needs several packages from one build. It runs once after all
individual verifiers succeed. Select archives by package name from the
immutable list, run the consumer through `run` and throw on any failure.
Xec checks the inventory and every archive's integrity again before retention.
A cancelled or failed check prevents sealing. When using `retainProducer`,
place acceptance in its `verify` callback instead. That callback receives a
fresh source snapshot and cannot be combined with either workspace verifier.

### Check local progress and CI evidence {#release-evidence}

`publicationProgress(prepared, registry)` reads the local journal for one
destination. It returns counts for `total`, `confirmed` and `unattempted`,
names for `waiting` and `uncertain`, and the package name and refusal code
for each `rejected` entry. It never uploads or contacts the registry.
Use `verifyPublishedRelease` for independent registry readback.

When a workflow can succeed with skipped jobs, supply the exact job display
names in `requiredCI.jobs`. Xec checks one successful result per name on the
latest push and checks that the run and attempt are unchanged before publishing.
For a separately selected workflow attempt, call
`verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` after
verifying its source. Duplicate matches, incomplete job lists and workflows
with more than 100 jobs stop the check.

## See also {#see-also}

- [Ops modules](./index.md)
- [First automation](../guides/automation/first-automation.md)
