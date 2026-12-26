---
sidebar_position: 2
title: "CI/CD 파이프라인 구축"
description: "로컬과 CI에서 동일한 Xec 태스크를 실행하고, 실패 경로를 테스트하며, 검증 통과 아티팩트를 배포로 전달합니다."
slug: "/ko/docs/guides/automation/ci-cd-pipelines"
locale: "ko"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# CI/CD 파이프라인 구축 {#building-cicd-pipelines}

기여자와 CI 러너 모두에게 동일한 명령인 `pnpm exec xec run ci`를 제공하십시오. 먼저 순서가 지정된 태스크로 시작하고, 타입이 지정된 인터페이스, 종속성 그래프 또는 기계가 읽을 수 있는 보고서가 필요할 때 프로젝트 명령을 추가하십시오.

## 왜 CI/CD에 Xec를 사용하나요? {#why-xec-for-cicd}

리뷰어는 동일한 커밋과 잠금 파일(lockfile)로 실패한 작업을 재현할 수 있어야 합니다. 저장소는 무엇을 검사할지 정의하고, CI 공급자는 러너, 이벤트, 권한 및 아티팩트 스토리지를 제공합니다. Turbo와 같은 패키지 빌드 시스템은 여전히 워크스페이스 순서 지정과 캐싱을 담당할 수 있습니다.

## 기본 파이프라인 구조 {#basic-pipeline-structure}

### 간단한 빌드 파이프라인 {#simple-build-pipeline}

`src/index.mjs`와 `test/unit.test.mjs`가 있는 Node 프로젝트를 사용합니다. [카탈로그 검사](./first-automation.md)를 방금 마쳤다면, 해당 `check` 태스크를 유지하고 아래의 단위 테스트 단계 대신 `task: check`를 사용할 수 있습니다. 작성된 예제 그대로 실행하려면 두 파일이 모두 필요합니다. [프로젝트 설치](../../introduction/installation.md#project-installation)를 따라 게시된 CLI 버전을 고정하고 잠금 파일을 커밋하십시오. 다음 태스크를 `.xec/config.yaml`에 병합하십시오.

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

저장소 루트에서 실행하십시오. 새로 체크아웃한 환경에서는 잠긴 종속성을 먼저 설치하십시오.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

미리보기(preview)는 테스트를 실행하지 않고 구성된 단계만 설명합니다. 임시 복사본에서 실패 처리를 확인하려면 `src/index.mjs`에 구문 오류를 넣어 보십시오. 테스트 러너가 시작되기 전에 명령이 실패해야 합니다. 오류를 수정하고 다시 실행하십시오. 실패한 스위트만 격리해 실행하려면 `pnpm exec xec run ci:unit`을 사용하십시오.

### 단계별 파이프라인 {#pipeline-with-stages}

단계들은 순서대로 실행되며 기본적으로 처리되지 않은 실패 시 중단됩니다. 실행 파일에 특정 데드라인이 필요한 경우 각 하위 태스크에 타임아웃을 지정하십시오. 전체 CI 작업에는 별도의 시간 예산을 설정하십시오. 프로젝트에 이미 빌드 명령이 있다면 검사 이후 태스크에서 한 번만 호출하십시오. 빌드 그래프가 있는 워크스페이스의 경우 빌드 도구가 선행 조건을 해결하도록 두십시오.

순서가 지정된 검사나 독립적인 그룹에는 [다단계 태스크](../../configuration/tasks/multi-step-tasks.md)를 사용하십시오. 특정 단계 간의 종속성이 필요할 때는 프로젝트 명령 내부에서 `@xec-sh/ops/pipeline`의 `Pipeline`을 사용하십시오. [테스트 예제](./testing.md#test-suite-manager)는 CI 러너 없이 종속성 실패를 테스트하는 방법을 보여줍니다.

## GitHub Actions 연동 {#github-actions-integration}

### Xec 기반 GitHub Action {#xec-powered-github-action}

[GitHub Actions 레시피](../../recipes/integration/github-actions.md#complete-cicd-workflow)는 소스를 체크아웃하고, 툴체인을 프로비저닝하며, 고정된 잠금 파일에서 설치한 뒤 `ci`를 실행합니다. 스위트 변경 사항은 태스크에 정의합니다.

### CI 파이프라인 스크립트 {#ci-pipeline-script}

옵션을 사용하는 예제로, Xec 저장소는 `.xec/commands/verify.ts`에 `verify`를 등록합니다. 종속성이 설치된 Xec 체크아웃에서 두 계획을 모두 확인해 보십시오.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

로컬 계획은 프로젝트 타입을 검사하고 검증 명령 및 입문 예제를 실행합니다. CI 계획에는 패키지 빌드와 릴리스 픽스처가 추가됩니다. `--dry-run`을 제거하면 각 계획을 실행할 수 있습니다. 두 명령 모두 실패 시 중단됩니다. `pnpm exec xec verify --audit`은 OSV에 대한 별도의 온라인 검사입니다. 제한된 작업에서 사용하기 전에 `--audit --dry-run`으로 미리 확인하십시오. 이 옵션들은 해당 저장소의 명령에 속합니다. [`.xec/commands`](../../commands/custom/creating-commands.md) 아래에 직접 명령을 정의할 수 있습니다.

## 다중 환경 배포 {#multi-environment-deployments}

### 점진적 배포 파이프라인 {#progressive-deployment-pipeline}

1. 후보(candidate)를 한 번만 빌드합니다. 소스 커밋, 툴체인 및 아티팩트 다이제스트를 기록합니다.
2. 실제 아티팩트를 테스트합니다. 다이제스트와 함께 결과를 보관합니다.
3. 의도한 대상과 이전 리비전에 대한 승인을 요구합니다. 전송 후 활성화 전에 다이제스트를 검증합니다.
4. 나머지 대상을 허용하기 전에 첫 번째 대상에서 서비스 중인 리비전과 상태를 확인합니다. [로컬에서 카나리아 실패를 연습해 보십시오](./deployment.md#simple-file-based-deployment).

## Docker 기반 CI/CD {#docker-based-cicd}

### 컨테이너에서 빌드 및 테스트 {#building-and-testing-in-containers}

검토된 빌드 이미지와 작업별로 격리된 워크스페이스를 사용하십시오. 이미지 내부에서 동일한 태스크를 실행하십시오. OS, 아키텍처 및 런타임 버전별로 네이티브 종속성을 분리해 유지하십시오. 최종 이미지의 스모크 테스트는 실제 진입점을 시작하고 이미지 다이제스트를 기록하기 전에 준비 상태를 검증해야 합니다.

### Kubernetes 배포 파이프라인 {#kubernetes-deployment-pipeline}

보호된 배포 작업에 승인된 이미지 다이제스트와 정확한 클러스터, 네임스페이스 및 워크로드를 전달하십시오. 클러스터 컨트롤러가 롤아웃을 수행하도록 하십시오. 작업을 성공으로 표시하기 전에 요청된 세대(generation)와 준비된 레플리카(ready replicas)를 확인하십시오. 풀 리퀘스트 작업에는 배포 자격 증명을 두지 마십시오.

## 고급 파이프라인 기능 {#advanced-pipeline-features}

### 조건부 실행 {#conditional-execution}

`Pipeline`에서 `condition`이 거짓이면 건너뛴 성공 단계로 처리됩니다. 후속 단계는 계속 실행될 수 있습니다. 선행 조건이 실패하면 일반적으로 종속 단계가 `success: false` 상태로 건너뛰어집니다. 승인이 필수인 경우 배포 작업 전에 확실한 통과 근거를 요구하십시오. 건너뛴 검사는 이를 제공할 수 없습니다.

### 매트릭스 테스트 {#matrix-testing}

서로 다른 Node 버전이나 운영 체제를 프로비저닝하려면 공급자 매트릭스(provider matrix)를 사용하십시오. 하나의 러너를 공유할 수 있는 입력 조합에는 Pipeline의 `matrix`를 사용하십시오. 변형들은 해당 단계 그룹 내에서 순차적으로 실행됩니다. `concurrency` 옵션은 동시 실행 그룹 수를 제한합니다.

### 파이프라인 모니터링 {#pipeline-monitoring}

`Pipeline.run`은 `step-start`, `step-output` 및 `step-complete`를 위한 `onEvent` 옵저버를 받습니다. 민감한 출력은 로그에 남기지 마십시오. 옵저버가 실패하면 실행이 거부될 수 있습니다. 반환된 결과에서는 아티팩트를 승인하기 전에 `success`, `status` 및 개별 단계를 확인하십시오.

## CI/CD 플랫폼과의 연동 {#integration-with-cicd-platforms}

### GitLab CI 연동 {#gitlab-ci-integration}

고정된 Node와 pnpm이 사용 가능한 작업에서, 고정 설치(frozen install)와 `pnpm exec xec run ci`를 두 개의 작업 명령으로 사용하십시오. 임시 보고서는 작업의 아티팩트 디렉터리에 보관하고 보호된 변수는 배포 단계에만 범위를 제한하십시오.

### Jenkins 파이프라인 {#jenkins-pipeline}

깨끗한 에이전트 워크스페이스에서 동일한 명령을 사용하십시오. 셸 단계가 종료 상태를 전파하도록 두십시오. 작업이 숫자 상태를 캡처하는 경우 0이 아닌 값에서 명시적으로 스테이지를 실패 처리하십시오. 작업의 마무리(finalization) 단계에서 보고서를 수집하십시오.

## 모범 사례 {#best-practices}

### 1. 코드형 파이프라인 {#1-pipeline-as-code}

태스크, 프로젝트 명령 및 잠금 파일을 함께 검토하십시오. 실패한 작업의 출력에 가장 짧은 재현 명령을 포함하십시오.

### 2. 환경 구성 {#2-environment-configuration}

런타임 버전과 서비스 요구 사항을 선언하십시오. 동시 실행을 위해 포트, 임시 디렉터리 및 데이터베이스 이름을 별도로 예약하십시오.

### 3. 시크릿 관리 {#3-secrets-management}

공개 종속성에는 익명 읽기를 사용하십시오. 보호된 업로드 작업에만 퍼블리셔 신원을 제공하십시오. 풀 리퀘스트에서 온 코드는 신뢰할 수 없는 것으로 취급하십시오.

### 4. 아티팩트 관리 {#4-artifact-management}

재시도 동안에도 승인된 바이트와 해당 검증 기록을 보존하십시오. 패키지 릴리스의 경우 동일한 배치의 준비, 게시 및 조정을 위해 [Ops 릴리스 API](../../ops/release.md)를 사용하십시오. 캐시 히트만으로는 승인을 입증할 수 없습니다.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

| 증상 | 첫 번째 확인 사항 |
| --- | --- |
| 태스크를 찾을 수 없음 | 체크아웃 루트와 `.xec/config.yaml`의 태스크 이름을 확인하십시오. |
| 미리보기는 통과했지만 실행이 실패함 | 첫 번째 실제 명령, 설치된 도구 및 테스트 픽스처를 점검하십시오. |
| 필수 검사가 건너뛰어짐 | 종속성 결과, 조건 및 취소 상태를 확인하십시오. |
| 활성화 시간이 초과됨 | 재시도를 고려하기 전에 원래 작업과 서비스 중인 리비전을 확인하십시오. |

## 다음 단계 {#next-steps}

- [프로젝트 워크플로 설계](./workflow-design.md)
- [자동화 테스트](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## 요약 {#summary}

동일한 저장소 명령으로 CI 실패를 로컬에서 재현할 수 있어야 합니다. 배포는 해당 명령의 검증된 출력을 받아 각 대상에 도달한 항목을 기록합니다.
