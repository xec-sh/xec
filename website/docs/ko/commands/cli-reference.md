---
title: "CLI 레퍼런스"
description: "설치된 명령어 문법, 옵션 범위, 환경 변수 및 실패 계약"
slug: "/ko/docs/commands/cli-reference"
locale: "ko"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI 레퍼런스 {#cli-reference}

`pnpm exec xec`와 같이 프로젝트에 고정된(pinned) CLI를 사용하십시오. 아래 예제는 해당 설치 구성을 기준으로 합니다. 내장 명령어 이름과 별칭은 `apps/xec/src/utils/command-manifest.ts`에 선언되어 있으며, 각 명령어는 자체 네이티브 옵션 스키마를 소유합니다.

## 개요 {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

태스크 축약형(`xec check`)은 등록된 명령어가 해당 이름을 소유하지 않은 경우에만 사용할 수 있습니다. `deploy`, `build` 및 `test`는 내장 워크플로가 아니라 프로젝트 정의입니다. 사용하기 전에 프로젝트에서 해당 도움말이나 태스크 정의를 확인하십시오.

## 전역 옵션 {#global-options}

| 옵션 | 설명 |
| --- | --- |
| `-h, --help` | 루트 또는 선택한 명령어의 도움말을 표시합니다 |
| `-V, --version` | 설치된 CLI 버전을 표시합니다 |
| `--cwd <path>` | 탐색 및 실행 전에 작업 디렉터리를 설정합니다 |
| `-v, --verbose` | 상세 진단 출력을 활성화합니다 |
| `-q, --quiet` | Xec의 비필수 출력을 억제합니다 |
| `--no-color` | 색상 출력을 비활성화합니다 |
| `-e, --eval <code>` | Xec의 스크립트 런타임에서 코드를 평가합니다 |
| `--repl` | 대화형 스크립트 런타임을 엽니다 |

### 옵션 범위 {#output-control}

루트 옵션은 명령어 단어 앞에 배치하십시오. 짧은 플래그는 명령어 내에서 다른 의미를 가질 수 있습니다. 예를 들어 루트 `-v`는 상세(verbose) 출력을 의미하지만 `logs -v`는 필터 반전(invert)을 의미합니다. 조용한 모드(`--quiet`)는 프로젝트 코드가 출력하는 임의의 출력을 억제할 수 없습니다.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

명시적 로컬 실행의 경우 `xec -- <executable> [arguments]`는 각 인수를 데이터로 보존합니다. 공백, 따옴표, 달러 기호 및 셸 연산자는 재해석되지 않습니다. 셸이 의도된 작업인 경우 POSIX에서 `xec -- sh -c 'printf "%s\\n" hello | wc -l'`과 같이 셸을 명시적으로 요청하십시오.
현재 소스는 이 형식에 대해 프로젝트 명령어/설정 탐색을 우회하며 호스트, 컨테이너 또는 파드를 추측하지 않습니다. 원격 실행에는 `on` 또는 `in`을 사용하십시오.
이러한 argv 및 탐색 수정 사항은 npm 0.12.0보다 최신입니다.

## 명령어 옵션 {#command-options}

설치된 스키마에 대해서는 `xec <command> --help`와 하위 명령어 도움말을 확인하십시오. `--config`, `--profile`, `--dry-run` 및 `--output`은 루트 플래그가 아닙니다. 이들의 지원 여부와 범위는 선택한 작업에 속합니다.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 동시성 {#parallel-execution}

`copy`는 정확히 두 개의 엔드포인트를 인수로 받으며 `--timeout` 옵션을 가지지 않습니다. `on`은 `--parallel`을 지정하지 않는 한 순차적으로 실행되며, 동시성 제한 기본값은 10입니다. `copy`는 병렬 복사가 요청될 때 제한값 4를 사용합니다. 제한값은 동시 작업 수를 설명할 뿐 선형적인 속도 향상을 보장하지는 않습니다.

### 스크립트 {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### 태스크 매개변수 {#3-task-execution}

태스크 예제를 실행하려면 `message` 매개변수가 선언된 `hello` 태스크가 필요합니다. 알 수 없는 스크립트 인수는 그대로 전달되지만, 태스크 매개변수는 이름을 지정해야 하며 태스크 정의에 따라 검증됩니다. `profile`이라는 이름의 태스크 매개변수는 프로필 선택기가 아닙니다. 태스크 설정 프로필은 `XEC_PROFILE`로 선택하십시오.

`.ts`, `.js` 또는 `.mjs` 파일도 직접 호출할 수 있습니다. 스크립트는 `args`, `argv`, `$` 및 문서화된 스크립팅 유틸리티와 함께 로컬에서 실행됩니다. 셸 명령어가 실행되는 위치는 스크립트의 실행 엔진이 선택합니다. TypeScript 변환은 Xec의 로더를 사용하므로 별도의 `tsx` 또는 `ts-node` 부트스트랩이 필요하지 않습니다.

### 동적 명령어 {#5-dynamic-commands}

프로젝트는 `.xec/commands/`에 있는 명령어를 소유합니다. 여기서 내보낸 등록 함수는 네이티브 Commander 프로그램을 전달받습니다. 검증과 도움말은 해당 스키마에 배치하고, 액션 내에서는 공개 Core/Ops API를 호출하십시오. 동적 명령어는 신뢰된 프로그램 코드이며 모듈 로드 중에도 부수 효과를 일으킬 수 있습니다. `--help`나 사용자 정의 `--dry-run` 플래그는 범용 샌드박스가 아닙니다.

## 설정 우선순위 {#configuration-precedence}

설정 계층은 낮은 순서부터 높은 순서로 내장 기준선, 전역 파일, 프로젝트 파일, 추가 `XEC_CONFIG` 파일, `XEC_*` 값, 활성 프로필 순입니다. 그다음 해당 CLI 명령어가 명시적 명령어 옵션을 적용합니다. 태스크 매개변수는 별도의 호출 네임스페이스입니다.

### CLI 및 명령어 기본값 {#1-command-line-options}

현재 소스는 해당 명령어의 실제 스키마에서 명령어 기본값을 해석합니다. 명시적 CLI 값이 설정보다 우선하며, 설정은 파서 기본값보다 우선합니다. 명시적인 `false`, `0` 및 빈 문자열을 유지하고 알 수 없는 키는 거부합니다. 이러한 수정 사항은 npm 0.12.0에 포함되어 있지 않으므로, 해당 릴리스에서는 중요한 값을 명시적으로 전달하십시오. [설정 필드](../configuration/config-file.md#commands-section)를 참조하십시오.

## 환경 변수 {#environment-variables}

| 변수 | 설명 |
| --- | --- |
| `XEC_HOME_DIR` | `~/.xec` 대신 사용할 전역 설정 디렉터리 |
| `XEC_CONFIG` | 프로젝트 파일보다 우선하는 추가 설정 파일 |
| `XEC_PROFILE` | 활성 설정 프로필 |
| `XEC_COMMANDS_PATH` | 추가 동적 명령어 디렉터리 |
| `XEC_DEBUG` | 관련 하위 시스템의 추가 진단 출력 |
| `XEC_NO_INTERACTIVE` | 스캐폴드 프롬프트 비활성화; 비터미널 실행에서도 프롬프트를 사용할 수 없음 |
| `NO_COLOR`, `FORCE_COLOR=0` | 표준 색상 제어 |

경로 재정의는 소문자로 변환되고 모든 밑줄(`_`)을 점(`.`)으로 치환합니다. 예를 들어 `XEC_VARS_APP_NAME=web`은 `vars.app.name = 'web'`을 의미합니다. 값은 문자열로 유지됩니다. `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` 또는 `XEC_VERBOSE`라는 이름의 범용 실행 제어 변수는 존재하지 않습니다. 명령어의 실제 옵션이나 대상/태스크 설정을 사용하십시오.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

이 할당문은 POSIX 셸 문법을 사용합니다. Windows에서는 호출하는 셸의 문법을 사용하여 프로세스 환경 변수를 설정하십시오. Xec는 호스트 셸을 재작성하지 않습니다.

## 미리 보기 및 머신 출력 {#preview-and-machine-output}

지원되는 드라이 런(`--dry-run`)은 실제 효과를 실행하지 않고 알려진 내용을 식별해야 합니다. 현재 소스는 드라이 런 중 설정의 명령어 치환을 거부합니다. 스크립트/평가(eval) 미리 보기는 프로그램을 평가하지 않으므로 그 효과를 나열할 수 없습니다. `new`는 `--dry-run` 플래그 뒤에서 파일을 기록하는 대신 지원되지 않는 미리 보기를 명시적으로 거부합니다. 이러한 보호 기능은 npm 0.12.0보다 최신입니다.

명령어가 구조화된 결과를 정의하는 경우에만 구조화된 출력을 사용하십시오. `xec config --output json validate`는 `valid`, `errors` 및 `warnings`를 반환합니다. 색상이 지정된 텍스트를 배포 영수증으로 파싱하거나, 범용 출력 플래그가 프로젝트 스크립트가 출력하는 모든 내용을 직렬화할 것이라고 가정하지 마십시오.

### 워크스페이스 릴리스 {#workspace-release}

[명령어를 등록](../ops/release.md#use-the-library-in-another-workspace)한 후 `pnpm exec xec release --help`를 실행하십시오. 한 번의 호출당 하나의 작업을 선택하십시오.

| 작업 | 확인 시 동작 |
| --- | --- |
| `--list-packages` | 의존성 순서대로 공개 목록을 출력합니다. 버전이나 확인이 필요하지 않습니다. |
| `--prepare` | 버전을 커밋하고 빌드하며 아카이브를 검증하고 로컬 태그를 생성합니다. 캐시된 의존성을 사용하려면 `--offline`을 추가하십시오. |
| `--push` | 설정된 브랜치와 정확한 태그를 원자적으로 푸시합니다. |
| `--ship` 또는 `--resume` | 설정된 푸시 CI를 요구하고 레지스트리 업로드를 조정(reconcile)하며 GitHub를 검증합니다. Omnitron 게시에만 `--managed-registry`를 추가하십시오. |
| `--github-only` | 기존 업로드를 모두 검증하고 GitHub를 복구합니다. 이 작업만 `--workspace <path>`를 허용합니다. |

앞에 `v`가 없는 정확한 버전을 지정하십시오. 로컬 계획 확인에는 `--dry-run`을, 선택한 작업 실행에는 `--yes`를 사용하십시오. 계획 단계에서는 원격 서비스에 질의하지 않습니다. 배포 및 복구 시도 전반에 걸쳐 동일한 [릴리스 노트 기준선](../ops/release.md#changelog-and-release-notes)을 유지하십시오.

## 종료 코드 {#exit-codes}

공유 오류 핸들러는 인식된 오류를 다음과 같이 매핑합니다. 네이티브 파서 오류, 일반 throw된 오류 및 명시적 프로젝트 종료 코드는 다른 출처를 가질 수 있으며, 코드 `1`만으로는 작업의 원격 결과를 분류할 수 없습니다.

| 코드 | 의미 |
| --- | --- |
| 0 | 명령어가 성공적으로 완료됨 |
| 1 | 일반 또는 미분류 실패 |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | `SIGINT` / `SIGTERM` 취소 |

완료된 하위 명령어는 조용한 모드에서도 0이 아닌 종료 코드를 유지합니다. 성공한 직접 명령어의 경우 stdout과 stderr는 해당 스트림과 공백을 유지하며, 조용한 모드는 캡처된 두 스트림을 모두 억제합니다. 실패한 명령어는 진단을 위해 stderr를 사용합니다. 현재 소스는 캡처된 각 스트림의 편집(redacted)된 미리 보기를 16 KiB로 제한하여 포함하고 잘림(truncation) 여부를 명시적으로 표시합니다. JSON/YAML 오류는 사용 가능한 경우 `exitCode`, `signal`, `stdout`, `stderr` 및 `outputTruncated`를 유지하며, 디버그 모드에서도 해당 문서 앞뒤에 텍스트를 추가하지 않습니다. 중첩된 명령어 원인도 동일한 미리 보기를 사용합니다. 이는 npm 0.12.0에서 누락되었던 출력/상태 문제를 수정한 것입니다. 이 제한은 Core 결과 캡처 계약이 아니라 진단 표시(diagnostic display)에 적용됩니다.

### 취소 {#cancellation}

현재 소스는 첫 번째 종료 시그널 수신 시 소유 실행 범위를 중단하고 정리 완료를 기다립니다. 작업 자체의 마감 기한(deadline)은 여전히 적용됩니다. 두 번째 시그널은 강제 종료를 수행하며 불완전한 정리를 보고합니다. 이 조율된 취소 경로는 배포된 0.12.0보다 최신입니다.

대기 중인 정리를 우회하는 `process.exit()`보다 스크립트에서 반환하거나 예외를 throw하는 방식을 우선 사용하십시오. 로컬 취소나 전송 손실이 원격 변경 사항이 롤백되었음을 입증하지는 않습니다. 다시 시도하기 전에 대상 상태를 조정(reconcile)하십시오.

## 문제 해결 {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

`<command>`를 진단하려는 명령어로 바꾸십시오. 설치된 버전과 해당 도움말을 프로젝트 락파일(lockfile)과 비교하십시오. 단순히 명령어 파싱을 진단하기 위해 공유 캐시를 삭제하거나 서비스를 재시작하지 마십시오.

### 성능 측정 {#performance-profiling}

지연 시간 보고서에는 명령어, 설치된 버전, 런타임, 플랫폼, 콜드/웜 캐시 상태 및 반복 측정 시간을 기록하십시오. SSH 핸드셰이크, 모듈 컴파일 또는 프로젝트 탐색에 대한 보편적인 밀리초 또는 메모리 보장은 없습니다.

## 참고 항목 {#see-also}

- [명령어 인터페이스 선택](./overview.md)
- [설정 파일](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [사용자 정의 명령어](./custom/creating-commands.md)
- [이식 가능한 스크립트](../introduction/portable-scripts.md)
