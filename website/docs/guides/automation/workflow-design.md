---
title: Design a project workflow
description: Choose an Xec entry point, reuse a workspace build graph and plan how to recover from a failed run.
---

# Design a project workflow

Start with the outcome a developer needs. For the
[catalog check](./first-automation.md), one test and one task are enough.
When a store grows into a workspace, keep `xec run check` as the entry
point and let the workspace tools decide which packages to test.

## Choose an entry point

| What the project needs | Where it belongs |
| --- | --- |
| A named command with a deadline | A task in [`.xec/config.yaml`](../../configuration/overview.md) |
| A child process inside an existing application or test | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| TypeScript that computes the next action from a result | A script run with [`xec run`](../../commands/built-in/run.md) |
| Project-specific options and help | A [custom command](../../commands/custom/creating-commands.md) in `.xec/commands/` |
| Several operations with explicit dependencies | A [pipeline](../../ops/pipeline.md) or [workflow](../../ops/workflow.md) |
| Terminal input and progress displays | [`@xec-sh/kit`](../../kit/index.md) |
| Package publication and recovery | The [release workflow](../../ops/release.md) |

Choose one entry point for each job. If a task can call the tool directly,
a script that forwards the arguments adds another place to maintain them.

## Separate execution from destination

The CLI runs a TypeScript script locally. The target selects where an Xec
command runs. A local file read still uses the CLI host's filesystem.

| Destination | Check before running |
| --- | --- |
| Local | Working directory, permissions and available executables |
| SSH | Host identity, credentials and the path to the remote inputs |
| Docker | Daemon access, image contents and mounted files |
| Kubernetes | Context, namespace, pod, container and permissions |

For example, a test in a container needs a copy or mount of the same
catalog used by the local check. Compare the input revision before
investigating different test results.

## Keep the build graph where it belongs

Suppose the store already uses Turbo. Its `turbo.json` defines `build`
and `test`, including which tests need compiled dependencies. Replace
the single-project task in `.xec/config.yaml` with this workspace task.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Install from the lockfile first. Developers and CI then run
`pnpm exec xec run check`. Turbo schedules the package work and reuses
outputs based on its declared inputs. Keep package scripts such as
`test` focused on the individual package. Calling the root check from a
package's test would start the graph again.

## Matrices and caches have different jobs

A matrix names the combinations to test. A row labelled `node: 24` needs
a runner or image that actually provides Node 24. Have CI select each
runtime and record `node --version` alongside the result.

A build cache restores artifacts. Include inputs that change the output,
such as the compiler version. A cached process result alone cannot restore
a missing `dist/` directory.

## Design failure before deployment

1. Make a test fail and verify that deployment never starts.
2. Give concurrent work a limit. Wait for started jobs to finish or stop
   before cleaning their shared directory.
3. If a remote command times out, inspect the destination. The operation
   may have completed after the connection closed.
4. Match the deployed artifact to the reviewed revision before retrying
   or rolling back. If you cannot determine which revision is active,
   stop and report the uncertain outcome.
