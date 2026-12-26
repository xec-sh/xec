---
title: "설정 파일 구조"
description: "설정 필드, 소스 우선순위 및 구현된 런타임 경계"
slug: "/ko/docs/configuration/config-file"
locale: "ko"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# 설정 파일 구조 {#configuration-file-structure}

프로젝트 파일은 재사용 가능한 값, 실행 대상 및 작업을 기술합니다. 형식 버전은 `version: '1.0'`이며, 설치된 Xec 패키지 버전과는 독립적입니다. `name`과 `description`은 선택적 메타데이터입니다.

## 파일 위치 {#file-location}

작업 디렉터리에서 시작하여 탐색은 `.xec/config.yaml` 또는 `.xec/config.yml`을 포함하는 가장 가까운 상위 디렉터리를 우선으로 찾고, 그다음으로 `workspaces`가 있는 가장 가까운 `package.json`, 그다음으로 가장 가까운 `.git` 루트를 찾습니다. 모두 없으면 작업 디렉터리로 폴백합니다.

선택된 루트 내에서는 `.xec/config.yaml`과 `.xec/config.yml`이 루트 수준의 `xec.yaml`과 `xec.yml`보다 우선합니다. 작업 디렉터리가 루트와 다른 경우, 루트 수준 파일보다 먼저 작업 디렉터리의 `.xec` 후보도 확인합니다. 가장 먼저 찾은 프로젝트 파일이 사용되며, 이 후보들이 모두 병합되지는 않습니다.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

명시적인 `--config`는 해당 옵션을 지원하는 명령어에서 프로젝트 탐색을 대체합니다. 반면에 `XEC_CONFIG`는 탐색된 설정에 우선순위가 더 높은 파일을 추가합니다. 두 옵션 모두 전역, 환경 또는 프로필 레이어를 제거하지는 않습니다.

## 루트 구조 {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### 파일 형식 {#file-format}

UTF-8 YAML을 사용하고 문자열로 유지해야 하는 값은 따옴표로 감싸세요. 두 칸 들여쓰기를 사용하면 매핑의 가독성이 좋아집니다. 중복 매핑 키는 별도의 설정 레이어를 표현할 수 없으므로 사용하지 마세요.

## 변수 {#variables-section}

변수는 문자열, 숫자, 불리언, 배열 및 중첩 객체와 같은 재사용 가능한 설정 데이터입니다.

### 보간 {#variable-interpolation}

| 참조 | 의미 |
| --- | --- |
| `${vars.app.name}` 또는 `${app.name}` | 설정 변수 |
| `${env.HOME}` | 프로세스 환경 변수 |
| `${env.DEPLOY_ENV:staging}` | 리터럴 폴백이 있는 환경 변수 |
| `${params.message}` | 해당 호출에서 해석되는 작업 매개변수 |
| `${secrets.api_key}` 또는 `${secret:api_key}` | 선택된 비밀 공급자의 값 |
| `${cmd:git rev-parse --short HEAD}` | 로드 시점 셸 명령의 앞뒤 공백이 제거된 표준 출력 |

폴백 구분자는 Bash의 `:-`가 아니라 `:`입니다. 해석되지 않는 참조는 실패하며, 빈 값으로 조용히 대체되지 않습니다. 설정 변수 이름으로 예약된 네임스페이스인 `env`, `params`, `cmd` 또는 `secret`을 사용하지 마세요.

### 명령 치환 {#command-substitution}

명령 참조는 실행 가능한 설정입니다. 로드하기 전에 [설정 신뢰](../commands/built-in/config.md#configuration-trust)를 통해 정확한 파일을 검토하고 승인하세요. 명령이 실패하면 로딩도 실패합니다. `ConfigurationManager`를 통해 저장하면 해석된 비밀이나 표준 출력을 디스크에 기록하지 않고 원본 템플릿을 유지합니다.

현재 소스는 매개변수, 환경 재정의, 비밀 및 명령 표준 출력을 최종 데이터로 취급하며, 이를 새 템플릿으로 재귀적으로 평가하지 않습니다. 이 보안 수정 사항은 배포된 0.12.0보다 최신입니다. 업그레이드하기 전까지는 신뢰할 수 없는 값을 보간된 셸 명령 정의에 전달하지 마세요.

## 대상 {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

이들은 선언일 뿐이며, 이 예제가 호스트, 컨테이너 또는 파드를 생성하지는 않습니다. 다른 대상이 같은 짧은 이름을 가질 수 있는 경우 `hosts.staging`과 같이 정규화된 참조를 사용하세요. SSH 설정에서 필드는 `user`이며, 프로그래밍 방식의 Core API는 `username`을 사용합니다. 연결하기 전에 검증된 호스트 키를 검토하세요.

실행 마감 시간은 `targets.defaults.timeout`이나 특정 작업에 지정하세요. 루트 수준의 `timeout`이나 `XEC_TIMEOUT` 실행 설정은 없습니다. 어댑터별 기본값은 `targets.defaults.ssh`, `.docker` 또는 `.kubernetes` 아래에 속합니다. 지원되는 필드는 [대상 참조](./targets/overview.md)를 확인하세요.

## 작업 {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

작업은 하나의 명령, 하나의 스크립트 또는 단계 목록을 사용합니다. 단계는 명령, 스크립트 또는 이름이 지정된 다른 작업을 실행할 수 있습니다. 임의의 YAML 키에서 지원되지 않는 기능을 추론해서는 안 됩니다. 스케줄링, 작업 캐싱, 이벤트 훅 및 자동 롤백은 설정 작업 실행기에 구현되어 있지 않습니다. 현재 소스는 이전에 허용되던 이러한 선언을 명시적으로 거부합니다.

작업 및 단계 기본값, 팬아웃, 취소 및 실패 정책에 대한 자세한 내용은 [작업 가이드](./tasks/simple-tasks.md)를 참조하세요. 스크립트는 Ops를 통해 더 풍부한 워크플로를 구현할 수 있습니다. 복구 명령 자체가 복구 성공을 증명하지는 않으므로, 성공을 보고하기 전에 사후 조건을 검증하세요.

## 프로필 {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

프로필은 `vars`와 `targets`를 재정의합니다. `XEC_PROFILE=staging`, 라이브러리의 `profile` 옵션 또는 CLI 명령어의 선언된 `--profile` 옵션으로 프로필을 선택하세요. 이는 범용 루트 플래그가 아니며, `xec run`은 `XEC_PROFILE`을 사용합니다. 별도의 `.xec/profiles/staging.yaml` 파일에는 `profiles:` 래퍼 없이 프로필 본문만 포함됩니다. 상속된 프로필은 반드시 존재해야 하며, 상속 관계를 명시적으로 유지하세요.

## 명령어 기본값 {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

현재 소스는 CLI를 파싱하는 것과 동일한 Commander 옵션 트리를 기준으로 이러한 기본값을 검증합니다. 정규 명령어 이름(`cp`가 아닌 `copy`), 카멜 표기법(camel-cased) 옵션 이름 및 실제 중첩 하위 명령어 이름을 사용하세요. 설정된 값은 파서 기본값을 재정의하며, `false`, `0` 및 빈 문자열을 포함한 명시적 CLI 값이 우선합니다. 알 수 없는 키는 해당 작업이 시작되기 전에 실패합니다.

이 섹션을 사용하는 명령어는 `on`, `in`, `copy`, `forward`, `watch`, `logs` 및 `docker`입니다. `config`, `profile`, `dryRun`, `output`과 같은 호출 제어 옵션은 명령줄에서 선택해야 합니다. 포괄적인 `commands.defaults`는 존재하지 않습니다. 이러한 우선순위 및 검증 수정 사항은 npm 0.12.0에는 포함되어 있지 않으므로, 해당 버전을 사용하는 경우 중요한 옵션을 명시적으로 전달하고 실제 동작을 확인하세요.

## 스크립트 {#scripts-section}

기존 스키마에는 `scripts.env`, `scripts.globals` 및 `scripts.sandbox`가 포함되어 있지만, 스크립트 로더는 이러한 제어를 구현하지 않습니다. `profile.env` 역시 `scripts.env`에 전달되므로 프로세스를 구성하는 신뢰할 수 있는 방법이 아닙니다. 이 중 어느 것도 보안 경계로 사용하지 마세요.

프로세스 값은 스크립트나 작업/대상의 `env` 매핑에서 명시적으로 설정하세요. 모듈은 명시적으로 가져오세요. 격리를 위해서는 실제 컨테이너나 다른 실행 경계를 사용하고 해당 제한 사항을 검증하세요.

## 비밀 {#secrets-section}

```yaml
secrets:
  provider: env
```

구현된 공급자는 `local`, `env` 및 `git`입니다. 환경 공급자는 기본적으로 `SECRET_*` 변수를 읽습니다. 로컬 공급자는 암호화된 비밀을 저장하며, [secrets 명령어](../commands/built-in/secrets.md)를 통해 저장소를 구성할 수 있습니다. `vault`, `aws-secrets`, `1password`, `dotenv`와 같이 선언된 이름들은 구현체가 없으므로 거부됩니다.

공급자 설정은 일반 변수 보간보다 먼저 선택되므로, 공급자 설정 내부의 `${...}` 표현식이 이미 해석되었다고 가정하지 마세요. 공급자 API가 요구하는 구체적인 설정을 전달하세요.

## 지원되지 않는 확장 {#extensions-section}

배포된 0.12.0은 `extensions` 배열을 허용했지만 그 안에서 아무것도 로드하지 않았습니다. 현재 소스는 해당 스키마를 제거하고 초기화나 명령 치환 전에 이 키를 거부합니다. 네이티브 명령어는 `.xec/commands/`에 두거나, 스크립트에서 일반 패키지를 가져오거나, 작업을 직접 선언하세요. 확장 매니페스트나 확장 설치 수명 주기는 존재하지 않습니다.

## 설정 우선순위 {#configuration-precedence}

| 우선순위 (낮음 → 높음) | 소스 |
| --- | --- |
| 1 | 내장 기본값 |
| 2 | 전역 설정 |
| 3 | 프로젝트 파일 또는 명시적 `--config` 파일 |
| 4 | 추가 `XEC_CONFIG` 파일 |
| 5 | `XEC_*` 경로 기반 재정의 |
| 6 | 활성 프로필 |

예를 들어 `XEC_VARS_APP_NAME=web`은 `vars.app.name` 위치에 문자열 `web`을 기록합니다. 모든 밑줄은 경로 구성 요소를 구분하므로, 이 메커니즘으로는 키 이름의 리터럴 밑줄을 표현할 수 없습니다. 작업 매개변수는 별도의 호출 데이터입니다. 또한 현재 소스는 검토된 설정 파일이 아닌 환경 경로를 통해 제공되는 실행 가능한 작업/프로필 정의를 거부합니다.

## 검증 {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI는 설정과 네이티브 명령어 기본값 스키마를 검사합니다. 이것이 원격 접근, 스크립트 정확성 또는 배포 상태를 증명하지는 않습니다. `doctor`는 명시적인 편집 작업이므로 적용하기 전에 제안된 변경 사항을 검토하세요. 임의로 가정한 이전 설정 형식으로부터의 자동 마이그레이션은 보장되지 않습니다.

## 참고 항목 {#see-also}

- [설정 개요](./overview.md)
- [설정 CLI](../commands/built-in/config.md)
- [변수](./variables/overview.md)
- [작업](./tasks/simple-tasks.md)
- [대상](./targets/overview.md)
