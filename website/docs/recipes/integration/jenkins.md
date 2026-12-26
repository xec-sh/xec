---
title: Jenkins Integration Recipe
description: Use the same Xec verification task in declarative and scripted Jenkins pipelines.
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins Integration Recipe {#jenkins-integration-recipe}

## Implementation Reference {#implementation-reference}

`apps/xec/src/commands/run.ts` implements the script entry point; `packages/ops/src/pipeline/index.ts` provides shared steps and outcomes.

## Overview {#overview}

Jenkins selects agents, credentials and job boundaries. Use the
[shared ci task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
to give developers and Jenkins one list of checks. Choose either pipeline
style below.

## Declarative Pipeline {#declarative-pipeline}

### Basic Jenkins Pipeline {#basic-jenkins-pipeline}

Provision an agent labelled `node24` with Node 24 and the required tools.
These examples use npm. Commit the [project registry settings](../../introduction/installation.md#project-installation),
a pinned `@xec-sh/cli` dependency and the npm lockfile.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

This example uses Unix agent steps. Use Jenkins’ `bat` or `powershell` step on a Windows agent. See the [Jenkins pipeline syntax](https://www.jenkins.io/doc/book/pipeline/syntax/) for installed directives and plugins.

## Advanced Pipeline with Docker {#advanced-pipeline-with-docker}

### Multi-Stage Docker Pipeline {#multi-stage-docker-pipeline}

Use a reviewed Docker-capable agent when the application actually builds or deploys images. Keep the image digest and artifact acceptance in the application’s Xec deployment script. Running Xec inside a container does not automatically grant safe access to the host Docker daemon.

## Scripted Pipeline {#scripted-pipeline}

### Dynamic Pipeline Generation {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Keep dynamically selected stages restricted to reviewed project data. Do not construct shell source from pull-request text.

## Jenkins Shared Library {#jenkins-shared-library}

### Xec Pipeline Library {#xec-pipeline-library}

Keep agent selection and credential binding in the shared library. Call
`npx --no-install xec run ci` from the checked-out project. Changing the
checks then requires one review in the project repository.

## Blue Ocean Pipeline {#blue-ocean-pipeline}

### Visual Pipeline Configuration {#visual-pipeline-configuration}

Name Jenkins stages after meaningful boundaries such as installation, verification and activation. Xec’s structured pipeline events describe steps inside a stage. A viewer changes presentation, not the execution contract.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC with Xec Jobs {#jcasc-with-xec-jobs}

Manage agent labels, credentials and job configuration through the installed Jenkins Configuration as Code and job plugins. Xec does not provide a separate JCasC schema. Validate the configuration against the exact plugin versions on that controller.

## Credentials Management {#credentials-management}

### Using Jenkins Credentials {#using-jenkins-credentials}

In a separate protected job, bind credentials only while running the
approved [project command](../../commands/custom/creating-commands.md).
This example assumes a project-defined `activate` command that verifies a
reviewed staging release. Never run this job on an untrusted checkout.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

The command reads `process.env.DEPLOY_TOKEN` and must keep it out of logs. Deployment permissions still belong to the configured provider.

## Performance Monitoring {#performance-monitoring}

### Pipeline Metrics Collection {#pipeline-metrics-collection}

Record the duration and exit status of the verification stage. When the job
already uses an [Ops pipeline](../../ops/pipeline.md), its run result also
includes `duration`, `status` and a per-step breakdown. Collect these from the
original invocation. Preserve a failed outcome if metrics upload succeeds.

## Jenkins Agents with Xec {#jenkins-agents-with-xec}

### Docker Agent Configuration {#docker-agent-configuration}

Build the agent image from a reviewed Node 24 base and pin its digest in Jenkins. Install project dependencies with the lockfile in the job. Keep SSH, registry and cloud credentials outside the image.

### Kubernetes Agent {#kubernetes-agent}

The Jenkins Kubernetes plugin owns the agent pod. Its service account must match the job’s required access, and its resource limits should reflect the declared concurrency. A Kubernetes agent is not automatically a deployment target.

## Xec Configuration for Jenkins {#xec-configuration-for-jenkins}

Before changing agent configuration, reproduce the job from the repository
root on the same Node version.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

If `ci` is missing, check the task declaration and working directory.

## Performance Characteristics {#performance-characteristics}

### Pipeline Performance {#pipeline-performance}

Measure package installation, compilation, tests and transfer separately. Reuse verified artifacts and package-download caches without caching credentials or mutable installation state.

### Optimization Tips {#optimization-tips}

Parallelize independent verification jobs within agent capacity. Serialize mutations to one installation. Do not run both a Jenkins matrix and an unbounded inner worker pool over the same machine.

## Troubleshooting {#troubleshooting}

### Common Issues {#common-issues}

Verify agent Node version, lockfile installation, project root and provider credential scope. If a job is interrupted, wait for owned cleanup and inspect the target’s recorded state before restarting a deployment.

## Related Recipes {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker Deployment](../deployment/docker-deploy.md)

## See Also {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [CLI Run Command](../../commands/built-in/run.md)
