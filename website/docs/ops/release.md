---
title: Verified package releases
description: Declare a release policy once. Prepare sealed archives, confirm registry bytes and reconcile GitHub from the same Git tag.
---

# Verified package releases {#verified-package-releases}

A workspace has one release command. Its inputs are the intended version, a clean
commit and a policy. A completed release has two independently checked outputs:
the published package inventory and a public GitHub release for the same tag.
A pushed tag on its own proves neither.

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

## Changelog and release notes {#changelog-and-release-notes}

Write the changes under `## Unreleased` before preparing. Keep the exact
notes range for retries. If unpublished tags are present, use `--notes-from`
with the full commit ID of the previous verified release. A different note
body on an existing release stops the operation.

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
| An upload or GitHub response was lost | Repeat the identical shipping command. Existing artifacts and notes must match. |
| All registry packages already exist, but GitHub is missing | Use `--github-only --yes` with the original sealed batch. Every registry artifact must verify before GitHub can be written. |

For historical GitHub recovery, point `--workspace` at the clean tagged checkout
containing the original release evidence. The command runs the installed driver.
It never requests a publisher in this mode.

### An upload is still awaiting the registry {#an-upload-is-still-awaiting-the-registry}

Keep the journal. Compare the registry's integrity and downloaded bytes with the
sealed archive. A network timeout leaves an unknown result. Reconcile before
attempting another write. Never replace an existing version with different bytes.

### Resume when GitHub rejects the SSH key {#resume-when-github-rejects-the-ssh-key}

Check `git ls-remote --tags origin` and `gh auth status` separately. Git transport
and GitHub API access are independent. Restore the approved identity and repeat
the interrupted stage with the original inputs.

## Use the library in another workspace {#use-the-library-in-another-workspace}

Starting with Xec 0.13.9, a standard pnpm workspace needs one local declaration.
Pin the published CLI, then save this as `.xec/commands/release.ts`. Substitute
your own scope, repository and workflow. The default registry is npm.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

The default build runs the public workspaces in dependency order. For a project
with an existing release check, set `build` to
`{ executable: 'pnpm', args: ['exec', 'xec', 'run', 'release:check'] }`.
Use `requiredPackages` to reject missing packages and `verifyArtifact` for a
project-specific check such as running the packaged CLI in an isolated consumer.
Set `registry` to `https://registry.omnitron.dev/` to use the managed publisher.

## Run the recipe through Xec {#run-the-recipe-through-xec}

Run `pnpm exec xec release --help` to inspect the registered command.
A package script may expose `"release": "xec release"`. CI and maintainers use
the same command. A project that already has a qualified remote producer can
supply its inventory and publication callbacks directly to `shipRelease` from
`@xec-sh/ops/release` under its existing lock. That path shares the Git tag,
workflow, registry and GitHub checks with the workspace recipe.

## See also {#see-also}

- [Ops modules](./index.md)
- [First automation](../guides/automation/first-automation.md)
