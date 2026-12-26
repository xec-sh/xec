---
title: "GitLab CI 연동 레시피"
description: "잠긴 Xec 검증 작업을 재사용하고 프로덕션 액세스는 별도의 GitLab 작업에 격리합니다."
slug: "/ko/docs/recipes/integration/gitlab-ci"
locale: "ko"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI 연동 레시피 {#gitlab-ci-integration-recipe}

## 구현 참조 {#implementation-reference}

[run 명령](../../commands/built-in/run.md)은 프로젝트 작업을 실행합니다.
하나의 작업(job) 내에서 연산 간 명시적인 종속성을 정의하려면 [Pipeline API](../../ops/pipeline.md)를 사용하세요.

## 개요 {#overview}

`.xec/config.yaml`에 [공유 ci 작업](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)을 선언합니다. 이 예제에서는 npm을 사용합니다. [프로젝트 레지스트리 설정](../../introduction/installation.md#project-installation), 정확한 CLI 종속성이 명시된 `package.json`, 그리고 `package-lock.json`을 커밋하세요. GitLab은 러너(runner), 작업 아티팩트, 보호된 변수 및 스케줄링을 제공합니다.

## 기본 GitLab CI 구성 {#basic-gitlab-ci-configuration}

### Xec를 사용한 간단한 파이프라인 {#simple-pipeline-with-xec}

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

변경 불가능한 CI 입력을 위해 선택한 러너 이미지 다이제스트를 고정(pin)하세요. 워크플로 변경 사항은 [GitLab CI 구성 도구](https://docs.gitlab.com/ci/yaml/)로 검증하세요.

## 고급 파이프라인 구성 {#advanced-pipeline-configuration}

### 다중 환경 배포 {#multi-environment-deployment}

아래 예제는 `activate`라는 이름의 보호된 프로젝트 명령을 가정합니다.
아티팩트 생성기가 승인된 릴리스와 그 다이제스트를 제공할 수 있는 경우에만 이를 등록하세요. 위의 검증 작업은 테스트를 실행할 뿐 릴리스를 생성하지 않습니다.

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

이 명령은 릴리스 증거가 누락된 경우 거부해야 하며, 활성화 전에 아티팩트를 검증해야 합니다. 작업을 활성화하기 전에 보호된 자격 증명과 배포 환경을 구성하세요. 리소스 그룹(resource group)은 이 프로젝트 내에서 작업을 직렬화합니다.

## GitLab 러너 구성 {#gitlab-runner-configuration}

### Docker 실행기 설정 {#docker-executor-setup}

작업에 필요한 도구가 포함된, 유지 관리되는 Node 24 러너 이미지를 선택하세요. Node 이미지에는 Docker, kubectl, Helm 또는 클라우드 CLI가 자동으로 포함되어 있지 않습니다. 모든 스크립트 내부에서 변경 가능한 도구를 매번 설치하지 말고 검토된 러너 이미지를 통해 프로비저닝하세요.

### Kubernetes 실행기 {#kubernetes-executor}

러너는 파드 ID와 리소스 제한을 소유합니다. 작업에는 배포에 필요한 네임스페이스 액세스 권한만 부여하세요. 단순히 Xec를 실행하기 위해 제한 없는 호스트 Docker 소켓이나 cluster-admin kubeconfig를 마운트하지 마세요.

## 시크릿 관리 {#secret-management}

### GitLab CI 변수 사용 {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

자격 증명에는 필요에 따라 보호됨(protected), 마스킹됨(masked) 또는 파일(file) 변수를 사용하고, 값을 출력하거나 프로세스 환경을 덤프하지 마세요.

### Vault 연동 {#vault-integration}

제한된 자격 증명을 구체화(materialize)하려면 러너에 구성된 외부 시크릿 연동을 사용하세요. Xec는 결과 파일이나 환경 변수를 소비합니다. 토큰 교환, 대상(audience) 및 신뢰 정책은 해당 연동에 속하며, 스크립트가 인증되지 않은 Vault 읽기 경로를 임의로 만들어서는 안 됩니다.

## 모니터링 및 알림 {#monitoring-and-notifications}

### 파이프라인 상태 알림 {#pipeline-status-notifications}

제공업체의 기본 알림 연동을 사용하는 것이 좋습니다. 사용자 지정 웹훅을 사용할 때는 응답을 확인하고 URL이 로그에 남지 않도록 하세요:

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

제공업체의 최종 처리(finalization) 단계에서 이를 실행하며, 알림 성공이 원래의 작업 실패를 덮어쓰지 않도록 하세요.

## 캐싱 전략 {#caching-strategies}

### 효율적인 캐싱 구성 {#efficient-caching-configuration}

위와 같이 락파일 키를 사용하여 패키지 관리자 다운로드를 캐싱하세요. 자격 증명과 변경 가능한 배포 상태는 캐시에 넣지 마세요. 복원된 캐시가 락파일 설치나 아티팩트 검증을 대체하지는 않습니다.

## 성능 최적화 {#performance-optimization}

### 병렬 작업 실행 {#parallel-job-execution}

독립적인 OS/런타임 또는 테스트 샤드에는 GitLab 작업을 사용하고, 작업 내의 단계에는 공유 Xec `Pipeline`을 사용하세요. 두 수준의 동시성을 러너 용량을 초과하여 곱셈식으로 늘리지 마세요.

## GitLab 전용 기능 {#gitlab-specific-features}

### 병합 요청 파이프라인 {#merge-request-pipelines}

프로덕션 자격 증명을 노출하지 않고 병합 요청(Merge Request)에 대한 검증을 실행하세요. 병합 요청 파이프라인은 해당 소스를 보호된 환경에 배포할 수 있는 권한이 아닙니다.

### 동적 하위 파이프라인 {#dynamic-child-pipelines}

검토된 리포지토리 데이터에서만 하위 구성을 생성하고 GitLab 파서로 검증하세요. Xec 작업 실행은 하위 작업의 명시적인 스크립트 진입점에 유지하고, 임의의 구성을 JavaScript로 평가하지 마세요.

## GitLab용 Xec 구성 {#xec-configuration-for-gitlab}

`npm ci`로 설치한 후 프로젝트 루트에서 동일한 작업을 미리보기(preview)합니다.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

검사 목록은 작업에 유지하세요. GitLab 작업은 언제 실행할지, 누가 결과를 소비할 수 있는지를 정의합니다.

## 성능 특성 {#performance-characteristics}

### 파이프라인 성능 {#pipeline-performance}

설치, 빌드, 테스트 및 배포 소요 시간을 별도로 측정하세요. 게시 중에 빌드를 반복하지 말고 검증 후 승인된 아티팩트를 재사용하세요.

### 작업 실행 {#job-execution}

측정된 작업을 기준으로 제공업체 작업 기한과 연산 타임아웃을 설정하세요. 취소 시에는 다른 작업이 동일한 설치 환경을 재사용하기 전에 소유된 프로세스의 정리가 완료될 때까지 기다려야 합니다.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

CLI가 없으면 락파일 설치가 불완전한 것입니다. 대상 해석 실패는 프로젝트 구성이 누락되었음을 나타냅니다. 클라우드 권한 부여 실패는 작업의 자격 증명 계약에 속합니다. 전체 배포를 다시 시도하기보다는 실패한 계층을 진단하세요.

## 관련 레시피 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js 배포](../deployment/node-app-deploy.md)

## 참고 항목 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [구성](../../configuration/overview.md)
