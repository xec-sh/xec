---
title: "설정 개요"
description: "설정, 스크립트 및 네이티브 프로젝트 명령어에 각각 무엇을 배치할지 선택합니다"
slug: "/ko/docs/configuration/overview"
locale: "ko"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# 설정 개요 {#configuration-overview}

`.xec/config.yaml`을 사용하여 실행 대상을 지정하고, 재사용 가능한 작업을 구성하며, 환경별 값을 선택하세요. 분기가 포함된 애플리케이션 로직은 TypeScript 스크립트에 작성하세요. 검증된 옵션, 자동 생성된 도움말 및 명확한 운영자 인터페이스가 필요한 작업에는 전용 네이티브 프로젝트 명령어를 부여하세요.

설정은 실행할 명령어를 기술합니다. 인프라를 지속적으로 조정하거나, 롤백 절차를 자동으로 탐색하거나, 원격 배포 완료를 증명하지는 않습니다. 배포 워크플로는 이러한 작업을 직접 정의하고 결과를 검증해야 합니다. Omnitron이 관리하는 애플리케이션의 수명 주기는 Omnitron이 소유합니다.

## 실행 가능한 하나의 작업으로 시작하기 {#quick-start-example}

[고정된 CLI](../introduction/installation.md)가 있는 프로젝트에 `.xec/config.yaml`을 생성하세요:

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

처음 두 작업은 독립적인 연산입니다. `check`는 이들을 순서대로 조합하며, 작업이 다른 정책을 명시적으로 선언하지 않는 한 실패가 발생하면 시퀀스가 중단됩니다. 메시지는 셸 프로그램 텍스트 조각이 아닌 프로세스 데이터입니다.

## 각 관심사의 소유자 선택 {#key-concepts}

| 관심사 | 설정 또는 API |
| --- | --- |
| 명령어 실행 위치 | `targets` 및 작업의 `target` |
| 반복되는 명령어 또는 순서가 정해진 단계 | `tasks` |
| 작업 간에 공유되는 값 | `vars` |
| 명명된 환경 재정의 | `profiles` |
| 자격 증명 | 구현된 시크릿 공급자 및 시크릿 참조 |
| 기존 CLI 명령어의 기본값 | `commands.<canonical-name>` |
| 분기, 타입이 지정된 데이터, 사용자 정의 복구 | `.xec/scripts/*.ts` 및 Core/Ops API |
| 프로젝트별 운영자 인터페이스 | `.xec/commands/*.ts` 또는 `.js` |

스크립트는 로컬에서 실행되며, 내부의 `$` 호출이 로컬 또는 원격 실행 엔진을 선택합니다. 스크립트를 로드하는 것은 전체 JavaScript 런타임을 대상에 업로드하는 것과 다릅니다. Xec는 기존 패키지 의존성 그래프와 빌드 캐시를 사용하기 위해 Turbo를 호출할 수 있으며, YAML 작업이 Turbo의 패키지 그래프를 대체하지는 않습니다.

## 설정 계층 구조 {#configuration-hierarchy}

관리자는 가장 낮은 우선순위부터 가장 높은 우선순위 순으로 다음 소스를 병합합니다:

1. 공유 내장 기본값.
2. 전역 `~/.xec/config.yaml` 또는 `$XEC_HOME_DIR/config.yaml`.
3. 탐색된 프로젝트 파일 또는 지원되는 `--config` 옵션으로 명시적으로 선택된 파일.
4. `XEC_CONFIG`로 지정된 추가 파일.
5. 경로 기반 `XEC_*` 환경 변수 재정의.
6. 상속된 값을 포함한 선택된 프로필.

객체는 재귀적으로 병합되고, 배열은 덮어쓰기(교체)됩니다. 작업 매개변수는 단일 호출에 대해 제공되며 고유한 `${params.name}` 네임스페이스를 가집니다. 이는 7번째 설정 계층이 아닙니다.

환경 변수 재정의에서 모든 밑줄(`_`)은 경로 세그먼트를 구분합니다. 예를 들어 `XEC_VARS_APP_NAME=service`는 `vars.app_name`이 아니라 `vars.app.name`을 설정합니다. 이 소스의 값은 문자열입니다. 프로필은 이 환경 변수 계층보다 우선순위가 높으므로 해당 값을 다시 덮어쓸 수 있습니다.

## 프로젝트 구성 {#file-structure}

:::filetree{title="프로젝트 자동화"}
- `.xec/`
  - `config.yaml` — 대상, 작업 및 재사용 가능한 값
  - `profiles/`
    - `staging.yaml` — 선택적 별도 프로필
  - `scripts/`
    - `check.ts` — 타입이 지정된 오케스트레이션
  - `commands/`
    - `deploy.ts` — 네이티브 명령어 등록 및 구현
- `package.json` — 고정된 Xec 의존성 및 익숙한 작업 별칭
- `pnpm-lock.yaml` — 정확한 의존성 확인
:::

설정 파일과 잠금 파일은 커밋하세요. 자격 증명은 예제, 작업 인수 또는 소스 제어에 두지 말고 시크릿 공급자나 프로세스 환경에 보관하세요.

## 실행 전 검증 {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

검증은 설정 및 작업 정의 오류를 감지합니다. 선언된 모든 호스트에 연결하거나, 원격 권한을 확인하거나, 모든 스크립트를 실행하지는 않습니다. 스키마 검사의 성공은 준비 증거일 뿐, 배포 증명이 아닙니다.

`${cmd:...}`는 설정을 로드하는 동안 코드를 실행하므로 검토된 정확한 파일에 대한 신뢰가 필요합니다. 관찰 작업이 느리거나, 실패하거나, 부수 효과를 일으킬 수 있는 경우에는 리터럴 설정과 명시적 작업을 함께 사용하는 것이 좋습니다.

:::note 버전 범위
이 가이드들은 Xec 0.13.0을 기준으로 설명합니다. 명령어 기본값은 등록된 CLI 스키마를 사용하고, `doctor`는 제안된 변경 사항을 검증하며, 스캐폴딩은 지원되는 작업과 프로필을 생성합니다. 남아 있는 로더 제한 사항과 명시적 엄격 검사는 [설정 검증](./advanced/validation.md)을 참조하세요.
:::

## 참고 자료 {#see-also}

- [설정 파일 참조](./config-file.md)
- [대상](./targets/overview.md)
- [작업](./tasks/simple-tasks.md)
- [프로필](./profiles/overview.md)
- [네이티브 프로젝트 명령어](../commands/custom/creating-commands.md)
