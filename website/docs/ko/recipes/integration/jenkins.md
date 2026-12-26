---
title: "Jenkins 통합 레시피"
description: "선언적(declarative) 및 스크립트(scripted) Jenkins 파이프라인에서 동일한 Xec 검증 작업을 사용합니다."
slug: "/ko/docs/recipes/integration/jenkins"
locale: "ko"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins 통합 레시피 {#jenkins-integration-recipe}

## 구현 레퍼런스 {#implementation-reference}

`apps/xec/src/commands/run.ts`는 스크립트 진입점을 구현하며, `packages/ops/src/pipeline/index.ts`는 공유 단계와 결과를 제공합니다.

## 개요 {#overview}

Jenkins는 에이전트, 자격 증명 및 작업 경계를 선택합니다. 개발자와 Jenkins가
하나의 검사 목록을 공유하려면 [공유 ci 작업](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)을
사용하세요. 아래 파이프라인 스타일 중 하나를 선택하세요.

## 선언적 파이프라인 {#declarative-pipeline}

### 기본 Jenkins 파이프라인 {#basic-jenkins-pipeline}

Node 24 및 필요한 도구가 있는 `node24` 레이블 에이전트를 프로비저닝하세요.
이 예제는 npm을 사용합니다. [프로젝트 레지스트리 설정](../../introduction/installation.md#project-installation),
고정된 `@xec-sh/cli` 의존성 및 npm 잠금 파일(lockfile)을 커밋하세요.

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

이 예제는 Unix 에이전트 단계를 사용합니다. Windows 에이전트에서는 Jenkins의 `bat` 또는 `powershell` 단계를 사용하세요. 설치된 지시문과 플러그인에 대해서는 [Jenkins 파이프라인 구문](https://www.jenkins.io/doc/book/pipeline/syntax/)을 참조하세요.

## Docker를 사용하는 고급 파이프라인 {#advanced-pipeline-with-docker}

### 다단계 Docker 파이프라인 {#multi-stage-docker-pipeline}

애플리케이션이 실제로 이미지를 빌드하거나 배포할 때는 검토된 Docker 지원 에이전트를 사용하세요. 이미지 다이제스트와 아티팩트 승인 로직은 애플리케이션의 Xec 배포 스크립트에 두세요. 컨테이너 내부에서 Xec를 실행한다고 해서 호스트 Docker 데몬에 대한 안전한 접근 권한이 자동으로 부여되지는 않습니다.

## 스크립트 파이프라인 {#scripted-pipeline}

### 동적 파이프라인 생성 {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

동적으로 선택된 단계는 검토된 프로젝트 데이터로 제한하세요. 풀 리퀘스트 텍스트로 셸 소스 코드를 구성하지 마세요.

## Jenkins 공유 라이브러리 {#jenkins-shared-library}

### Xec 파이프라인 라이브러리 {#xec-pipeline-library}

에이전트 선택과 자격 증명 바인딩은 공유 라이브러리에 두세요. 체크아웃된 프로젝트에서
`npx --no-install xec run ci`를 호출하세요. 그러면 검사를 변경할 때 프로젝트
저장소에서 한 번만 검토하면 됩니다.

## Blue Ocean 파이프라인 {#blue-ocean-pipeline}

### 시각적 파이프라인 구성 {#visual-pipeline-configuration}

설치, 검증, 활성화 등 의미 있는 경계에 따라 Jenkins 스테이지 이름을 지정하세요. Xec의 구조화된 파이프라인 이벤트는 스테이지 내부의 단계를 설명합니다. 뷰어는 실행 계약이 아니라 표시 방식을 변경합니다.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### Xec 작업에 JCasC 사용 {#jcasc-with-xec-jobs}

설치된 Jenkins Configuration as Code 및 작업 플러그인을 통해 에이전트 레이블, 자격 증명 및 작업 구성을 관리하세요. Xec는 별도의 JCasC 스키마를 제공하지 않습니다. 해당 컨트롤러의 정확한 플러그인 버전에 대해 구성의 유효성을 검사하세요.

## 자격 증명 관리 {#credentials-management}

### Jenkins 자격 증명 사용 {#using-jenkins-credentials}

별도의 보호된 작업에서 승인된 [프로젝트 명령](../../commands/custom/creating-commands.md)을
실행하는 동안에만 자격 증명을 바인딩하세요. 이 예제에서는 검토된 스테이징 릴리스를
검증하는 프로젝트 정의 `activate` 명령이 있다고 가정합니다. 신뢰할 수 없는 체크아웃에서는
절대로 이 작업을 실행하지 마세요.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

이 명령은 `process.env.DEPLOY_TOKEN`을 읽으며 로그에 노출되지 않도록 유지해야 합니다. 배포 권한은 여전히 구성된 공급자에게 있습니다.

## 성능 모니터링 {#performance-monitoring}

### 파이프라인 메트릭 수집 {#pipeline-metrics-collection}

검증 스테이지의 소요 시간과 종료 상태를 기록하세요. 작업이 이미
[Ops 파이프라인](../../ops/pipeline.md)을 사용하는 경우, 실행 결과에는
`duration`, `status` 및 단계별 세부 정보도 포함됩니다. 원래 호출에서 이러한 정보를
수집하세요. 메트릭 업로드가 성공하더라도 실패 결과는 보존하세요.

## Xec와 함께 Jenkins 에이전트 사용 {#jenkins-agents-with-xec}

### Docker 에이전트 구성 {#docker-agent-configuration}

검토된 Node 24 베이스에서 에이전트 이미지를 빌드하고 Jenkins에서 다이제스트를 고정하세요. 작업 내에서 잠금 파일을 사용해 프로젝트 의존성을 설치하세요. SSH, 레지스트리 및 클라우드 자격 증명은 이미지 외부에 보관하세요.

### Kubernetes 에이전트 {#kubernetes-agent}

Jenkins Kubernetes 플러그인이 에이전트 파드를 소유합니다. 서비스 계정은 작업에 필요한 접근 권한과 일치해야 하며, 리소스 제한은 선언된 동시성을 반영해야 합니다. Kubernetes 에이전트가 자동으로 배포 대상이 되는 것은 아닙니다.

## Jenkins용 Xec 구성 {#xec-configuration-for-jenkins}

에이전트 구성을 변경하기 전에 동일한 Node 버전으로 저장소 루트에서 작업을 재현하세요.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

`ci`가 누락된 경우 작업 선언과 작업 디렉터리를 확인하세요.

## 성능 특성 {#performance-characteristics}

### 파이프라인 성능 {#pipeline-performance}

패키지 설치, 컴파일, 테스트 및 전송을 별도로 측정하세요. 자격 증명이나 가변적인 설치 상태는 캐시하지 말고 검증된 아티팩트와 패키지 다운로드 캐시만 재사용하세요.

### 최적화 팁 {#optimization-tips}

에이전트 용량 내에서 독립적인 검증 작업을 병렬화하세요. 하나의 설치에 대한 변경 작업은 직렬화하세요. 동일한 머신에서 Jenkins 매트릭스와 제한 없는 내부 워커 풀을 동시에 실행하지 마세요.

## 문제 해결 {#troubleshooting}

### 자주 발생하는 문제 {#common-issues}

에이전트 Node 버전, 잠금 파일 설치, 프로젝트 루트 및 공급자 자격 증명 범위를 확인하세요. 작업이 중단된 경우, 소유된 정리가 완료될 때까지 기다린 후 배포를 다시 시작하기 전에 대상의 기록된 상태를 검사하세요.

## 관련 레시피 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker 배포](../deployment/docker-deploy.md)

## 참고 항목 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [CLI Run 명령](../../commands/built-in/run.md)
