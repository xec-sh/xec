---
title: GitLab CI Integration Recipe
description: Reuse a locked Xec verification task and keep production access in a separate GitLab job.
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI Integration Recipe {#gitlab-ci-integration-recipe}

## Implementation Reference {#implementation-reference}

The [run command](../../commands/built-in/run.md) executes the project task.
For explicit dependencies between operations in a job, use the
[Pipeline API](../../ops/pipeline.md).

## Overview {#overview}

Declare the [shared ci task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
in `.xec/config.yaml`. This example uses npm. Commit the
[project registry settings](../../introduction/installation.md#project-installation),
`package.json` with an exact CLI dependency and `package-lock.json`. GitLab
provides runners, job artifacts, protected variables and scheduling.

## Basic GitLab CI Configuration {#basic-gitlab-ci-configuration}

### Simple Pipeline with Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Pin the selected runner image digest for immutable CI inputs. Validate workflow changes with [GitLab’s CI configuration tools](https://docs.gitlab.com/ci/yaml/).

## Advanced Pipeline Configuration {#advanced-pipeline-configuration}

### Multi-Environment Deployment {#multi-environment-deployment}

The example below assumes a protected project command named `activate`.
Register it only when an artifact producer can supply the approved release
and its digest. The verification task above runs tests and creates no release.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

The command must reject missing release evidence and verify the artifact
before activation. Configure protected credentials and the deployment
environment before enabling the job. The resource group serializes jobs
within this project.

## GitLab Runner Configuration {#gitlab-runner-configuration}

### Docker Executor Setup {#docker-executor-setup}

Select a maintained Node 24 runner image with the tools required by the job. A Node image does not automatically include Docker, kubectl, Helm or cloud CLIs. Provision those through the runner’s reviewed image rather than installing mutable tools inside every script.

### Kubernetes Executor {#kubernetes-executor}

The runner owns its pod identity and resource limits. Grant the job only the namespace access its deployment requires. Do not mount an unrestricted host Docker socket or cluster-admin kubeconfig simply to run Xec.

## Secret Management {#secret-management}

### Using GitLab CI Variables {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Use protected, masked or file variables for credentials as appropriate; do not print their values or dump the process environment.

### Vault Integration {#vault-integration}

Use the runner’s configured external-secret integration to materialize a limited credential. Xec consumes the resulting file or environment variable. Token exchange, audience and trust policy belong to that integration; a script must not invent an unauthenticated Vault read path.

## Monitoring and Notifications {#monitoring-and-notifications}

### Pipeline Status Notifications {#pipeline-status-notifications}

Prefer the provider’s notification integration. A custom webhook must check its response and keep the URL out of logs:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Run this in the provider’s finalization phase; do not let a successful notification replace the original job failure.

## Caching Strategies {#caching-strategies}

### Efficient Caching Configuration {#efficient-caching-configuration}

Cache package-manager downloads using the lockfile key, as above. Keep credentials and mutable deployment state out of the cache. A restored cache does not replace the lockfile installation or artifact verification.

## Performance Optimization {#performance-optimization}

### Parallel Job Execution {#parallel-job-execution}

Use GitLab jobs for independent OS/runtime or test shards, and the shared Xec `Pipeline` for steps within a job. Avoid multiplying both levels of concurrency beyond runner capacity.

## GitLab-Specific Features {#gitlab-specific-features}

### Merge Request Pipelines {#merge-request-pipelines}

Run verification on merge requests without exposing production credentials. A merge request pipeline is not authorization to deploy its source to a protected environment.

### Dynamic Child Pipelines {#dynamic-child-pipelines}

Generate child configuration only from reviewed repository data and validate it with GitLab’s parser. Keep Xec task execution in the child job’s explicit script entry point; do not evaluate arbitrary configuration as JavaScript.

## Xec Configuration for GitLab {#xec-configuration-for-gitlab}

After installing with `npm ci`, preview the same task from the project root.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Keep the list of checks in the task. The GitLab job defines when it runs and
who may consume its results.

## Performance Characteristics {#performance-characteristics}

### Pipeline Performance {#pipeline-performance}

Measure install, build, test and delivery durations separately. Reuse an accepted artifact after verification instead of repeating the build during publication.

### Job Execution {#job-execution}

Set provider job deadlines and operation timeouts based on measured work. Cancellation must await owned process cleanup before another job reuses the same installation.

## Troubleshooting {#troubleshooting}

### Common Issues {#common-issues}

A missing CLI indicates an incomplete lockfile installation. A target-resolution failure indicates missing project configuration. A cloud authorization failure belongs to the job’s credential contract. Diagnose the failed layer rather than retrying the entire deployment.

## Related Recipes {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js Deployment](../deployment/node-app-deploy.md)

## See Also {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Configuration](../../configuration/overview.md)
