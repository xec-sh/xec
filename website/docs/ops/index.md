---
sidebar_position: 1
sidebar_label: Overview
title: "@xec-sh/ops — DevOps Operations Library"
description: "Deploy, pipelines, workflows, health checks, discovery — all as a library"
---

# @xec-sh/ops {#xec-shops}

Use Ops directly in a Node.js program or import the same functions in an
[Xec project command](../guides/automation/workflow-design.md). Put project
inputs in the caller and share the implementation across repositories.

## Installation {#installation}

Set the [project registry](../introduction/installation.md#project-installation) for pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Modules {#modules}

| Module | Purpose | Entry point |
|--------|---------|-----------|
| [Deploy](./deploy) | Deployment with strategies & rollback | `Deployer` |
| [Pipeline](./pipeline) | CI/CD pipeline with matrix builds | `Pipeline` |
| [Workflow](./workflow) | DAG-based task orchestration | `Workflow` |
| [Health](./health) | HTTP/TCP/command health checks | `HealthChecker` |
| [Discovery](./discovery) | Docker/K8s/SSH infrastructure discovery | `Discovery` |
| [Release](./release) | Prepare immutable packages and reconcile publication | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Check a built site against a route contract | `@xec-sh/ops/site` |
| [Dependency audit](#design-principles) | Check every pnpm lockfile document against OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Retry policies with backoff | `RetryPolicy` |
| [Config](./config) | Configuration management | `ConfigurationManager` |
| [Secrets](./secrets) | Encrypted secret storage | `SecretManager` |

## Quick Example {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

For remote operations, bind an SSH, Docker or Kubernetes executor explicitly.
Deployment target names are labels; they do not turn a local executor into a
remote connection. See [deployment target binding](./deploy.md).

## Reuse project operations {#design-principles}

Use a [task](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
for a fixed sequence. When several repositories need the same validation,
call its public API from a project command. For example, this online check
reads the committed pnpm lockfile from the working directory.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

The audit includes the package manager and platform packages, even when
the current machine did not install them. It sends package names and
versions to OSV. Confirm that this is allowed for private package names.
Findings, an incomplete response or a network error reject the operation.
In the Xec checkout, `pnpm exec xec verify --audit` runs this check.

The [site example](../guides/automation/workflow-design.md) checks generated
HTML offline. For a pnpm workspace release, declare the workflow and archive
policy once with [`workspaceRelease`](./release.md#use-the-library-in-another-workspace)
from `@xec-sh/cli/release`. Its implementation uses the same Ops release APIs.

## Shared local build caches {#shared-local-build-caches}

`withKernelFileLock` serializes processes using the same local lock file. It supports macOS with `lockf` and Linux with `flock`. Other platforms receive an explicit error.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

The parent directory must belong to the current user and have private permissions. Symlinks, hard-linked lock files and files writable by other users are rejected. The acquisition timeout is supplied in seconds. Zero requests an immediate attempt.

The open file descriptor holds the lock until the callback settles. Process termination releases it in the kernel. Keep the lock file in place between operations so every participant acquires the same inode. The callback's result and failure propagate to the caller.


## Script utilities {#script-utilities}

Xec scripts receive the same utilities exposed by `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

From 0.12.0, `which` is asynchronous. It uses the shared execution engine and returns `null` only for confirmed absence. Execution and transport failures propagate. `ps` also reports command and parsing failures to its caller.

`parseArgs` preserves positionals in `_`, values containing `=`, negative numeric values and arguments after `--`. Its dictionary has no object prototype. The `_` option name is reserved for positionals. For a declared option schema and short-option groups, use Node's `util.parseArgs`.
