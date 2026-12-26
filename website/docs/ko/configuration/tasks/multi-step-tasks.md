---
title: "다단계 작업"
description: "예측 가능한 순서, 제한된 병렬 처리, 명시적 정리 및 실패 결과로 작업을 구성합니다"
slug: "/ko/docs/configuration/tasks/multi-step-tasks"
locale: "ko"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# 다단계 작업 {#multi-step-tasks}

파이프라인은 하나의 작업에 속한 여러 명령어를 조율합니다. 실패 후 대기 중인 작업을 중단하고 명시적 정리 단계를 실행할 수 있습니다. 다만 영속적 트랜잭션, 자동 서비스 롤백 또는 정확히 한 번(exactly-once) 전달을 제공하지는 않습니다.

아래의 수정된 실행 계약은 **Xec 0.13.0**에 포함되어 있습니다. 배포된 0.12.0에서는 일부 상속된 기본값이 누락되거나 fail-fast 이후 `alwaysRun`을 건너뛸 수 있으므로 [버전 경계](./overview.md#version-boundary)를 참고하십시오.

## 기본 다단계 구조 {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

단계는 기본적으로 순차 실행됩니다. 다음 명령어는 이전 명령어가 완료된 후에만 시작됩니다. `timeout`은 전체 파이프라인이 아니라 각 명령어에 개별적으로 적용됩니다.

## 단계 유형 {#step-types}

각 단계는 `command`, `task` 또는 `script` 중 정확히 하나를 선택합니다:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

리포트 파일은 프로젝트가 소유한 스크립트입니다. 중첩된 작업은 매개변수를 상속한 뒤 누락된 값에 대해 자체 기본값을 적용합니다. 필수 매개변수 누락, 순환 참조 및 10단계를 초과하는 중첩은 명시적으로 실패합니다. 스크립트 인자는 Xec의 스크립트 컨텍스트를 통해 전달되는 문자열이며, 중첩 작업은 `args`가 아닌 매개변수를 받습니다.

## 실행 범위 {#execution-scope}

포함하는 작업의 타깃, 환경, 작업 디렉터리 및 명령어 타임아웃은 하위 단계와 중첩 작업으로 전달됩니다. `step.target`은 해당 단계의 다른 타깃을 선택하고, `step.env`는 작업 환경을 재정의하며, 호출자 환경이 가장 높은 우선순위를 가집니다. 단계는 자체 `workdir`이나 `timeout`을 정의하지 않습니다. 상속된 호출자 옵션은 중첩 작업의 기본값보다 우선합니다. 별도의 범위가 필요한 경우 독립적인 최상위 작업이나 명시적 TypeScript 실행 핸들을 사용하십시오.

`step.targets`는 제한된 명령어 팬아웃(fan-out)을 지원합니다. 단일 타깃, 스크립트/중첩 작업 단계 또는 객체 복구 핸들과는 함께 사용할 수 없습니다. 실패한 머신에 따라 복구 방식이 달라지는 경우 타깃별 개별 작업을 조합하십시오.

## 조건부 실행 {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

조건은 불리언, 숫자 또는 표현식 문자열일 수 있으며, 숫자 0은 거짓(false)으로 평가됩니다. 거짓 조건은 건너뛴 단계(skipped step)로 기록됩니다. 잘못된 표현식이나 해석할 수 없는 값은 성공적인 건너뛰기가 아니라 오류로 처리됩니다. 조건은 구성 표현식 평가기를 사용하며 임의의 JavaScript나 셸 명령어를 실행하지 않습니다.

## 등록된 출력 {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register`는 공백이 제거된(trimmed) stdout을 이후 순차 단계에서 사용할 수 있도록 `vars`에 저장합니다. 이는 JSON 파서나 영속적 아티팩트가 아닙니다. 빈 출력도 등록할 수 있습니다. 실패하거나 건너뛴 단계는 새 값을 제공하지 않습니다. 저장된 텍스트는 `${cmd:...}`를 포함하더라도 일반 데이터로 유지됩니다. 병렬 단계에서는 의존 출력을 등록할 수 없습니다.

## 실패 및 정리 {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

프로젝트에서 `report`와 `fixture:release`를 제공해야 합니다. 정리 단계는 이 작업이 소유한 리소스만 다루어야 하며 설정이 완료되지 않았을 때도 안전하게 동작해야 합니다.

| 설정 | 효과 |
| --- | --- |
| `failFast: true` (기본값) | 처리되지 않은 실패 이후 일반 단계 시작을 중단 |
| `failFast: false` | 실패를 유지한 채 일반 단계를 계속 실행 |
| `onFailure: continue` 또는 `ignore` | 파이프라인 계속 진행 및 전체 성공 판정을 위해 실패한 단계를 명시적으로 수용(결과에서 해당 단계 자체는 여전히 실패로 남음) |
| `onFailure: abort` | fail-fast가 비활성화된 경우에도 대기 중인 일반 단계를 중단 |
| `onSuccess: abort` | 이 단계가 성공한 후 일반 작업을 종료 |
| `alwaysRun: true` | 일반 작업이 중단된 경우에도 이 단계를 실행 |

조건 평가 오류는 오류 핸들러에 의해 성공 조건으로 수용될 수 없습니다. 정리 단계가 실패하면 파이프라인도 실패합니다. 결과는 안정적인 인덱스와 건너뜀 사유를 포함하여 소스 순서를 유지하므로, 표시 이름이 중복되어도 실패 분류가 바뀌지 않습니다.

## 재시도 및 복구 {#retry-and-recovery}

객체 형태의 `onFailure`는 **단일 타깃의 단일 명령어**에 대해 `retry`와 `delay`를 지정할 수 있습니다. 확인된 0이 아닌(nonzero) 명령어 종료만 재시도됩니다. 타임아웃, 취소된 전송 또는 알 수 없는 결과는 맹목적으로 반복 실행하지 않습니다. 작업 작성자는 완료 후 실패한 명령어를 반복 실행해도 안전한지 여전히 확인해야 합니다.

재시도가 모두 소진된 후 `onFailure.command` 또는 `onFailure.task`로 명시적 복구 작업을 실행할 수 있습니다. 둘 중 하나를 선택하십시오. 해당 결과는 `recovery`로 별도 기록되며, 정리 작업이 성공하더라도 원래 실패한 작업이 성공으로 바뀌지는 않습니다. 복구 작업도 실패하면 두 오류가 모두 유지됩니다.

배포의 경우 재시도를 결정하기 전에 실제 작업 상태를 먼저 확인하십시오. 시스템의 네이티브 배포 소유자나 상태/롤백 계약이 필요할 때는 [Pipeline API](../../ops/pipeline.md)를 사용하십시오. YAML 스케줄링만으로는 그러한 계약을 제공하지 못합니다.

## 병렬 실행 {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

독립적인 작업에만 사용하십시오. 기본 병렬 제한은 8입니다. fail-fast는 대기 중인 단계를 중단하지만 이미 시작된 단계가 끝날 때까지 기다립니다. `alwaysRun` 단계는 시작된 모든 일반 작업이 완료된 후 순서가 보장된 정리 단계를 구성하므로, 정리 작업이 아직 실행 중인 워커와 경합하는 것을 방지합니다.

프로세스 내(in-process) 스크립트는 중첩 작업을 포함하여 병렬 파이프라인에서 실행할 수 없습니다. 프로세스/전역 부작용을 Promise로 격리할 수 없기 때문입니다. 격리된 프로그램 프로세스에는 명령어 단계를 사용하거나, TypeScript 프로그램이 동시성을 명시적으로 소유하도록 하십시오.

## 참고 항목 {#see-also}

- [작업 계약 및 릴리스 경계](./overview.md)
- [명령어 및 스크립트 작업](./simple-tasks.md)
- [매개변수 및 구성](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
