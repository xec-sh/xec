---
sidebar_position: 1
title: Your First Xec Automation
description: Turn a catalog price rule into one repeatable check for developers and CI.
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Your First Xec Automation {#your-first-xec-automation}

A shop imports prices in cents. A value of `12.50` would mean twelve and a half
cents, so the team wants to catch it before publishing the catalog. Give
developers and CI one command, `xec run check`, that fails on bad data.

## Prerequisites {#prerequisites}

Start in a project with Node.js 22.18 or later, pnpm and the
[locally installed CLI](../../introduction/installation.md#project-installation).
Run the examples from the directory containing `package.json`. Confirm that
`pnpm exec xec --version` prints the version you pinned.

Create two directories, `test` and `.xec`. The three files below are the complete
check. Node runs the assertions and Xec gives the team one named task.
There is no build or service to start.

## Write the catalog test {#your-first-script}

### 1. Create a small catalog {#1-create-a-simple-script}

Save this list as `catalog.json`. A free item is valid.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Make invalid data fail the check {#2-add-error-handling}

Create `test/catalog.test.mjs`. Put the pricing rule in the test so it
can explain exactly which product failed.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Decide where interaction belongs {#3-make-it-interactive}

The same file should pass or fail identically in a terminal and in CI. Keep
the test unattended. If an editor needs help choosing a catalog, put that
choice in a separate [Kit prompt](../../kit/index.md) before starting the check.

## Using configuration files {#using-configuration-files}

### Create `.xec/config.yaml` {#create-xecconfigyaml}

Give the check a name and a deadline. Xec runs the test directly.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Run the configured task {#use-configuration-in-scripts}

Run `pnpm exec xec inspect tasks` and look for `check`. Preview the task,
then execute it.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

The first command shows the plan. The second runs the test and exits
successfully for the sample catalog. Change the mug's `priceCents` from
`1250` to `12.50` and run the second command again. Expect a nonzero exit.
Run `node --test test/catalog.test.mjs` to see the assertion directly.
Restore `1250` and repeat the check.

## Multi-environment automation {#multi-environment-automation}

### Local and remote execution {#local-and-remote-execution}

For CI, check out the same revision and run `pnpm install --frozen-lockfile`.
Use `pnpm exec xec run check` in the verification step of the
[GitHub Actions recipe](../../recipes/integration/github-actions.md#complete-cicd-workflow).
The recipe uses `ci` for a larger suite, so substitute this project's task name.

If the catalog lives on another host, decide which copy to
validate. A local `readFile` reads the local copy even when a script also
runs [SSH commands](../../targets/ssh/overview.md).

### Docker container automation {#docker-container-automation}

For a container test, provide Node, the test and the catalog in the same
working directory layout. Run the check inside that environment. Passing a
container name alone does not copy files or install tools.

## Parallel execution {#parallel-execution}

A second independent catalog check can live in the same test suite.
Keep publication after every required check succeeds. For separate commands
with different prerequisites, use a [pipeline](../../ops/pipeline.md).

## Best practices {#best-practices}

### 1. Preserve the failure {#1-always-handle-errors}

An uncaught assertion already fails the runner. Catch it only to add useful
context, then propagate the error.

### 2. Limit the environment {#2-use-environment-variables-safely}

The test reads public fixture data. It needs no registry or deployment token.

### 3. Give progress feedback {#3-provide-progress-feedback}

Name each test for the rule it enforces. Include the product identifier in
failures so an editor can fix the right row.

### 4. Make reruns safe {#4-make-scripts-idempotent}

The check leaves the input unchanged. Run it twice against the same file
before adding it to CI.

## Common patterns {#common-patterns}

### Cleanup on exit {#cleanup-on-exit}

If a later test creates a temporary copy, register cleanup with the test
runner as soon as the copy exists. Remove only the copy that test owns.

### Conditional execution {#conditional-execution}

Decide whether a missing catalog is an error. Here it is required, so a
failed read stops the check.

### Template with variables {#template-with-variables}

Keep the filename fixed until there is a second catalog. When you add a
[task parameter](../../commands/built-in/run.md#task-parameters), validate
the selected catalog against an allowed set.

## Troubleshooting {#troubleshooting}

### Command not found {#command-not-found}

Check `node --version` and `pnpm exec xec --version`. Use `pnpm exec xec inspect tasks`
to confirm that Xec found `check`.

### Permission denied {#permission-denied}

The runner needs read access to both files. Check their ownership and the
working directory before changing permissions.

### Debugging scripts {#debugging-scripts}

Run the Node test directly from the project root. If it passes there,
compare the task preview with the command you just ran.

## Summary {#summary}

The test owns one business rule. The task gives it a stable name and a
deadline. CI runs the same check against the revision it intends to ship.

## Next steps {#next-steps}

- [Add a typed project command using an existing Ops check](./workflow-design.md)
- [Run several checks in order](./ci-cd-pipelines.md#simple-build-pipeline)
- [Move an existing npm script](../../migration/from-npm-scripts.md)
- [Verify a package release](../../ops/release.md)
