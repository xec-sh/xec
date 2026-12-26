---
title: "inspect"
description: "작업, 대상, 변수, 스크립트, 명령 및 로컬 런타임 검사"
slug: "/ko/docs/commands/built-in/inspect"
locale: "ko"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect`는 일반 구성 및 작업 관리자를 통해 프로젝트 정의를 읽어 선택한 리소스, 해석된 값 및 실행 계획을 표시합니다.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## 리소스 유형 {#resource-types}

| 유형 | 내용 | 선택적 이름 |
| --- | --- | --- |
| `tasks` | 작업 정의 및 메타데이터 | 작업 이름 |
| `targets` | 구성된 호스트, 컨테이너, 파드 및 로컬 대상 | 정규화된 이름 또는 기본 대상 이름 |
| `vars` | 구성 변수 | 변수 이름 |
| `scripts` | `.xec/scripts` 아래의 파일 | 스크립트 이름 |
| `commands` | 내장 명령 및 검색된 사용자 정의 명령 | 명령 이름 |
| `system` | 로컬 런타임 및 환경 관찰 정보 | 시스템 범주 |
| `cache` | 모듈 캐시 통계 | `stats` 또는 `clear` |
| `all` | 프로젝트 리소스 및 시스템 관찰 정보 | 리소스 이름 필터 |

인수 없이 `xec inspect`를 실행하면 Kit 메뉴가 열립니다. 이를 위해서는 대화형 터미널이 필요합니다. 취소하면 현재 검사가 종료됩니다. 파이프 및 CI 환경에서는 리소스 유형을 명시적으로 선택하세요.

## 작업 및 실행 계획 {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain`은 작업 관리자에 지정된 작업의 실행 계획을 요청하여 결과 메타데이터에 포함합니다. `--resolve`는 원본 정의와 함께 보간(interpolation)된 값 또는 해석 오류를 포함합니다.

## 대상 {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

정규화된 식별자는 구성된 스코프를 선택합니다. 기본 이름(bare name)은 여러 대상 그룹의 항목을 표시할 수 있습니다. 지정된 대상에 대해 `--validate`는 정의를 해석하고 해석 오류를 보고합니다. 원격 연결 상태를 측정하려면 실행 명령이나 상태 확인 명령을 사용하세요.

## 변수 {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

변수 결과에는 저장된 값, 타입 및 보간 포함 여부가 포함됩니다. `--resolve`는 메타데이터에 해석된 값 또는 해당 오류를 추가합니다.

## 스크립트 및 명령 {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

스크립트 검사는 `.xec/scripts`의 경로와 메타데이터를 보고합니다. 명령 검사는 CLI의 명령 검색 기능을 사용하여 검색 오류를 포함한 내장 정의와 사용자 정의 정의를 모두 보고합니다.

## 로컬 시스템 {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

시스템 범주는 `runtime`, `os`, `hardware`, `environment`, `network`, `tools`, `project`입니다. 도구 버전은 실제 로컬 버전 명령에서 가져옵니다. 누락된 도구는 사용할 수 없음으로 보고됩니다. development, test 및 production 환경 설정에서도 동일한 검사 경로가 실행됩니다.

`--explain`은 텍스트 모드에서 상세한 시스템 정보를 렌더링합니다. 기계 출력은 구조화된 결과를 유지합니다.

## 모듈 캐시 {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats`는 메모리 항목, 파일 시스템 항목, 크기 및 캐시 디렉터리를 보고합니다. `clear`는 모듈 로더를 통해 캐시된 모듈을 명시적으로 제거합니다.

## 필터링 및 출력 {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter`는 대소문자를 구분하지 않는 JavaScript 정규 표현식을 각 리소스 이름과 해당 데이터에 적용합니다. `--format`은 `table`, `tree`, `json` 또는 `yaml`을 선택합니다. 공통 `--output` 플래그는 자동화를 위해 `text`, `json`, `yaml` 또는 `csv`를 선택합니다. JSON 및 YAML 출력에는 메타데이터를 포함한 전체 리소스 레코드가 포함됩니다.

| 옵션 | 효과 |
| --- | --- |
| `-c, --config <path>` | 지정한 구성 파일 로드 |
| `-p, --profile <name>` | 구성 프로필 선택 |
| `-f, --filter <pattern>` | 이름 및 데이터 필터링 |
| `-r, --resolve` | 보간 결과 포함 |
| `-e, --explain` | 지정된 작업 계획 또는 상세 시스템 보기 포함 |
| `--validate` | 지정된 대상 정의 유효성 검사 |
| `-v, --verbose` | 추가 텍스트 진단 정보 포함 |

## 관련 가이드 {#related-guides}

- [Config](./config.md)
- [작업 구성](../../configuration/tasks/overview.md)
- [사용자 정의 명령](../custom/creating-commands.md)
