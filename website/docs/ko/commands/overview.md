---
title: "명령어 시스템 개요"
description: "내장 명령어, 스크립트, 태스크 또는 네이티브 프로젝트 명령어 선택 가이드"
slug: "/ko/docs/commands/overview"
locale: "ko"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# 명령어 시스템 개요 {#command-system-overview}

Xec는 로컬 및 원격 실행을 위한 단일 운영자 인터페이스를 프로젝트에 제공합니다.
단일 작업에는 내장 명령어로 시작하세요. 재사용 가능한 오케스트레이션은 TypeScript나
설정에 유지하고, 자체 인자, 옵션 및 도움말이 필요한 경우에는 네이티브 명령어로
노출하세요.

## 인터페이스 선택하기 {#command-types}

| 요구 사항 | 인터페이스 | 예시 |
| --- | --- | --- |
| 설정된 SSH 호스트 점검 | 내장 명령어 | `xec on hosts.staging node --version` |
| 이름이 지정된 시퀀스 재사용 | 설정 태스크 | `xec run check` |
| 타입이 지정된 결과에 따른 분기 또는 복구 구현 | TypeScript 스크립트 | `xec run .xec/scripts/check.ts` |
| 검증된 프로젝트 작업 제공 | 네이티브 프로젝트 명령어 | 정의 후 `xec deploy --help` |
| 다른 애플리케이션에 실행 기능 내장 | Core/Ops 라이브러리 | 해당 애플리케이션에서 API 가져오기 |

프로젝트에서는 `deploy`, `build`, `test` 및 `release`를 정의합니다. 네이티브 옵션과
복구 기능을 갖춘 pnpm 릴리스에는 [`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)를
재사용하세요. 기존 빌드 도구는 자체 패키지 그래프와 캐시를 유지할 수 있습니다.

## 내장 명령어 {#1-built-in-commands}

| 명령어 | 목적 |
| --- | --- |
| [run](built-in/run.md) | 스크립트, 태스크, 인라인 프로그램 또는 REPL 실행 |
| [on](built-in/on.md) | SSH 호스트에서 실행 |
| [in](built-in/in.md) | 컨테이너 또는 Kubernetes 파드에서 실행 |
| [copy](built-in/copy.md) | 원본 경로와 대상 경로 간 전송 |
| [forward](built-in/forward.md) | 포트 포워딩 |
| [logs](built-in/logs.md) | 대상 로그 읽기 또는 추적 |
| [watch](built-in/watch.md) | 파일 변경 후 선언된 작업 실행 |
| `docker` | 공유 Docker API를 통해 Docker 리소스 운영 |
| [config](built-in/config.md) | 설정 검사 및 편집 |
| [inspect](built-in/inspect.md) | 대상, 태스크 및 프로젝트 메타데이터 검사 |
| [secrets](built-in/secrets.md) | 시크릿 제공자를 통해 값 관리 |
| [new](built-in/new.md) | 프로젝트, 스크립트, 명령어, 태스크 또는 프로필 스캐폴딩 |
| [doctor](built-in/doctor.md) | 로컬 실행 환경 검사 |
| [completion](built-in/completion.md) | 셸 자동 완성 생성 |

로컬 터미널, CI 및 AI 에이전트가 동일한 버전을 사용하도록 `pnpm exec xec`와 같이
고정된 설치 버전을 사용하세요. 설치된 명령어의 `--help`는 해당 버전에 대한 옵션
레퍼런스 역할을 합니다.

## 명령어 구조 {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

루트 플래그는 명령어 앞에 위치합니다. `--config`, `--profile` 및 `--dry-run`은
공통 루트 제어가 아닌 명령어별 옵션입니다. `--`는 스크립트 자체의 인자와 Xec 옵션을
구분합니다.

### 명령어 해석 {#command-resolution}

등록된 명령어가 해당 이름을 소유하지 않은 경우 태스크를 이름(`xec check`)으로 직접
호출할 수도 있습니다. `xec run check`는 태스크 실행 의도를 명시적으로 나타냅니다.
내장 명령어와 동적 명령어는 태스크 축약형보다 우선합니다. 로컬 실행 파일을 모호함 없이
실행하려면 `xec -- <executable> [arguments]`를 사용하세요. 현재 소스는 이 형식에서
리터럴 argv를 보존하고 프로젝트 탐색을 우회합니다. 원격 실행에는 명시적인 `on`, `in`
또는 태스크 대상이 필요합니다.

## 네이티브 프로젝트 명령어 {#command-development}

`.xec/commands/` 아래에 JavaScript 또는 TypeScript 파일을 배치하세요.
`command(program)`, `setup(program)` 또는 기본 등록 함수를 내보내세요.
제공된 Commander 프로그램에 인자, 옵션, 하위 명령어 및 액션을 등록하세요.
해당 스키마가 파싱과 생성된 도움말을 제공하므로, 전달용 명령어와 그 뒤에 두 번째
파서를 추가하지 마세요.

프로젝트 코드는 Xec 스크립팅 전역 객체와 공개 Core/Ops API를 사용할 수 있습니다.
Xec의 비공개 CLI 기본 클래스를 가져오지 마세요. 등록 및 탐색에 대한 자세한 내용은
[커스텀 명령어](custom/creating-commands.md)를 참조하세요.

## 대상 및 동시성 {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 병렬 실행 {#parallel-execution}

`on`은 기본적으로 순차 실행됩니다. 독립적인 작업에 대해서는 제한된 병렬 처리를
요청하세요. 호출하는 셸이 확장하지 않도록 대상 패턴을 따옴표로 감싸세요.
`hosts.staging`, `containers.worker`, `pods.api`와 같이 정규화된 이름을 사용하면
모호성을 피할 수 있습니다. copy 명령어는 원본, 대상, 목적지를 세 개의 개별 인자로
받는 것이 아니라 두 개의 엔드포인트를 받습니다.

## 계획, 출력 및 실패 {#error-handling}

### 미리 보기 {#dry-run-mode}

유용한 경우 효과를 적용하기 전에 명령어가 지원하는 `--dry-run`을 사용하세요. 이는
임의의 코드를 위한 샌드박스가 아니라 해당 명령어가 소유한 미리 보기 계약입니다.
현재 소스는 지원되는 드라이 런 중 로드 타임 명령어 평가를 거부하며, 배포된 0.12.0
버전에는 이러한 보호 기능이 모두 포함되어 있지 않습니다.

### 출력 및 종료 상태 {#exit-codes}

머신 판독 가능 출력 역시 명령어별로 다릅니다. 예를 들어 `xec config --output json validate`는
하나의 검증 문서를 반환합니다. 범용 출력 플래그로는 스크립트의 임의 stdout을 구조화된
수신 확인(receipt)으로 변환할 수 없습니다.

SSH 응답 손실이나 로컬 타임아웃이 원격 효과가 전혀 발생하지 않았음을 증명하지는
않습니다. 재시도하기 전에 동일한 작업과 대상 상태를 먼저 검사하세요. 처리된 실패 및
취소에 대한 자세한 내용은 [종료 코드](cli-reference.md#exit-codes)를 참조하세요.

## 참고 자료 {#see-also}

- [CLI 레퍼런스](./cli-reference.md)
- [설정](../configuration/overview.md)
- [커스텀 명령어 만들기](./custom/creating-commands.md)
- [이식 가능한 스크립트](../introduction/portable-scripts.md)
