---
sidebar_position: 2
title: Building CI/CD Pipelines
description: Run one Xec task locally and in CI, test its failure path and pass an accepted artifact to deployment.
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Building CI/CD Pipelines {#building-cicd-pipelines}

Give contributors and the CI runner the same command, `pnpm exec xec run ci`.
Start with an ordered task. Add a project command when you need a typed interface,
a dependency graph or a machine-readable report.

## Why Xec for CI/CD? {#why-xec-for-cicd}

A reviewer should be able to reproduce a failed job from the same commit and
lockfile. The repository defines what to check. The CI provider supplies the
runner, event, permissions and artifact storage. A package build system such
as Turbo can still own workspace ordering and caching.

## Basic Pipeline Structure {#basic-pipeline-structure}

### Simple Build Pipeline {#simple-build-pipeline}

Use a Node project with `src/index.mjs` and `test/unit.test.mjs`. If you have
just finished the [catalog check](./first-automation.md), you can keep its
`check` task and use `task: check` in place of the unit test step below.
For the example as written, both files are required. Follow
[project installation](../../introduction/installation.md#project-installation)
to pin the published CLI and commit the lockfile. Merge the following tasks
into `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Run from the repository root. On a fresh checkout, install the locked dependencies first.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

The preview describes the configured steps without running the tests. To check
failure handling in a disposable copy, introduce a syntax error in `src/index.mjs`.
The command must fail before the test runner starts. Fix the error and rerun.
To isolate a failing suite, use `pnpm exec xec run ci:unit`.

### Pipeline with Stages {#pipeline-with-stages}

Steps run in order and stop on an unhandled failure by default. Give each child task a timeout if its executable needs a specific deadline.
Set a separate budget for the whole CI job.
If your project already has a build command, call it once in the task after the
checks. For a workspace with a build graph, let its build tool resolve prerequisites.

Use [multi-step tasks](../../configuration/tasks/multi-step-tasks.md) for
ordered checks or independent groups. For dependencies between particular
steps, use `Pipeline` from `@xec-sh/ops/pipeline` inside a project command.
The [testing example](./testing.md#test-suite-manager) demonstrates how to
test a dependency failure without a CI runner.

## GitHub Actions Integration {#github-actions-integration}

### Xec-Powered GitHub Action {#xec-powered-github-action}

The [GitHub Actions recipe](../../recipes/integration/github-actions.md#complete-cicd-workflow)
checks out the source, provisions the toolchain, installs from the frozen
lockfile and runs `ci`. A change to the suite belongs in the task.

### CI Pipeline Script {#ci-pipeline-script}

For an example with options, the Xec repository registers `verify` in
`.xec/commands/verify.ts`. In a checkout of Xec with its dependencies installed,
inspect both plans.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

The local plan checks project types and exercises the verification command
and introductory examples. The CI plan adds package build and release
fixtures. Run either plan by removing `--dry-run`. Both commands stop on
failure. `pnpm exec xec verify --audit` is a separate online check against
OSV. Preview it with `--audit --dry-run` before using it in a restricted job.
These options
belong to this repository's command. Define your own commands under
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Multi-Environment Deployments {#multi-environment-deployments}

### Progressive Deployment Pipeline {#progressive-deployment-pipeline}

1. Build the candidate once. Record the source commit, toolchain and artifact digest.
2. Test the actual artifact. Keep the results with its digest.
3. Require approval for the intended target and previous revision. Verify the
   digest after transfer and before activation.
4. Check the serving revision and health on the first target before admitting
   the rest. [Rehearse a failed canary locally](./deployment.md#simple-file-based-deployment).

## Docker-Based CI/CD {#docker-based-cicd}

### Building and Testing in Containers {#building-and-testing-in-containers}

Use a reviewed build image and a workspace isolated per job. Run the same
task inside the image. Keep native dependencies separate across OS, architecture
and runtime versions. A smoke test of the final image should start its real
entry point and verify readiness before the job records the image digest.

### Kubernetes Deployment Pipeline {#kubernetes-deployment-pipeline}

Give a protected deployment job the accepted image digest and the exact cluster,
namespace and workload. Let the cluster controller perform the rollout. Observe
the requested generation and ready replicas before marking the job successful.
Keep deployment credentials out of pull-request jobs.

## Advanced Pipeline Features {#advanced-pipeline-features}

### Conditional Execution {#conditional-execution}

In `Pipeline`, a false `condition` produces a successful skipped step. Downstream
steps can still run. A failed prerequisite normally skips its dependents with
`success: false`. When an approval is mandatory, require positive evidence
before the deployment action. A skipped check cannot supply it.

### Matrix Testing {#matrix-testing}

Use a provider matrix to provision different Node versions or operating systems.
Use a Pipeline `matrix` for input combinations that can share a runner.
Variants run sequentially within their step group. The `concurrency` option
limits simultaneous groups.

### Pipeline Monitoring {#pipeline-monitoring}

`Pipeline.run` accepts an `onEvent` observer for `step-start`, `step-output`
and `step-complete`. Keep sensitive output out of logs. A failed observer
can reject the run. For returned results check `success`, `status` and the
individual steps before accepting an artifact.

## Integration with CI/CD Platforms {#integration-with-cicd-platforms}

### GitLab CI Integration {#gitlab-ci-integration}

In a job with the pinned Node and pnpm available, use the frozen install and
`pnpm exec xec run ci` as the two job commands. Keep disposable reports in
the job's artifact directory and scope any protected variables to deployment.

### Jenkins Pipeline {#jenkins-pipeline}

Use the same commands in a clean agent workspace. Let the shell step propagate
the exit status. If the job captures a numeric status, explicitly fail the
stage on a nonzero value. Collect reports in the job's finalization phase.

## Best Practices {#best-practices}

### 1. Pipeline as Code {#1-pipeline-as-code}

Review the task, project commands and lockfile together. Make the shortest
reproduction command part of the failing job's output.

### 2. Environment Configuration {#2-environment-configuration}

Declare runtime versions and service requirements. Reserve separate ports,
temporary directories and database names for concurrent runs.

### 3. Secrets Management {#3-secrets-management}

Use anonymous reads for public dependencies. Supply a publisher identity only
to the protected upload operation. Treat code from a pull request as untrusted.

### 4. Artifact Management {#4-artifact-management}

Keep accepted bytes and their verification records through retries. For package
releases, use the [Ops release API](../../ops/release.md) to prepare, publish
and reconcile the same batch. A cache hit alone cannot establish acceptance.

## Troubleshooting {#troubleshooting}

### Common Issues {#common-issues}

| Symptom | First check |
| --- | --- |
| Task missing | Confirm the checkout root and the task name in `.xec/config.yaml`. |
| Preview passed but execution failed | Inspect the first actual command, installed tools and test fixtures. |
| A required check was skipped | Examine the dependency result, conditions and cancellation status. |
| Activation timed out | Read the original operation and serving revision before considering a retry. |

## Next Steps {#next-steps}

- [Design a project workflow](./workflow-design.md)
- [Test automation](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## Summary {#summary}

The same repository command should reproduce a CI failure locally. Deployment
takes the verified output of that command and records what reached each target.
