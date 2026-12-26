---
title: "프로필 개요"
description: "프로필을 사용하여 환경별 구성을 관리합니다"
slug: "/ko/docs/configuration/profiles/overview"
locale: "ko"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# 프로필 개요 {#profiles-overview}

프로필을 사용하면 다양한 환경(개발, 스테이징, 프로덕션)이나 시나리오에 맞는 구성을 관리할 수 있습니다. 전체 구성 파일을 복제하지 않고도 기본 구성 값을 깔끔하게 재정의할 수 있는 방법을 제공합니다.

## 프로필이란? {#what-are-profiles}

프로필은 다음 작업을 수행할 수 있는 명명된 구성 세트입니다:
- 전역 변수 재정의
- 대상(target) 구성 수정
- 환경별 값 설정
- 다른 프로필에서 상속
- 명령줄 또는 환경 변수를 통해 활성화

## 기본 프로필 구조 {#basic-profile-structure}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
    
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
```

## 프로필 활성화 {#profile-activation}

### 환경 변수 {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### 명령별 플래그 {#per-command-flag}

일부 명령(`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`)은 프로필 플래그를 직접 받습니다:

```bash
xec on -p production hosts.web "systemctl restart app"
```

전역 `--profile` 플래그나 `defaultProfile` 구성 키는 없습니다. 전체 세션에 대해 프로필을 선택하려면 `XEC_PROFILE`을 사용하세요.

## 변수 재정의 {#variable-overrides}

프로필은 기본 구성에 정의된 모든 변수를 재정의할 수 있습니다:

```yaml
# Base configuration
vars:
  appName: myapp
  version: "1.0.0"
  replicas: 1

profiles:
  production:
    vars:
      replicas: 3      # Override replicas
      version: stable  # Override version
      # appName inherited as "myapp"
```

## 대상 재정의 {#target-overrides}

환경별로 대상 구성을 수정합니다:

```yaml
# Base targets
targets:
  hosts:
    app-server:
      host: localhost
      port: 2222

profiles:
  production:
    targets:
      hosts:
        app-server:
          host: prod.example.com
          port: 22
          username: deploy
```

## 프로필 상속 {#profile-inheritance}

프로필은 다른 프로필을 확장(extend)할 수 있습니다:

```yaml
profiles:
  base:
    vars:
      region: us-east-1
      monitoring: enabled
  
  staging:
    extends: base
    vars:
      environment: staging
      replicas: 2
  
  production:
    extends: base
    vars:
      environment: production
      replicas: 5
      highAvailability: true
```

## 상속 체인 {#inheritance-chains}

`extends`는 단일 부모 프로필만 허용합니다(다중 부모 상속은 지원되지 않습니다). 대신 체인 형태로 계층화된 구성을 만드세요:

```yaml
profiles:
  base:
    vars:
      encryption: true
      auditLog: enabled
  
  hardened:
    extends: base
    vars:
      caching: true
      compression: true
  
  production:
    extends: hardened
    vars:
      environment: production
```

## 프로필의 환경 변수 {#environment-variables-in-profiles}

명령 실행을 위한 환경 변수를 설정합니다:

```yaml
profiles:
  development:
    env:
      NODE_ENV: development
      DEBUG: "*"
      API_URL: http://localhost:3000
  
  production:
    env:
      NODE_ENV: production
      DEBUG: ""
      API_URL: https://api.example.com
```

## 조건부 구성 {#conditional-configuration}

### 프로필별 작업 {#profile-specific-tasks}

```yaml
tasks:
  deploy:
    command: |
      if [ "${profile}" = "production" ]; then
        ./deploy-prod.sh
      else
        ./deploy-dev.sh
      fi
```

### 스크립트에서 프로필 감지 {#profile-detection-in-scripts}

활성화된 프로필은 환경을 통해 스크립트에서 참조할 수 있습니다:

```yaml
tasks:
  smart-deploy:
    script: |
      const profile = process.env.XEC_PROFILE;
      if (profile === 'production') {
        await $`./production-checks.sh`;
      }
      await $`./deploy.sh`;
```

## 프로필 파일 {#profile-files}

`config.yaml`에 인라인으로 정의되지 않은 프로필은 `.xec/profiles/<name>.yaml`에서 자동으로 조회됩니다:

```yaml
# .xec/profiles/prod.yaml
extends: base
vars:
  environment: production
  replicas: 5
targets:
  hosts:
    web:
      host: prod-web.example.com
```

```bash
# Activates .xec/profiles/prod.yaml
XEC_PROFILE=prod xec run deploy
```

## 동적 프로필 선택 {#dynamic-profile-selection}

Xec를 호출하기 전에 셸에서 프로필을 선택합니다:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## 프로필 유효성 검사 {#profile-validation}

프로필 구성이 유효한지 확인합니다:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## 일반 패턴 {#common-patterns}

### 개발 프로필 {#development-profile}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
      replicas: 1
      cache: false
    
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
    
    env:
      NODE_ENV: development
      DEBUG: "*"
```

### 스테이징 프로필 {#staging-profile}

```yaml
profiles:
  staging:
    extends: development
    vars:
      environment: staging
      debug: false
      logLevel: info
      replicas: 2
      cache: true
    
    targets:
      hosts:
        app:
          host: staging.example.com
          port: 22
```

### 프로덕션 프로필 {#production-profile}

```yaml
profiles:
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
      replicas: 5
      cache: true
      monitoring: enabled
      alerting: enabled
    
    targets:
      hosts:
        app:
          host: prod.example.com
          username: deploy
          privateKey: ~/.ssh/prod_key
      
      kubernetes:
        context: production-cluster
        namespace: production
    
    env:
      NODE_ENV: production
      LOG_LEVEL: error
```

## 리전별 프로필 {#region-specific-profiles}

```yaml
profiles:
  us-east:
    vars:
      region: us-east-1
      availability_zones:
        - us-east-1a
        - us-east-1b
    targets:
      hosts:
        api:
          host: api-us-east.example.com
  
  eu-west:
    vars:
      region: eu-west-1
      availability_zones:
        - eu-west-1a
        - eu-west-1b
    targets:
      hosts:
        api:
          host: api-eu-west.example.com
```

## 기능 플래그 {#feature-flags}

```yaml
profiles:
  feature-x-enabled:
    vars:
      features:
        x: true
        y: false
    
  feature-y-enabled:
    vars:
      features:
        x: false
        y: true
  
  all-features:
    vars:
      features:
        x: true
        y: true
```

## 프로필 조합 {#profile-composition}

`extends`는 단일 부모만 받으므로 각 계층이 이전 계층을 확장하는 체인 방식으로 기준선(baseline)을 조합하세요:

```yaml
profiles:
  # Security baseline
  secure:
    vars:
      tls: true
      authentication: required
      encryption: aes256
  
  # Performance layer on top of the security baseline
  secure-fast:
    extends: secure
    vars:
      caching: true
      compression: gzip
      connectionPool: 10
  
  # Final profile
  production:
    extends: secure-fast
    vars:
      environment: production
```

## 프로필 우선순위 {#profile-priority}

구성 소스는 다음 순서로 병합됩니다(나중에 나온 항목이 이전 항목을 재정의함):

1. 기본 내장 값
2. 전역 구성 (`~/.xec/config.yaml`)
3. 프로젝트 구성 (`.xec/config.yaml`)
4. `XEC_CONFIG` 파일 및 `XEC_*` 환경 변수
5. 활성 프로필 (상속 체인은 부모부터 먼저 해석됨)

활성 프로필은 가장 높은 우선순위를 가지며, 그 값이 다른 모든 설정보다 우선 적용됩니다.

```yaml
# Base
vars:
  value: "base"

profiles:
  parent:
    vars:
      value: "parent"
  
  child:
    extends: parent
    vars:
      value: "child"  # This wins when child profile is active
```

## 프로필로 테스트하기 {#testing-with-profiles}

```yaml
profiles:
  test:
    vars:
      environment: test
      database: test_db
      mockServices: true
    
    targets:
      containers:
        test-db:
          image: postgres:15
          env:
            POSTGRES_DB: test_db
    
    env:
      NODE_ENV: test
      MOCK_EXTERNAL_APIS: true
```

## CI/CD 프로필 {#cicd-profiles}

```yaml
profiles:
  ci:
    vars:
      environment: ci
      parallel: true
      failFast: true
    
    env:
      CI: true
      TERM: dumb
      NO_COLOR: true
```

## 모범 사례 {#best-practices}

### 1. 설명적인 이름 사용 {#1-use-descriptive-names}

```yaml
# Good
profiles:
  production-us-east:
  staging-eu-west:
  development-local:

# Bad
profiles:
  p1:
  s2:
  d3:
```

### 2. 공통 설정 상속 {#2-inherit-common-settings}

```yaml
profiles:
  base:
    vars:
      company: acme
      team: platform
  
  production:
    extends: base
    vars:
      environment: production
```

### 3. 시크릿 분리 유지 {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. 프로필 문서화 {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. 프로필 변경 사항 검증 {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## 문제 해결 {#troubleshooting}

### 프로필을 찾을 수 없음 {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### 변수가 재정의되지 않음 {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### 순환 상속 {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## 참고 항목 {#see-also}

- [구성 명령](../../commands/built-in/config.md) - 프로필 관리
- [변수](../variables/overview.md) - 변수 시스템
- [환경 변수](../variables/environment.md) - 환경 구성
