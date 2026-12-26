---
title: "npm 스크립트에서 마이그레이션"
description: "명령 순서, 실패 동작 및 기존 호출자를 유지하면서 npm 검사를 Xec로 이전합니다."
slug: "/ko/docs/migration/from-npm-scripts"
locale: "ko"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# npm 스크립트에서 Xec로 마이그레이션 {#migrating-from-npm-scripts-to-xec}

## 개요 {#overview}

한 상점이 결제를 테스트하기 전에 카탈로그 가격을 검사합니다. 잘못된 가격이 발견되면 실행을 중단해야 합니다. 두 비즈니스 규칙은 기존 테스트에 그대로 유지한 채, 이 판단 흐름을 하나의 Xec 태스크로 옮겨 보겠습니다.

## 왜 마이그레이션하나요? {#why-migrate-to-xec}

### npm 스크립트가 유지보수하기 어려워지는 지점 {#limitations-of-npm-scripts}

`package.json`에 이 스크립트가 들어 있고 두 파일이 모두 존재한다고 가정해 봅시다.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

이 체인은 동작합니다. 하지만 CI에서 다른 플래그로 반복 실행하거나 다른 개발자가 종료 상태를 가리는 정리(cleanup) 명령을 추가하면 문제가 발생하기 시작합니다.

### Xec가 더해주는 가치 {#xec-advantages}

태스크는 각 단계에 이름, 순서 및 실패 정책을 부여합니다. CI와 개발자 모두 동일한 프로젝트 루트에서 해당 태스크를 확인하고 실행할 수 있습니다.

## 마이그레이션 전략 선택 {#migration-strategies}

### 기존 호출자 유지 {#strategy-1-gradual-migration}

[CLI를 로컬에 설치](../introduction/installation.md#project-installation)하고 잠금 파일을 커밋하십시오. 통과하는 입력과 실패하는 입력 모두에 대해 기존 명령과 새 명령을 비교하십시오. 그런 다음 기존 구현을 [호환성 별칭](#compatibility-bridge)으로 교체하십시오.

### 모든 호출자를 한 번에 변경 {#strategy-2-full-migration}

프로젝트가 모든 호출자를 소유하고 있다면 CI, 개발자 안내 문서 및 에디터 태스크를 함께 업데이트하십시오. 동일한 변경에서 기존 스크립트를 제거하십시오.

## 일반적인 패턴 옮기기 {#common-patterns-migration}

### 단일 명령 {#1-simple-commands}

단일 실행 파일은 태스크의 `command` 필드에 바로 들어갑니다. [첫 번째 자동화](../guides/automation/first-automation.md)에는 빈 프로젝트에서 실행할 수 있는 완전한 카탈로그 테스트가 포함되어 있습니다.

### 순서대로 실행되는 명령 {#2-sequential-commands}

상점 예제의 경우 두 단계를 `.xec/config.yaml`에 저장하십시오. 기본값은 순차 실행이며, 실패 시 나머지 일반 단계가 중단됩니다.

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

로컬에 설치된 CLI를 사용하십시오. 단계 순서를 미리 본 다음 테스트를 실행하십시오.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

카탈로그 가격 하나를 잘못된 값으로 만들어 보십시오. 결제가 시작되기 전에 두 번째 명령이 실패해야 합니다. 가격을 복원하고 두 테스트가 모두 통과하는지 확인하십시오.

### 독립적인 명령 {#3-parallel-commands}

독립적인 단계에는 태스크에 `parallel: true`와 `maxConcurrent`를 설정하십시오. 상점 검사는 결제가 유효한 가격에 의존하므로 순차 실행으로 유지하십시오.

### 환경 변수 {#4-environment-variables}

공유 설정은 태스크 `env`로 옮기십시오. 단일 명령에는 단계별 `env`(예: `env: { NODE_ENV: test }`)를 사용하십시오. 시크릿은 러너를 통해 제공하십시오.

### 수명 주기 훅 {#5-prepost-hooks}

호출자를 전환하기 전에 `precheck`와 `postcheck`가 있는지 확인하십시오. Xec를 직접 호출하면 npm의 수명 주기 훅을 건너뜁니다. 필요한 사전 설정은 앞선 단계로 옮기십시오. 실패 후에도 반드시 실행되어야 하는 정리 작업에는 `alwaysRun: true`를 사용하십시오. 이때 불완전한 설정 상태도 견딜 수 있어야 합니다.

### 크로스 플랫폼 명령 {#6-cross-platform-commands}

지원되는 모든 러너에서 동일한 실행 파일과 인자를 사용하십시오. `cp`나 `export` 같은 셸 전용 명령은 별도로 확인하십시오.

## 복잡한 워크플로 {#complex-workflows}

### 빌드 및 배포 {#build-and-deploy-pipeline}

여러 검사가 하나의 빌드에 의존할 때는 [파이프라인](../ops/pipeline.md)을 사용하십시오. 배포 전에 결과 아티팩트를 검증하십시오. 패키지의 경우 검증을 통과한 정확한 아카이브의 게시를 재개하려면 [릴리스 워크플로](../ops/release.md)를 따르십시오.

## 모노레포에서 작업하기 {#working-with-monorepos}

워크스페이스 루트에서 태스크를 실행하십시오. Turbo가 이미 어떤 패키지를 먼저 빌드해야 하는지 결정하고 있다면 그 그래프를 한 번만 호출하십시오. 해당 종속성 순서는 `turbo.json`에 유지하십시오.

## 마이그레이션 체크리스트 {#migration-checklist}

### 1. 기준선 기록 {#phase-1-setup}

작업 디렉터리, 도구, 입력, 출력 및 종료 코드를 기록하십시오.

### 2. 단일 명령 확인 {#phase-2-migrate-simple-scripts}

알려진 실패 사례와 성공 사례를 기존 npm 스크립트와 비교하십시오.

### 3. 순서 확인 {#phase-3-migrate-complex-workflows}

초기 단계를 실패시켜 보십시오. 종속 작업이 중지되고 정리 작업이 실행되는지 확인하십시오.

### 4. 각 환경 확인 {#phase-4-migrate-environment-specific-scripts}

깨끗한 체크아웃에서 CI와 동일한 Node 버전 및 `npm ci`로 테스트하십시오.

### 5. 호출자 전환 {#phase-5-complete-migration}

남아 있는 `npm run check` 호출을 검색하십시오. 아직 필요한 호출자가 있는 동안에만 별칭을 유지하십시오.

## 호환성 브리지 {#compatibility-bridge}

다른 프로젝트가 `npm run check`를 호출한다면, 모든 훅을 마이그레이션한 후 기존 스크립트를 이 별칭으로 교체하십시오.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

테스트 명령은 Xec 안에 두십시오. Xec 태스크 내부에서 `npm run check`를 호출하면 재귀 호출이 발생합니다.

## 다음 단계 {#advanced-features-after-migration}

### 여러 대상 {#1-multi-target-deployment}

이름이 지정된 [대상](../configuration/overview.md)을 정의하십시오. 명령을 다른 호스트로 옮기기 전에 입력 파일이 어디에 있는지 확인하십시오.

### 조건부 실행 {#2-conditional-execution}

선택적 작업에는 단계의 `when`을 사용하십시오. 필수 검사는 조건 없이 유지하십시오.

### 대화형 프롬프트 {#3-interactive-prompts}

로컬 선택 사항을 수집할 때는 [Kit](../kit/index.md)을 사용하십시오. 아무도 프롬프트에 응답할 수 없는 CI에서는 명시적 입력을 받도록 하십시오.

### 진행 상황 추적 {#4-progress-tracking}

각 단계의 이름은 관측 가능한 결과에 따라 지으십시오. 실패한 검사는 작업자가 직접 실행할 테스트가 무엇인지 알려 주어야 합니다.

## 문제 해결 {#common-gotchas}

### 경로 {#1-path-differences}

파일이 누락되었다면 원래 패키지 디렉터리와 Xec를 호출한 디렉터리를 비교하십시오.

### 셸 {#2-shell-differences}

따옴표 처리로 인해 인자가 달라진다면 [셸 없는 직접 인자 API](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell)를 사용하십시오.

### 환경 {#3-environment-variables}

명령이 `npm_package_*` 또는 `npm_lifecycle_event`에 의존한다면 필요한 값을 명시적으로 전달하십시오. 변수 내용을 로깅하지 않고 변수 이름을 확인하십시오.

## 도움말 얻기 {#getting-help}

`npm exec -- xec inspect tasks`로 태스크 검색 상태를 확인하고 [run 레퍼런스](../commands/built-in/run.md)에서 옵션을 확인하십시오.

## 요약 {#summary}

로컬 실행과 CI 실행이 입력, 결과 및 실패 후 건너뛴 단계에 대해 일치할 때 마이그레이션이 완료됩니다. 두 환경 모두 동일한 태스크를 사용합니다.
