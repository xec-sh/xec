---
title: GitHub Actions Integration
description: Bootstrap a locked Xec project on a GitHub runner and call the same verification task used locally.
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions Integration {#github-actions-integration}

## Problem {#problem}

A test added to a developer's local command can disappear from CI if a
workflow maintains a second list of checks. Give the job a single project
entry point and keep the runner setup in GitHub Actions.

## Solution {#solution}

Use a committed `.xec/config.yaml` for the checks and a locked development
dependency on `@xec-sh/cli`. A pull request can then exercise the same code
with read-only repository access and no publishing credentials.

## Quick Example {#quick-example}

Start with the [`ci` task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).
After checkout and a frozen installation, invoke it in one step.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` is the project's task name. In a repository with a typed verification
command, use its declared interface instead. For example, the Xec repository
uses `pnpm exec xec verify --ci` for its automation checks.

## Complete GitHub Actions Recipes {#complete-github-actions-recipes}

### Xec Action Setup {#xec-action-setup}

The [setup-pnpm action](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)
runs with Node built-ins before Xec is installed. It reads the exact
`packageManager` version from the checked-out project's `package.json` and
requires a matching entry in the first document of `pnpm-lock.yaml`. The
runner's platform and architecture select the `@pnpm/exe.*` archive. The
action downloads it anonymously from `https://registry.omnitron.dev/`,
verifies SHA-512 before extraction and checks the executable's version.

Run `actions/setup-node` first. Omit registry credentials and run the frozen
install in the **next** step so it sees the new `PATH` and isolated npm
configuration. For native dependencies on Linux, set `node-gyp: 'true'`
under `with` to use the shim and headers shipped with the selected Node
runtime. Other platforms ignore this option.

The example uses the action from a reviewed Xec commit. You can reuse it
without copying any scripts into your repository. In Xec itself the workflows
use `./.github/actions/setup-pnpm` to test the checked-out revision.
Configure [registry access](../../introduction/installation.md#project-installation)
and commit the lockfile before enabling the workflow.

### Complete CI/CD Workflow {#complete-cicd-workflow}

Save as `.github/workflows/ci.yml` in the project containing the `ci` task.
This job covers validation. Keep deployment in a protected job that consumes
an accepted artifact from the reviewed commit.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

The example pins the action revisions. Review those pins and the Node
matrix alongside changes to the project's supported runtimes.

### Xec Scripts for CI/CD {#xec-scripts-for-cicd}

When a task needs typed options or structured output, register a command in
`.xec/commands/`. Let the command own argument validation, step order, deadlines
and failure propagation. Inspect its generated help before using it in a job.
An automation command can report a plan without running it if the project
implements that option.

### Matrix Testing {#matrix-testing}

Each matrix job installs the locked graph on its own runtime. With
`fail-fast: false`, an older Node failure still lets the newer Node job finish.
Include the runtime and platform in artifact names. Keep one designated
producer for the release batch so separate runs cannot publish competing bytes.

### Reusable Workflows {#reusable-workflows}

Share the runner setup through `workflow_call` when multiple projects use
the same contract. Keep the command fixed and pass constrained inputs such
as supported runtime versions. Avoid accepting arbitrary shell text or
forwarding every secret from the caller.

## Usage Examples {#usage-examples}

With the pinned pnpm already available, reproduce the failing matrix job
from a clean checkout on the same Node version.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

The preview helps inspect the sequence. Only the final invocation runs the
checks. For this example, `pnpm exec xec run ci:unit` isolates the tests.

## Best Practices {#best-practices}

Keep privileged publication separate from pull requests. If publication
requires a successful `push` on `main`, verify the workflow, event, branch,
commit and conclusion before the first upload. The Ops
[release API](../../ops/release.md) provides a shared publication path for
project commands. A successful test on a PR merge ref covers a different
source identity.

## Troubleshooting {#troubleshooting}

### Workflow Debugging {#workflow-debugging}

| Symptom | Inspect |
| --- | --- |
| Package manager lock mismatch | The exact `packageManager` and first YAML document in the lockfile. |
| `pnpm` missing | The bootstrap step, its exit status and whether installation starts in a later step. |
| `Task 'ci' not found` | Checkout directory, `.xec/config.yaml` and the task name. |
| Job reports success after a failed test | Step error handling, skipped conditions and whether the command propagates the failed result. |

### Permission Issues {#permission-issues}

A read failure during dependency installation calls for checking registry
URLs, scope configuration and the requested version. Public Xec packages
are available without a publisher token. For an artifact or deployment
permission error, inspect the affected job and protected environment
separately.

## Related Topics {#related-topics}

- [CI/CD pipelines](../../guides/automation/ci-cd-pipelines.md)
- [Project commands](../../commands/custom/creating-commands.md)
- [Deployment automation](../../guides/automation/deployment.md)
