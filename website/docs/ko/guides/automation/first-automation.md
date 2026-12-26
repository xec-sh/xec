---
sidebar_position: 1
title: "첫 번째 Xec 자동화"
description: "카탈로그 가격 규칙을 개발자와 CI를 위한 하나의 반복 가능한 검사로 전환합니다."
slug: "/ko/docs/guides/automation/first-automation"
locale: "ko"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# 첫 번째 Xec 자동화 {#your-first-xec-automation}

한 상점에서는 가격을 센트 단위로 가져옵니다. `12.50`이라는 값은 12.5센트를 의미하게 되므로, 팀은 카탈로그를 게시하기 전에 이를 잡아내고자 합니다. 개발자와 CI가 잘못된 데이터에서 실패하는 단일 명령어 `xec run check`를 사용할 수 있도록 구성해 봅시다.

## 사전 준비 {#prerequisites}

Node.js 22.18 이상, pnpm 및 [로컬에 설치된 CLI](../../introduction/installation.md#project-installation)가 있는 프로젝트에서 시작하십시오. `package.json`이 있는 디렉터리에서 예제를 실행하십시오. `pnpm exec xec --version`이 고정(pin)한 버전을 출력하는지 확인하십시오.

`test`와 `.xec` 두 디렉터리를 생성하십시오. 아래의 세 파일이 전체 검사를 구성합니다. Node가 단언문(assertion)을 실행하고 Xec는 팀에 이름 있는 단일 태스크를 제공합니다. 빌드하거나 시작해야 할 서비스는 없습니다.

## 카탈로그 테스트 작성 {#your-first-script}

### 1. 작은 카탈로그 만들기 {#1-create-a-simple-script}

이 목록을 `catalog.json`으로 저장하십시오. 무료 항목은 유효합니다.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. 잘못된 데이터가 검사를 실패하게 만들기 {#2-add-error-handling}

`test/catalog.test.mjs`를 생성하십시오. 어느 상품이 실패했는지 정확히 설명할 수 있도록 가격 규칙을 테스트에 포함하십시오.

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

### 3. 상호작용이 필요한 위치 결정 {#3-make-it-interactive}

동일한 파일은 터미널과 CI에서 똑같이 통과하거나 실패해야 합니다. 테스트는 무인(unattended) 상태로 유지하십시오. 편집자가 카탈로그를 선택하는 데 도움이 필요한 경우, 검사를 시작하기 전에 별도의 [Kit 프롬프트](../../kit/index.md)에 해당 선택 단계를 두십시오.

## 설정 파일 사용 {#using-configuration-files}

### `.xec/config.yaml` 생성 {#create-xecconfigyaml}

검사에 이름과 마감 시간(deadline)을 지정하십시오. Xec는 테스트를 직접 실행합니다.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### 설정된 태스크 실행 {#use-configuration-in-scripts}

`pnpm exec xec inspect tasks`를 실행하고 `check`를 확인하십시오. 태스크를 미리 본 다음 실행하십시오.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

첫 번째 명령어는 계획을 표시합니다. 두 번째 명령어는 테스트를 실행하고 샘플 카탈로그에 대해 성공적으로 종료됩니다. 머그컵의 `priceCents`를 `1250`에서 `12.50`으로 변경하고 두 번째 명령어를 다시 실행하십시오. 0이 아닌 종료 코드가 반환되어야 합니다. 단언문을 직접 보려면 `node --test test/catalog.test.mjs`를 실행하십시오. 값을 `1250`으로 복원하고 검사를 반복하십시오.

## 다중 환경 자동화 {#multi-environment-automation}

### 로컬 및 원격 실행 {#local-and-remote-execution}

CI에서는 동일한 리비전을 체크아웃하고 `pnpm install --frozen-lockfile`을 실행하십시오. [GitHub Actions 레시피](../../recipes/integration/github-actions.md#complete-cicd-workflow)의 검증 단계에서 `pnpm exec xec run check`를 사용하십시오. 해당 레시피는 더 큰 스위트에 `ci`를 사용하므로, 이 프로젝트의 태스크 이름으로 대체하십시오.

카탈로그가 다른 호스트에 있는 경우 어느 사본을 검증할지 결정하십시오. 스크립트가 [SSH 명령어](../../targets/ssh/overview.md)를 함께 실행하더라도 로컬 `readFile`은 로컬 사본을 읽습니다.

### Docker 컨테이너 자동화 {#docker-container-automation}

컨테이너 테스트의 경우 동일한 작업 디렉터리 구조에 Node, 테스트 및 카탈로그를 제공하십시오. 해당 환경 내부에서 검사를 실행하십시오. 컨테이너 이름만 전달한다고 해서 파일이 복사되거나 도구가 설치되지는 않습니다.

## 병렬 실행 {#parallel-execution}

두 번째 독립적인 카탈로그 검사는 동일한 테스트 스위트 내에 둘 수 있습니다. 게시는 모든 필수 검사가 성공한 후에 수행되도록 유지하십시오. 사전 조건이 서로 다른 별도의 명령어에는 [파이프라인](../../ops/pipeline.md)을 사용하십시오.

## 모범 사례 {#best-practices}

### 1. 실패 보존 {#1-always-handle-errors}

처리되지 않은 단언문 실패는 이미 러너를 실패 처리합니다. 유용한 컨텍스트를 추가하려는 경우에만 예외를 catch한 다음 오류를 다시 전파하십시오.

### 2. 환경 제한 {#2-use-environment-variables-safely}

이 테스트는 공개 픽스처 데이터를 읽습니다. 레지스트리나 배포 토큰이 필요하지 않습니다.

### 3. 진행 피드백 제공 {#3-provide-progress-feedback}

각 테스트 이름은 적용하는 규칙을 나타내도록 지정하십시오. 편집자가 올바른 행을 수정할 수 있도록 실패 메시지에 상품 식별자를 포함하십시오.

### 4. 안전한 재실행 보장 {#4-make-scripts-idempotent}

검사는 입력을 변경하지 않은 상태로 유지합니다. CI에 추가하기 전에 동일한 파일에 대해 두 번 실행하여 확인하십시오.

## 일반적인 패턴 {#common-patterns}

### 종료 시 정리 {#cleanup-on-exit}

나중에 테스트가 임시 사본을 생성하는 경우, 사본이 생성되자마자 테스트 러너에 정리(cleanup) 작업을 등록하십시오. 해당 테스트가 소유한 사본만 제거하십시오.

### 조건부 실행 {#conditional-execution}

카탈로그 누락을 오류로 처리할지 결정하십시오. 여기서는 필수 항목이므로 읽기 실패 시 검사가 중단됩니다.

### 변수를 사용한 템플릿화 {#template-with-variables}

두 번째 카탈로그가 생길 때까지는 파일 이름을 고정해 두십시오. [태스크 매개변수](../../commands/built-in/run.md#task-parameters)를 추가할 때는 선택된 카탈로그를 허용된 집합에 대해 검증하십시오.

## 문제 해결 {#troubleshooting}

### 명령어를 찾을 수 없음 {#command-not-found}

`node --version`과 `pnpm exec xec --version`을 확인하십시오. `pnpm exec xec inspect tasks`를 사용하여 Xec가 `check`를 찾았는지 확인하십시오.

### 권한 거부됨 {#permission-denied}

러너는 두 파일 모두에 대한 읽기 권한이 필요합니다. 권한을 변경하기 전에 파일 소유권과 작업 디렉터리를 확인하십시오.

### 스크립트 디버깅 {#debugging-scripts}

프로젝트 루트에서 Node 테스트를 직접 실행하십시오. 거기서 통과한다면 태스크 미리 보기와 방금 실행한 명령어를 비교해 보십시오.

## 요약 {#summary}

테스트는 하나의 비즈니스 규칙을 소유합니다. 태스크는 여기에 안정적인 이름과 마감 시간을 부여합니다. CI는 배포하려는 것과 동일한 리비전에 대해 동일한 검사를 실행합니다.

## 다음 단계 {#next-steps}

- [기존 Ops 검사를 사용하여 타입 지정 프로젝트 명령어 추가](./workflow-design.md)
- [여러 검사를 순서대로 실행](./ci-cd-pipelines.md#simple-build-pipeline)
- [기존 npm 스크립트 마이그레이션](../../migration/from-npm-scripts.md)
- [패키지 릴리스 검증](../../ops/release.md)
