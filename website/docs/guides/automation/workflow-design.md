---
title: Design a project workflow
description: Choose a task or command, check a generated site with Ops and reuse the workspace build graph.
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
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

## Give an existing operation a project command

Suppose the store publishes a product guide. Editors preview a local build,
and CI checks a different output directory. The project supplies its domain,
required files and documented sections. The shared
[Ops site verifier](../../ops/index.md#modules) already knows how to parse HTML
and follow local links.

With the [project registry](../../introduction/installation.md#project-installation)
configured, add `@xec-sh/ops@0.13.10` as an exact development dependency.
Keep `@xec-sh/cli` on the same version. Declare `commander` for the type
import if you type-check project commands. Save this as
`.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

For a small rehearsal, create an empty `preview/guide.css` and save this as
`preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Expect `{"pages":1,"anchors":1,"links":2}`. Change just the link to
`#missing`. The command must fail and identify that reference. Restore the
link, then point `--output` at the real build. The baseline counts preserved
sections. The link check covers every rendered page, including new pages.
Absolute URLs on a different origin are skipped. Keep the origin and
required routes in the command so the same policy applies in CI.

Registering a command should have no effects beyond declaring its interface.
Read inputs and perform checks inside the action. That way `--help` works on
a fresh checkout. If a job needs several fixed checks, call the command from
one [task](./ci-cd-pipelines.md#simple-build-pipeline) with
`command: xec check-site --output build` after the build step.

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
