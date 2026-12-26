---
title: "작업 개요"
description: "명시적 실행 및 실패 계약을 갖춘 명명된 명령과 제한된 파이프라인"
slug: "/ko/docs/configuration/tasks/overview"
locale: "ko"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# 작업 개요 {#tasks-overview}

`xec run check`, `xec run build`, `xec run report --format json`처럼 작업(task)에 안정적인 프로젝트 명령이 필요할 때 작업을 사용하세요. 작업은 기존 도구에 이름을 부여하고 실행을 조율합니다. 기존 도구의 빌드 그래프, 캐시, 스키마 마이그레이션 규칙, 서비스 수명 주기를 대체하지는 않습니다.

예를 들어 Xec는 `.xec` 명령과 작업을 통해 이 리포지토리를 관리하지만, 패키지 빌드/테스트 그래프와 캐시는 여전히 Turbo가 소유합니다. Omnitron은 자신이 관리하는 애플리케이션을 소유합니다. 직접 자동화를 작성할 때도 이러한 역할 분담을 유지하세요.

## 버전 경계 {#version-boundary}

배포된 **0.12.0** CLI도 작업을 지원하지만 실행기에 중요한 결함이 있습니다. YAML 명령 값이 원시 셸 텍스트로 삽입되고, 스크립트 작업이 dry-run을 무시하며, fail-fast가 `alwaysRun`을 건너뛸 수 있고, 파이프라인 기본값이 유실될 수 있습니다. 해당 버전에서는 신뢰할 수 없는 작업 매개변수를 받거나 부수 효과가 있는 작업을 미리보기(preview)하는 용도로 사용하지 마세요. 그 릴리스에서 신뢰할 수 없는 입력을 처리할 때는 명시적인 Core 인수 배열을 사용하는 TypeScript 프로그램이 적절한 경계입니다.

아래에 설명된 계약은 **Xec 0.13.0**에서 사용할 수 있습니다. 이러한 매개변수, 미리보기 및 정리(cleanup) 보장에 의존하기 전에 이전 설치 버전을 업그레이드하세요.

## 기본 작업 구조 {#basic-task-structure}

`.xec/config.yaml`에 작업을 배치합니다:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

이 명령들은 CLI가 프로젝트 종속성에 고정(pinned)되어 있고 패키지가 `typecheck` 및 `test` 스크립트를 제공한다고 가정합니다. CLI 디스패처를 통해 작업 이름만 단독으로 사용할 수도 있지만, 작업 이름이 기본 내장 명령이나 프로젝트 명령과 충돌할 수 있는 경우에는 `xec run <name>`이 모호하지 않습니다.

## 작업 유형 {#task-types}

작업은 정확히 하나의 실행 형식만 정의합니다:

| 형식 | 의미 |
| --- | --- |
| `command: string` | 신뢰할 수 있는 셸 프로그램이며, 구성된 값은 Core의 이스케이프 경계를 통해 전달됩니다 |
| `script: path` | Xec를 통해 로드되는 로컬 JavaScript/TypeScript 파일이며, 값은 인라인 코드가 아닌 파일 경로입니다 |
| `steps: [...]` | 명령, 중첩된 작업, 스크립트 파일로 이루어진 순차적 또는 제한된 병렬 파이프라인입니다 |

분기 처리, 타입이 지정된 데이터 처리, 외부 API 호출, 또는 중단 후 상태 조정이 필요한 작업에는 TypeScript 스크립트를 사용하세요. 자체 옵션과 도움말이 있는 전용 CLI가 필요하면 동적 [프로젝트 명령](../../commands/custom/creating-commands.md)을 사용하세요. YAML 작업은 이러한 API보다 의도적으로 작게 설계되어 있습니다.

## 매개변수와 데이터 {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

강화된 실행기에서는 매개변수, 환경 값, 시크릿, 명령 출력, 등록된 단계 출력이 모두 데이터로 유지됩니다. `${cmd:...}`가 포함된 값이라도 다시 실행되지 않습니다. 구성에 작성된 변수 템플릿만 선언된 다른 변수를 재귀적으로 참조할 수 있습니다. 그렇다고 신뢰할 수 없는 구성이 안전해지는 것은 아닙니다. 리터럴 명령과 스크립트는 실행 가능한 코드입니다.

`XEC_VARS_NAME`과 같은 환경 변수 재정의는 변수 참조와 저장/다시 로드 과정을 거쳐도 리터럴 데이터로 유지됩니다. 이를 통해 작업, 프로필 또는 확장 정의를 주입할 수는 없습니다. 별도의 프로필 YAML 파일도 기본 구성과 동일한 명령 치환 신뢰 게이트(trust gate)의 적용을 받습니다. 이러한 보호 기능은 0.13.0에 포함되어 있습니다.

배열은 개별 인수로 확장되며 리터럴 따옴표 밖에 있어야 합니다. 일반적인 POSIX/PowerShell 따옴표로 묶인 스칼라 값이 지원됩니다. 복잡한 셸 확장, 히어 도큐먼트(here-document), 이스케이프된 보간 위치는 명시적으로 실패합니다. 이러한 로직은 스크립트로 옮기고 명시적 인수 배열을 사용하세요.

## 실행 범위 {#execution-scope}

파이프라인은 자신의 `target`, `workdir`, `env` 및 명령 `timeout`을 하위 단계와 중첩된 작업에 전달합니다. 명시적 단계 대상은 상속된 대상을 재정의하며, 호출자(caller) 옵션은 작업 기본값을 재정의합니다. 환경 전달에는 명시적인 대상/작업/단계/호출자 구성만 포함됩니다. 로컬 명령은 로컬 어댑터에서 여전히 로컬 프로세스 환경을 상속합니다.

명령 작업은 팬아웃(fan-out)을 위해 별도의 `targets`를 지정할 수 있습니다. 명령이 시작되기 전에 모든 대상이 해석되며, 기본 동시성 제한은 8입니다. 더 작거나 큰 제한된 팬아웃이 적합한 경우 `maxConcurrent`를 설정하세요. `target`과 `targets`는 상호 배타적입니다. 스크립트나 파이프라인 정의에 여러 대상을 지정하는 것은 거부되므로, 대신 대상별 명시적 작업을 호출하세요.

스크립트는 로컬에서 실행됩니다. 상속된 명령 기본값은 `$target` 핸들을 구성할 뿐이며, `process.cwd()`를 변경하거나 `process.env`를 변형하거나 JavaScript를 원격 호스트로 옮기거나 임의의 JavaScript 실행에 기한을 부과하지는 않습니다. 중첩된 스크립트 작업을 포함한 인프로세스 스크립트 단계는 병렬 파이프라인에서 실행할 수 없습니다.

## 완료와 실패 {#completion-and-failure}

실패한 작업에 대해 CLI는 0이 아닌 종료 코드로 종료됩니다. `TaskManager` API는 `TaskResult`를 반환하며, 호출자는 이행된(resolved) 프로미스가 성공을 증명한다고 가정하지 말고 `success`를 검사해야 합니다.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

파이프라인 결과는 이름이 반복되거나 단계가 동시에 완료되더라도 소스 순서와 인덱스를 유지합니다. 건너뛴 단계에는 사유가 포함됩니다. `alwaysRun`은 실패 후 정리를 수행하며, 병렬 파이프라인에서는 이미 시작된 모든 단계가 끝날 때까지 기다립니다. 정리가 성공하더라도 실패한 작업이 성공으로 바뀌지는 않습니다.

`failFast`는 대기열에 있는 작업을 중단하지만 이미 실행 중인 작업을 취소하지는 않습니다. 자동 재시도는 0이 아닌 종료 코드가 확인된 단일 명령으로 제한됩니다. 타임아웃이나 응답 유실은 부수 효과가 발생하지 않았다는 증거가 아닙니다. 중요한 작업의 복구에는 작업별 상태/소유권 계약이 필요하며, 일반 작업 파이프라인은 지속적 트랜잭션이나 자동 롤백을 제공하지 않습니다.

## 미리보기 {#preview}

Xec 0.13.0에서 `xec run <task> --dry-run`은 스크립트를 로드하거나 대상을 해석하거나 조건을 평가하거나 실행 가능한 값 프로바이더를 실행하지 않고 작업 형태를 검증하고 작성된 작업을 표시합니다. 구성 로드 중에 명령 또는 시크릿 프로바이더 평가가 필요한 값은 명시적으로 거부됩니다. 이러한 값은 임의의 값으로 대체되지 않고 알 수 없음으로 처리됩니다.

미리보기 성공은 미리보기가 완료되었음을 의미할 뿐, 실행 영수증이나 대상에 연결할 수 있다는 증명이 아닙니다. 이 미리보기 계약은 0.13.0 이상을 사용하세요.

## 의도적 제한 {#deliberate-limits}

작업 실행기는 `hooks`, `emits`, `on`을 통한 이벤트 구독, `cache`, `schedule`, `template` 또는 `dependsOn`을 구현하지 않습니다. Xec 0.13.0은 이러한 키를 조용히 무시하지 않고 거부하며, 공개 `TaskDefinition` 타입(`@xec-sh/ops/config/types`)에서도 이를 노출하지 않습니다. `TaskStep.parallel`도 거부되며 동시성은 포함하는 작업에 속합니다. 구현된 `register`, 단계 `onSuccess` 및 작업 `onSuccess`/`onError` 핸들러는 계속 사용할 수 있습니다. 필요한 경우 명시적 단계, 소유 작업 API, 외부 스케줄러, 빌드 도구의 캐시를 사용하세요.

`private`은 일반 목록에서 작업을 숨길 뿐입니다. 이는 권한 부여(authorization)가 아니므로 이름을 아는 호출자는 여전히 해당 작업을 실행할 수 있습니다.

## 참고 항목 {#see-also}

- [명령 및 스크립트 작업](./simple-tasks.md)
- [파이프라인 실행 및 복구](./multi-step-tasks.md)
- [`run` 명령](../../commands/built-in/run.md)
- [CLI, 스크립트, 작업 또는 라이브러리 API 선택](../../introduction/when-to-use.md)
