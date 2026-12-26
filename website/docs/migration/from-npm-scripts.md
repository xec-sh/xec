---
title: Migrating from npm Scripts
description: Move an npm check into Xec while preserving command order, failures and existing callers.
keywords: [migration, npm, scripts, package.json, automation]
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migrating from npm Scripts to Xec {#migrating-from-npm-scripts-to-xec}

## Overview {#overview}

A store checks catalog prices before it tests checkout. A bad price must
stop the run. Move this decision into one Xec task and keep both business
rules in the existing tests.

## Why migrate? {#why-migrate-to-xec}

### Where npm scripts get hard to maintain {#limitations-of-npm-scripts}

Suppose `package.json` contains this script and both files exist.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

The chain works. Trouble starts when CI repeats it with different flags
or another developer adds a cleanup command that hides the exit status.

### What Xec adds {#xec-advantages}

A task gives each step a name, an order and a failure policy. CI and
developers can inspect and run that task from the same project root.

## Choose a migration strategy {#migration-strategies}

### Keep existing callers {#strategy-1-gradual-migration}

[Install the CLI locally](../introduction/installation.md#project-installation)
and commit the lockfile. Compare the old and new commands on both passing
and failing inputs. Then replace the old implementation with the
[compatibility alias](#compatibility-bridge).

### Change every caller at once {#strategy-2-full-migration}

If the project owns all callers, update CI, developer instructions and
editor tasks together. Remove the old script in the same change.

## Move common patterns {#common-patterns-migration}

### One command {#1-simple-commands}

A single executable fits in the task's `command` field.
[Your first automation](../guides/automation/first-automation.md) includes a
complete catalog test you can run from an empty project.

### Commands in order {#2-sequential-commands}

For the store, save both steps in `.xec/config.yaml`. The default is
sequential execution with failure stopping the remaining ordinary steps.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Use the locally installed CLI. Preview the step order, then run the tests.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Make one catalog price invalid. The second command must fail before
checkout starts. Restore the price and confirm both tests pass.

### Independent commands {#3-parallel-commands}

For independent steps, set `parallel: true` and `maxConcurrent` on the
task. Keep the store's checks sequential because checkout depends on
valid prices.

### Environment variables {#4-environment-variables}

Move shared settings into task `env`. Use step `env` for a single command,
for example `env: { NODE_ENV: test }`. Supply secrets through the runner.

### Lifecycle hooks {#5-prepost-hooks}

Check for `precheck` and `postcheck` before switching callers. A direct Xec
invocation skips npm's lifecycle hooks. Move necessary setup into an
earlier step. Use `alwaysRun: true` for cleanup that must also run after
failure. It must tolerate incomplete setup.

### Cross-platform commands {#6-cross-platform-commands}

Use the same executable and arguments on each supported runner. Check
shell-specific commands such as `cp` or `export` separately.

## Complex workflows {#complex-workflows}

### Build and deploy {#build-and-deploy-pipeline}

Use a [pipeline](../ops/pipeline.md) when several checks depend on one
build. Verify the resulting artifact before deployment. For packages,
follow the [release workflow](../ops/release.md) to resume publication
of the exact archives that passed verification.

## Working with monorepos {#working-with-monorepos}

Run the task from the workspace root. If Turbo already determines which
packages must build first, invoke its graph once. Keep that dependency
order in `turbo.json`.

## Migration checklist {#migration-checklist}

### 1. Record the baseline {#phase-1-setup}

Record the working directory, tools, inputs, outputs and exit codes.

### 2. Check one command {#phase-2-migrate-simple-scripts}

Compare a known failure and success with the original npm script.

### 3. Check ordering {#phase-3-migrate-complex-workflows}

Fail an early step. Verify that dependent work stops and cleanup runs.

### 4. Check each environment {#phase-4-migrate-environment-specific-scripts}

Test from a clean checkout with `npm ci` and the same Node version as CI.

### 5. Switch callers {#phase-5-complete-migration}

Search for remaining `npm run check` calls. Retain an alias only while a
caller still needs it.

## Compatibility bridge {#compatibility-bridge}

If other projects invoke `npm run check`, replace the original script
with this alias after migrating any hooks.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Keep the test commands in Xec. Calling `npm run check` inside the Xec
task would recurse.

## Where to go next {#advanced-features-after-migration}

### Several targets {#1-multi-target-deployment}

Define named [targets](../configuration/overview.md). Verify where the
input files live before moving a command to another host.

### Conditional execution {#2-conditional-execution}

Use a step's `when` for optional work. Keep required checks unconditional.

### Interactive prompts {#3-interactive-prompts}

Use [Kit](../kit/index.md) to collect local choices. Accept explicit
inputs in CI, where nobody can answer a prompt.

### Progress tracking {#4-progress-tracking}

Name each step after its observable result. A failing check should tell
the operator which test to run directly.

## Troubleshooting {#common-gotchas}

### Paths {#1-path-differences}

If a file is missing, compare the original package directory with the
directory where you invoked Xec.

### Shells {#2-shell-differences}

If quoting changes the arguments, use the
[direct argument API](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Environment {#3-environment-variables}

If a command relies on `npm_package_*` or `npm_lifecycle_event`, supply
the required value explicitly. Check the variable name without logging
its contents.

## Getting help {#getting-help}

Use `npm exec -- xec inspect tasks` to check discovery and the
[run reference](../commands/built-in/run.md) to check options.

## Summary {#summary}

The migration is complete when local and CI runs agree on the inputs,
the result and the steps skipped after a failure. Both use the same task.
