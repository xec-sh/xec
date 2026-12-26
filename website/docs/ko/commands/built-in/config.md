---
title: "config"
description: "프로젝트 설정, 대상, 변수 및 태스크를 조회하고 편집합니다"
slug: "/ko/docs/commands/built-in/config"
locale: "ko"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config`는 실행 시 사용되는 것과 동일한 로더, 스키마 및 대상 정의를 통해 프로젝트 설정을 편집합니다. 변경 시 프로젝트 파일의 주석과 관련 없는 설정은 그대로 유지됩니다.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## 설정 읽기 {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list`는 해석된(resolved) 설정을 읽습니다. `--path`로 중첩된 하위 트리를 선택할 수 있으며, `list`에서는 `--json`도 사용할 수 있습니다. `get`은 점 표기법(dot notation)으로 단일 값을 선택합니다. `view --defaults`는 사람이 읽을 수 있는 보기에서 상속된 기본값을 구분하여 표시합니다.

## 값 편집 {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

`--json`으로 JSON 값을 파싱하지 않는 한 값은 문자열로 유지됩니다. `set`과 `unset`은 `--dry-run`을 지원하여 파일을 변경하지 않고 제안된 변경 사항을 표시합니다. 편집은 프로젝트 문서만 변경하며, 상속된 설정은 원래 소스에 그대로 유지됩니다.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## 대화형 편집 {#interactive-editing}

터미널에서 `xec config`를 실행하여 대상, 변수, 태스크, 기본값 및 사용자 정의 설정을 탐색할 수 있습니다. 대화형 편집기는 Kit 프롬프트를 사용합니다. 취소하면 변경 사항이 커밋되기 전에 현재 편집이 종료됩니다.

대화형 명령은 터미널 입력과 출력이 모두 필요합니다. CI, 리다이렉션된 입력, `--quiet` 및 머신 출력 모드에서는 이를 지원하는 작업에 대해 명시적 인수를 제공해야 합니다.

## 대상 {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add`는 SSH 호스트, Docker 컨테이너 또는 Kubernetes 파드와 해당 연결 설정을 입력받습니다. `edit`는 지정한 이름의 정의를 엽니다. `hosts.staging`이나 `containers.worker`와 같은 정규화된 식별자(qualified identifier)를 사용하면 정확한 항목을 선택할 수 있습니다. 단일 정의를 고유하게 식별할 수 있는 경우에는 짧은 이름만으로도 허용됩니다.

`delete`는 확인을 요청합니다. 자동화 환경에서는 `--force`를 지정하여 해당 이름의 정의 삭제를 명시적으로 확인할 수 있습니다. `add`, `edit`, `delete` 모두 `--dry-run`을 지원합니다.

## 변수 {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

`vars set`에 값을 전달하면 빈 문자열을 포함하여 해당 값이 직접 기록됩니다. 값을 생략하면 입력 프롬프트가 열립니다. 변수 이름은 대문자, 숫자 및 밑줄(`_`)을 사용하며 문자 또는 밑줄로 시작해야 합니다.

`import`는 지정된 `.env` 파일에서 할당문을 읽어옵니다. `export`는 현재 변수를 지정된 파일에 기록합니다. 저장된 `$secret:` 참조는 독자에게 `xec secrets get` 사용을 안내하는 주석으로 출력됩니다.

`vars delete`는 `--force`가 지정되지 않은 경우 터미널에서 확인을 요청합니다. `set`, `delete`, `import`는 `--dry-run`을 지원합니다.

## 태스크 {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view`는 지정한 이름의 태스크를 표시합니다. `create`는 대화형 정의 편집기를 엽니다. `validate`는 실행기(executor)가 지원하는 태스크 형식을 검사합니다. `delete`는 지정한 정확한 이름의 태스크 삭제를 확인하며, 자동화를 위해 `--force`를 사용할 수 있습니다. `create`와 `delete`는 `--dry-run`을 지원합니다.

## 기본값 {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

네 가지 편집기는 전체 프롬프트 흐름이 성공한 후 대상 또는 명령어 기본값을 기록합니다. 각 편집기는 `--dry-run`을 지원합니다. 일반 파일에서는 기본값을 암묵적으로 유지할 수 있습니다. 무인 환경에서 명시적으로 변경하려면 `config set`을 사용하십시오.

현재 소스는 등록된 네이티브 명령어 옵션과 하위 명령어에서 명령어 기본값 편집기를 도출합니다. 더 이상 존재하지 않는 `exec`, `sync` 또는 별칭 전용 `cp` 스키마를 노출하지 않습니다. 알 수 없는 키와 호출 전용 제어 옵션은 거부됩니다. 이 변경 사항은 배포된 0.12.0보다 최신입니다.

## 검증 및 doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate`는 설정을 로드하고 스키마, 대상 및 태스크 정의의 문제를 보고합니다. 검증 오류가 발생하면 실패 종료 상태를 반환합니다. `validate --output json`은 `valid`, `errors`, `warnings`가 포함된 단일 문서를 반환합니다. `doctor --output json`은 변경 사항과 검증 결과를 하나의 문서에 담아 반환합니다.

`doctor`는 설정 버전을 정규화하고 누락된 프로젝트 메타데이터를 제안합니다. 현재 소스에서는 수정 사항을 기록하기 전에 제안된 전체 후보를 검증하며, 잘못된 네이티브 명령어 옵션이 있는 경우에도 기록을 차단합니다. `--dry-run`은 해당 후보를 저장하지 않고 검증 및 미리 보기를 수행합니다. `--defaults`는 모든 CLI 또는 어댑터 기본값의 별도 목록이 아니라 공유 기준선(`version: '1.0'` 및 로컬 대상)을 추가합니다.

이러한 검증 및 기본값 수정 사항은 npm 0.12.0보다 최신입니다. 해당 릴리스에서는 제안된 편집 내용을 검토하고 편집 후 명시적으로 검증을 실행하십시오. 메타데이터는 선택 사항이며, Kubernetes 대상은 명시적인 파드 이름 없이 레이블만으로 파드를 선택할 수 있습니다.

## 설정 신뢰 {#configuration-trust}

명령어 치환(command substitution)이 포함된 설정은 로드 중에 코드를 실행할 수 있습니다. 승인은 검토된 파일 내용과 연결됩니다.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust`는 명령어를 로드하지 않고 가장 가까운 `.xec/config.yaml` 또는 `.xec/config.yml`을 찾은 다음 승인을 요청합니다. `--list`는 기존 승인을 표시합니다. `--revoke`는 선택된 프로젝트 설정에 대한 승인을 취소합니다.

## 관련 가이드 {#related-guides}

- [설정 파일](../../configuration/config-file.md)
- [설정 검증](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
