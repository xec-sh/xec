---
sidebar_position: 3
title: Deployment Automation
description: Rehearse an Xec canary locally, verify the artifact and test rollback before connecting a deployment target.
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Deployment Automation {#deployment-automation}

Start with a reproducible [CI check](./ci-cd-pipelines.md) and an immutable
artifact. Use a project command to decide which targets can change, how to
verify the result and when to stop. Rehearse the failure path before giving
the command access to a shared environment.

## Overview {#overview}

A task in `.xec/config.yaml` can invoke an existing deployment tool directly.
When the project needs options and per-target recovery, put the implementation
in `.xec/commands/` and use [`Deployer`](../../ops/deploy.md) from
`@xec-sh/ops/deploy`. Call the command directly from CI and the terminal.

`Deployer` schedules targets and runs your hooks. A target is a string passed
to those hooks. Naming a server does not open a connection to it. The hooks
choose the transport, check the target's identity and apply the change.

## Basic Deployment Patterns {#basic-deployment-patterns}

### Simple File-Based Deployment {#simple-file-based-deployment}

Try this with a nonempty `dist/index.html` from a local build. The example
needs `@xec-sh/cli`, `@xec-sh/ops` and `commander` in your project. Save it
as `.xec/commands/rehearse.ts`. Both targets are files in a new temporary
directory. The command never changes your build or contacts a server.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Run each case from the project root. The second invocation deliberately fails.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Case | First target | Second target | Process |
| --- | --- | --- | --- |
| Valid build | Digest matches | Digest matches | Exits successfully |
| Damaged first copy | Verification fails, `rolledBack: true` | `skipped: true` | Exits with an error |

The receipt counts skipped targets in `summary.failed`. Inspect `targets` to
distinguish a failed check from a target that was never touched. The project
command converts a failed result into a failing process exit for CI.

### Git-Based Deployment {#git-based-deployment}

Record the source commit alongside the build digest. For production, compare
the bytes against the digest from the approved build before any write. The
local rehearsal computes its own digest and can only detect copy errors.
For package releases, use the [release API](../../ops/release.md).

## Zero-Downtime Deployments {#zero-downtime-deployments}

Keep the current release available until a candidate passes a real readiness
probe. Check capacity, database compatibility and connection draining before
routing traffic. Measure errors and latency from outside the target as well.

### Blue-Green Deployment {#blue-green-deployment}

`blue-green` and `all-at-once` start targets concurrently. The application
still needs to prepare the inactive environment, verify it and switch the
router only if the active revision is the expected one. Retain the previous
route and its assets until the rollback window closes.

### Rolling Deployment {#rolling-deployment}

Use `rolling` with `maxConcurrent: 1` and `abortOnFirstFailure: true` when
only one replica can be unavailable. A higher limit allows work already in
flight to finish after another target fails.

## Container Deployments {#container-deployments}

Use an image digest in the deployment record. Let the platform own scheduling
within a service and use Xec to sequence independent environments.

### Docker Deployment {#docker-deployment}

Check the running container's image identity and health. Verify persistent
mounts before replacing any container that owns state.

### Docker Compose Deployment {#docker-compose-deployment}

Review the resolved project and affected services. Keep database volumes and
shared networks out of a routine application rollback.

### Kubernetes Deployment {#kubernetes-deployment}

Wait for the intended workload generation to become ready. A healthy pod from
an older revision cannot establish that the candidate serves requests.

## Cloud Platform Deployments {#cloud-platform-deployments}

Pass the provider's revision ID from the deployment operation to verification.
If a response is lost, look up that operation before attempting another write.

### AWS ECS Deployment {#aws-ecs-deployment}

Identify the candidate task definition and verify its healthy serving tasks
separately from the previous deployment.

### Google Cloud Run Deployment {#google-cloud-run-deployment}

Check the candidate revision and record traffic allocations before changing
them. Restore the recorded allocation if the new route fails.

### Azure App Service Deployment {#azure-app-service-deployment}

Verify the staging slot and its slot-specific settings before a swap. Probe
the public endpoint afterwards and confirm which build it serves.

## Deployment Strategies {#deployment-strategies}

### Canary Deployment {#canary-deployment}

`canary` runs the first entry of `targets` alone. Only a successful result
starts a rolling deployment of the rest. Choose the first entry deliberately.
If you need a traffic percentage or an observation window, implement that
policy in your routing and verification hooks.

### Feature Flag Deployment {#feature-flag-deployment}

Track the release and the flag state separately. Test that restoring the
previous flag value is safe for data already written by the new code.

## Rollback Strategies {#rollback-strategies}

### Automated Rollback {#automated-rollback}

If a target's hook fails, Xec invokes its configured `rollback` and then
`onError` with separate recovery scopes. Rollback may run after a failure
in `beforeDeploy`, so check whether anything changed. Never undo a later
deployment by another operator. A failed target does not automatically
reverse earlier successes on other targets.

`deployer.rollback()` redeploys a known good version through the same
instance and requires a rollback hook. Its version history lives in memory.
For a later CI job, persist the prior version, target identities and deployment
result in an access-controlled store. Exercise restoration with real data
compatibility checks before enabling automatic rollback.

## Deployment Configuration {#deployment-configuration}

### Environment-Based Config {#environment-based-config}

Resolve a reviewed environment name to an allowed target list. Keep secrets
in the deployment environment. Set a per-target `timeout` in milliseconds
and pass the hook's `signal` to operations that support cancellation.

## Best Practices {#best-practices}

### 1. Pre-Deployment Checks {#1-pre-deployment-checks}

Check the intended identity, artifact digest, current revision, capacity
and recovery path before the first change. Fail on an unknown target.

### 2. Deployment Notifications {#2-deployment-notifications}

Notify the owner using the recorded outcome. Report deployment failure,
rollback failure and notification failure separately.

### 3. Deployment Logging {#3-deployment-logging}

Retain the version, target, duration and outcome. The rehearsal prints the
whole local result. For production, redact errors and credentials before
publishing any report.

## Troubleshooting {#troubleshooting}

### Common Issues {#common-issues}

| Observation | Check |
| --- | --- |
| Every target passes immediately | Without `verify` or `healthCheck`, the default health check succeeds. |
| The configured probe never runs | A custom `verify` replaces the built-in check. Call `await ctx.healthCheck()` in that hook to include it. |
| A distributed rollout partially failed | Inspect each target, including `skipped`, `rollbackError` and `handlerError`. Reconcile live state before retrying. |
| A timed-out request may have changed the target | Read the active revision and operation status. Avoid blind retries. |

## Next Steps {#next-steps}

See [custom commands](../../commands/custom/creating-commands.md) for command
registration and [test automation](./testing.md) for testing failure paths.

## Summary {#summary}

Use the same command to rehearse both success and failure. Before production,
replace the temporary file operations with a verified deployment mechanism
and prove that a failed candidate leaves a working release available.
