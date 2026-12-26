---
title: "변수 개요"
description: "Xec 구성의 변수 시스템 이해하기"
slug: "/ko/docs/configuration/variables/overview"
locale: "ko"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# 변수 개요 {#variables-overview}

변수는 Xec 구성 전반에서 재사용할 수 있는 동적 구성 값을 제공합니다. 이를 통해 다양한 환경과 컨텍스트에 맞게 적용되는 유연하고 DRY(Don't Repeat Yourself)한 구성을 작성할 수 있습니다.

## 변수 유형 {#variable-types}

### 단순 변수 {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### 복합 변수 {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## 변수 보간 {#variable-interpolation}

### 기본 보간 {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### 중첩 변수 {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### 배열 접근 {#array-access}

배열 요소는 점-인덱스 표기법(dot-index notation)으로 지정합니다(`${servers[0]}`와 같은 대괄호 구문은 지원되지 않습니다):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## 변수 소스 {#variable-sources}

### 1. 구성 변수 {#1-configuration-variables}

`vars` 섹션에 정의됩니다:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. 환경 변수 {#2-environment-variables}

시스템 환경 변수에 접근합니다:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. 시크릿 {#3-secrets}

보안 값에 접근합니다:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. 태스크 매개변수 {#4-task-parameters}

태스크 매개변수에 접근합니다:

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. 명령 치환 {#5-command-substitution}

`${cmd:command}`는 **구성을 로드할 때** 셸 명령을 실행하고 앞뒤 공백을 제거한 표준 출력(stdout)으로 치환합니다:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

이러한 명령은 구성을 로드할 때마다 실행되므로 빠르게 동작하도록 유지하세요. 명령이 실패하면 구성을 로드하는 과정도 상세한 오류와 함께 실패합니다. 해석된 출력은 구성을 저장할 때 디스크에 다시 기록되지 않습니다.

:::danger 이를 사용하는 구성은 실행 가능한 코드입니다

이 명령은 xec 명령어가 해당 파일을 읽을 때마다 사용자의 권한과 자격 증명으로 실행됩니다. 구성 파일도 다른 파일들과 마찬가지로 `git clone`을 통해 내려받게 되므로, 차단 장치가 없다면 디렉터리에 들어가 `xec`를 실행하는 것만으로 작성자의 명령이 실행될 수 있습니다.

따라서 Xec은 사용자가 승인하기 전까지 `${cmd:...}`가 포함된 구성 로드를 거부하며, 실행될 내용을 먼저 표시합니다:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

승인은 파일의 **콘텐츠**를 기준으로 기록되므로, 파일을 수정하면 다시 승인을 요청합니다 — 승인된 구성을 몰래 다른 내용으로 바꿀 수 없습니다. `xec config trust --revoke`는 승인을 철회하며, `--list`는 승인된 모든 항목을 표시합니다.

직접 소유한 구성을 실행하는 파이프라인에서는 `XEC_TRUST_CONFIG=1`을 설정하면 아무것도 기록하지 않고 해당 실행에 한해 승인할 수 있습니다. 본인이 소유한 구성인 경우에만 설정하세요.

명령 치환을 사용하지 않는 구성은 차단되거나 확인 프롬프트를 표시하지 않습니다.
:::

## 변수 범위 {#variable-scope}

### 전역 범위 {#global-scope}

어디서나 사용할 수 있습니다:

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### 프로필 범위 {#profile-scope}

전역 변수를 재정의합니다:

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### 태스크 범위 {#task-scope}

태스크에는 자체 `vars:` 섹션이 없습니다 — 태스크 로컬 값을 사용하려면 기본값이 있는 태스크 매개변수를 사용하세요:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### 스텝 범위 {#step-scope}

스텝의 출력을 이후 스텝에서 사용할 변수로 등록할 수 있습니다. 등록되는 값은 앞뒤 공백을 제거한 스텝의 **문자열 출력**입니다:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## 기본값 {#default-values}

기본값에는 일반 콜론을 사용하며, 첫 번째 `:` 뒤의 모든 내용이 기본값이 됩니다. Bash 스타일의 `:-`는 지원되지 **않습니다**(`${env.PORT:-8080}`의 경우 기본값이 문자 그대로 `-8080`이 됩니다):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

기본값이 없는 참조는 값을 해석할 수 없을 때 구성 로드를 실패시킵니다:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## 보간에서 가능한 것과 불가능한 것 {#what-interpolation-can-and-cannot-do}

보간은 표현식 언어가 아니라 **경로 조회(path lookup)**입니다. `${...}` 내부에서는 메서드 호출, 산술 연산 또는 삼항 연산자를 사용할 수 없습니다:

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

계산된 값이 필요하다면 로드 시점에 `${cmd:...}`로 셸 명령을 실행하세요:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

조건부 로직은 태스크의 `when:` 절(`==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` 및 괄호 지원)이나 스크립트 스텝에 작성해야 합니다.

## 변수 해석 순서 {#variable-resolution-order}

구성 소스는 다음 순서로 병합되며, 나중 소스가 이전 소스를 덮어씁니다:

1. **내장 기본값** - 가장 낮은 우선순위
2. **전역 구성** - `~/.xec/config.yaml`
3. **프로젝트 구성** - `.xec/config.yaml` (또는 `xec.yaml`)
4. **`XEC_CONFIG` 파일** - 환경 변수가 참조하는 추가 파일
5. **`XEC_*` 환경 변수** - 예: `XEC_VARS_PORT=9000`은 `vars.port`를 설정
6. **활성 프로필** - `XEC_PROFILE`로 선택; 가장 높은 우선순위

태스크 매개변수(`${params.name}`)는 호출마다 전달되며 이 병합 과정 밖의 자체 네임스페이스에서 해석됩니다.

## 변수 이스케이프 {#escaping-variables}

`${...}` 시퀀스만 보간됩니다. 리터럴 `${...}`를 출력하려면 백슬래시로 이스케이프하세요:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## 모범 사례 {#best-practices}

### 1. 설명적인 이름 사용 {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. 관련 변수 그룹화 {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. 기본값 제공 {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. 변수 문서화 {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. 조기 검증 {#5-validate-early}

기본값이 없는 참조는 해석할 수 없을 때 구성 로드를 실패시키므로 필수 값이 누락되면 즉시 드러납니다:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## 일반적인 문제 {#common-issues}

### 순환 참조 {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### 정의되지 않은 변수 {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### 타입 불일치 {#type-mismatches}

값 전체를 차지하는 변수는 해당 YAML 타입(숫자, 불리언, 객체)을 유지하며, 더 긴 문자열 안에 포함된 변수는 문자열로 변환됩니다:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## 변수 디버깅 {#debugging-variables}

### 해석된 값 표시 {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## 다음 단계 {#next-steps}

- [환경 변수](./environment.md) - 환경 변수 사용하기

## 참고 항목 {#see-also}

- [구성 파일](../config-file.md) - 변수 정의
- [프로필](../profiles/overview.md) - 프로필별 변수
- [모범 사례](../advanced/best-practices.md) - 변수 패턴
