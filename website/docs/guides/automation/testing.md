---
sidebar_position: 4
title: Test Automation
description: Run focused tests through Xec tasks and verify that failed prerequisites block later actions.
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Test Automation {#test-automation}

A useful test command lets you reproduce a failure locally and tells CI
when to stop. Test the automation itself as well. In particular, a failed
check must prevent its dependent action from running.

## Overview {#overview}

Choose the smallest interface that fits the suite.

| Need | Owner |
| --- | --- |
| Assertions, fixtures, snapshots and test reports | The existing test runner |
| A named command or ordered checks | A task in `.xec/config.yaml` |
| Options, a machine-readable plan or a dependency graph | A project command in `.xec/commands/` using Ops |
| Runtime versions, service containers and report retention | The CI provider |

## Unit Testing Automation {#unit-testing-automation}

### Basic Test Runner {#basic-test-runner}

The [CI example](./ci-cd-pipelines.md#simple-build-pipeline) defines
`ci:unit` and the containing `ci` task. In a project with the published CLI
installed, run the smallest failing suite first, then exercise the complete path.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

If a package already defines its own unit test command, point the task at
that command. Keep test runner configuration and file selection in one place.

### Test Suite Manager {#test-suite-manager}

For a dependency graph, test the observable result of a failure. With
`@xec-sh/ops` in the project's development dependencies, save this as
`.xec/tests/gate.test.mjs`. It launches a real Node process that exits with
code 7 and checks that the dependent function never runs.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Add a task to the existing `tasks` mapping in `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

The test passes when the inner pipeline fails in the expected way. Remove
`dependsOn` in a disposable copy and confirm the test detects the mistake.
Restore it before adding `- task: test:automation` to the `ci` steps.
For production checks, propagate a failed pipeline result to the caller.
The [Pipeline API](../../ops/pipeline.md) also documents cancellation and observers.

## Integration Testing {#integration-testing}

### API Testing {#api-testing}

Start a disposable instance on a unique port. Wait for the expected service
identity and readiness with a deadline. Exercise a public request, verify its
response and check any persisted effect through a second request. A port
accepting connections only proves that something is listening.

### Database Testing {#database-testing}

Give each worker a database or schema it owns. Run the real migrations and
exercise a transaction through the same driver used by the application.
For a retried write, assert the final row count and values. Record a missing
database as an unmet requirement when the job promises integration coverage.

## End-to-End Testing {#end-to-end-testing}

### Browser Testing with Playwright {#browser-testing-with-playwright}

Build once, check the generated routes and serve that same output to the
browser. Test a direct URL, reload, client navigation and keyboard focus.
Include a check before hydration if the product promises server-rendered content.

The Xec repository's `docs:build` task runs Lumen and the route check.
Its website workflow then runs the documented CLI examples and the browser
suite. The browser job provisions Chromium explicitly. Keep a trace for a
failure and remove credentials and personal data before sharing it.

### Mobile Testing {#mobile-testing}

Test the small viewport with touch input and keyboard navigation. Include an
open menu, a route change and a return to the previous page. Track physical
device coverage separately from browser emulation.

## Performance Testing {#performance-testing}

### Load Testing {#load-testing}

Keep the artifact, machine, data set and request mix fixed. Measure a baseline,
warm up the service, then run the same workload on the candidate. Separate
cold and warm samples. Report sample counts, error rate, throughput and
latency percentiles together.

### Stress Testing {#stress-testing}

Use an isolated environment and define a stop condition before increasing
concurrency. Check how the service recovers when traffic returns to normal.
Capture resource use and incomplete requests so a lower throughput cannot
look like an improvement in latency.

## Security Testing {#security-testing}

### Vulnerability Scanning {#vulnerability-scanning}

Run the project's dependency audit against the locked graph. Keep the audit
report tied to its lockfile digest. Track unavailable advisory data as an
incomplete check. A test for denied access should verify that the protected
record stayed unchanged as well as checking the response.

## Test Data Management {#test-data-management}

### Test Data Generator {#test-data-generator}

Keep synthetic data in runner fixtures. Record the seed and worker identifier
with each failure. If a test needs time to advance, inject a clock or use the
runner's time controls. Keep real clocks for deadline and cancellation tests.

## Continuous Testing {#continuous-testing}

### Watch Mode Testing {#watch-mode-testing}

Expose a separate local task for the test runner's watch command. CI needs a
finite invocation with a deadline. A watch process that has printed a passing
result still owns resources until it exits.

### Test Impact Analysis {#test-impact-analysis}

Use the workspace tool's dependency graph for affected packages. Include
dependents of changed public interfaces. A lockfile, shared configuration
or automation change can affect multiple packages, so run the wider suite
when the affected set is uncertain.

## Test Reporting {#test-reporting}

### Comprehensive Test Reporter {#comprehensive-test-reporter}

Keep the test runner's report for assertion details and use the pipeline
result to explain which stages ran.

| Field | Interpretation |
| --- | --- |
| `status` | Overall `success`, `failed` or `cancelled`. |
| `steps[].skipped` | Inspect the condition or failed prerequisite. A skip provides no passing test evidence. |
| `steps[].continued` | A failed step was allowed to continue. Review it before accepting the result. |
| `steps[].outputTruncated` | The retained output is partial. Preserve an appropriate runner report. |

## Best Practices {#best-practices}

### 1. Test Isolation {#1-test-isolation}

Create resources per run and register cleanup as soon as ownership is known.
Close clients before stopping their services. Surface cleanup failures alongside
the original test failure.

### 2. Flaky Test Management {#2-flaky-test-management}

Keep the first failure, its seed and the exact inputs. Retry a read-only
readiness check within its deadline. For a write with a lost response,
reconcile the original operation before issuing another request.

### 3. Test Parallelization {#3-test-parallelization}

Budget workers across layers. Two CI jobs running three suites with four
workers each can use 24 workers. Set limits where the work is scheduled and
measure database connections, memory and disk contention.

## Troubleshooting {#troubleshooting}

### Common Issues {#common-issues}

| Symptom | Diagnostic |
| --- | --- |
| A dependent action ran after failure | Check its `dependsOn` names and any `continueOnError` setting. |
| The task hangs after passing tests | Check watch mode, open sockets and teardown hooks. |
| A timed function keeps running | Pass `ctx.signal` to the awaited operation and wait for cleanup. Function steps require cooperation. |
| Browser passes against old output | Check the served directory and the revision from the build step. |

## Next Steps {#next-steps}

- [Test project commands](../../commands/custom/command-testing.md)
- [GitHub Actions integration](../../recipes/integration/github-actions.md)
- [Rehearse a deployment failure](./deployment.md#simple-file-based-deployment)

## Summary {#summary}

A useful test report identifies the failing assertion, the work that was
skipped and the resources still requiring cleanup. Exercise that reporting
path before trusting it to gate a deployment.
