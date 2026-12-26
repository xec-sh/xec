---
sidebar_label: "단순 태스크"
title: "명령어 및 스크립트 태스크"
description: "명시적인 매개변수, 타깃 및 실행 기본값을 사용하여 단일 명령어 또는 스크립트를 구성하는 방법"
slug: "/ko/docs/configuration/tasks/simple-tasks"
locale: "ko"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# 단순 태스크 {#simple-tasks}

단순 태스크는 하나의 셸 명령어 또는 하나의 스크립트 파일을 지정합니다. 필요한 동작을 이미 수행하는 도구가 있다면 명령어로 시작하고, 타입이 지정된 데이터나 분기 처리, 또는 명시적인 복구 로직이 필요할 때는 스크립트를 사용하세요.

여기에 설명된 안전성 및 상속 관련 수정 사항은 **Xec 0.13.0**에 포함되어 있습니다. 설치된 릴리스에서 매개변수나 드라이런(dry-run)을 사용하기 전에 [배포된 0.12.0 경계](./overview.md#version-boundary)를 먼저 읽어보세요.

## 명령어 태스크 {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command`는 신뢰할 수 있는 셸 소스입니다. 파이프(`|`)와 리다이렉션 같은 연산자는 해당 소스에 속하며, `|`, `;` 또는 `$()`가 포함된 매개변수는 강화된(hardened) 실행기에서 동일한 권한을 획득하지 못합니다. 임의의 프로그램 인자를 전달해야 하는 경우 스크립트에서 Core의 `shell: false` API를 사용할 수 있습니다.

## 태스크 속성 {#task-properties}

| 속성 | 계약 |
| --- | --- |
| `description` | 태스크 조회 시 표시되는 도움말 텍스트 |
| `command` 또는 `script` | 실행 가능한 형태 중 정확히 하나만 지정 |
| `target` | 구성되었거나 해석 가능한 단일 타깃 참조 |
| `targets` | 명령어 태스크 전용의 서로 다른 타깃 참조 목록 |
| `maxConcurrent` | 명령어 팬아웃(fan-out)을 제한하는 양의 정수(기본값: 8) |
| `workdir` | 실행 타깃 상의 명령어 작업 디렉터리 |
| `env` | 해당 타깃으로 전달되는 명시적 환경 변수 |
| `timeout` | 명령어당 제한 시간(밀리초 또는 `ms`/`s`/`m`/`h` 문자열, `0`은 제한 해제) |
| `params` | 이름 기반 매개변수 정의 및 유효성 검사 |
| `private` | 일반 목록에서 숨김(실행 자체를 제한하지는 않음) |

호출자, 태스크, 타깃 또는 실행기 기본값이 지정되지 않은 경우 기본 명령어 타임아웃은 60초입니다. 태스크 정의에서 단위가 없는 숫자 문자열은 밀리초로 해석되며, 단위를 명시하면 구성을 검토하기가 더 쉬워집니다.

## 타깃 지정 {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

이 참조는 명령어가 실행될 위치를 선택합니다. 로컬 체크아웃을 해당 머신으로 복사하거나, 의존성을 설치하거나, 접근 권한을 부여하지는 않습니다. SSH는 선언된 호스트 키 및 인증 정책을 따릅니다.

여러 머신을 대상으로 할 때 `targets`는 와일드카드 문자열이 아니라 명시적인 참조 목록입니다.

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

참조된 두 호스트 모두 프로젝트 구성에 존재해야 합니다. 실행이 시작되기 전에 모든 타깃이 해석됩니다. 하나의 작업이 실패하더라도 이미 시작된 작업은 완료될 때까지 대기하며, 부분 팬아웃은 실패로 보고됩니다. 타깃별 복구 처리가 필요하면 별도의 태스크로 분리하세요.

## 환경 변수 {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

우선순위는 타깃, 태스크, 스텝, 그리고 명시적인 호출자 환경 순서입니다. 로컬 `process.env`는 `${env.NAME}` 해석에 사용할 수 있지만 SSH 호스트, 컨테이너 또는 파드로 자동 복사되지는 않습니다. 원격 작업에 필요한 값만 전달하세요. 명령어 인자나 예제에 자격 증명이 노출되어서는 안 됩니다.

## 매개변수 {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js`는 프로젝트 자체의 리포트 프로그램이며 Xec이 제공하는 도구가 아닙니다.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

유효성 검사는 `string`, `number`, `boolean`, `array` 및 `enum` 타입과 문자열 패턴, 숫자 범위, 배열 항목/개수 제한, 필수 매개변수 및 기본값을 지원합니다. 태스크 매개변수는 이름으로 구분됩니다. 점(`.`)이 포함된 CLI 이름은 객체 빌더가 아니라 리터럴 키로 취급되므로, 프로그램에 구조화된 입력이 필요하면 JSON 값을 전달하세요.

## 스크립트 태스크 {#script-tasks}

`script` 값은 파일을 가리키며 인라인 JavaScript를 포함하지 않습니다.

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

해당 파일은 스크립트 로더를 통해 로컬 Xec 프로세스에서 실행됩니다. 태스크 스크립트에서 `$target`은 선택된 타깃과 명령어 기본값을 제공합니다. 일반 `$`는 그대로 기본 Core 엔진으로 유지됩니다. JavaScript 파일 시스템 호출과 HTTP 요청은 여전히 로컬에서 실행됩니다.

`workdir`, `env`, `timeout`은 `$target`을 통해 실행되는 명령어를 구성하며, 프로세스 전체를 변경하거나 스크립트 자체의 CPU, 타이머 또는 네트워크 호출에 대한 타임아웃을 적용하지는 않습니다. 엄격한 프로세스 실행 제한 시간이 필요한 프로그램은 명령어 태스크 뒤에 배치하세요.

## 오류 처리 {#error-handling}

명령어가 0이 아닌 종료 코드로 종료되면 태스크가 실패하고 해당 종료 코드가 보존됩니다. 태스크 수준의 `onError.command`로 명시적인 정리 명령어를 실행할 수 있으며, `onError.emit`은 API 구독자를 위한 로컬 실행기 이벤트를 발생시킵니다. 이는 외부 이벤트 브로커가 아닙니다. 강화된 `main`에서는 `onSuccess` 아래의 동일한 필드들이 성공 후에 실행됩니다.

원래의 실패 원인은 계속 유지됩니다. 오류 핸들러마저 실패하면 두 원인이 모두 보존됩니다. 구성 오류에서는 오류 핸들러가 실행되지 않습니다. 부분적으로 완료된 배포가 롤백되었다는 증거로 범용 정리 명령어를 사용하지 마세요.

## 관련 문서 {#see-also}

- [태스크 계약 및 릴리스 경계](./overview.md)
- [다단계 태스크](./multi-step-tasks.md)
- [구성 보간(interpolation)](../variables/overview.md)
- [Core 템플릿 리터럴](../../core/execution-engine/template-literals.md)
