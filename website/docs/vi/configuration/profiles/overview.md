---
title: "Tổng quan về Profiles"
description: "Quản lý cấu hình theo từng môi trường bằng profiles"
slug: "/vi/docs/configuration/profiles/overview"
locale: "vi"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Tổng quan về Profiles {#profiles-overview}

Profiles giúp bạn quản lý các cấu hình khác nhau cho nhiều môi trường (development, staging, production) hoặc các kịch bản khác nhau. Chúng cung cấp một cách gọn gàng để ghi đè các giá trị cấu hình gốc mà không cần sao chép toàn bộ tệp cấu hình.

## Profiles là gì? {#what-are-profiles}

Profiles là các bộ cấu hình được đặt tên có thể:
- Ghi đè các biến toàn cục
- Điều chỉnh cấu hình của target
- Thiết lập các giá trị đặc thù theo môi trường
- Kế thừa từ các profile khác
- Được kích hoạt thông qua dòng lệnh hoặc biến môi trường

## Cấu trúc Profile cơ bản {#basic-profile-structure}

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

## Kích hoạt Profile {#profile-activation}

### Biến môi trường {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Cờ theo từng lệnh {#per-command-flag}

Một số lệnh (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) chấp nhận trực tiếp cờ profile:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Không có cờ `--profile` toàn cục và cũng không có khóa cấu hình `defaultProfile` — hãy dùng `XEC_PROFILE` để chọn một profile cho toàn bộ phiên làm việc.

## Ghi đè biến {#variable-overrides}

Profiles có thể ghi đè bất kỳ biến nào được định nghĩa trong cấu hình chính:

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

## Ghi đè Target {#target-overrides}

Điều chỉnh cấu hình target cho từng môi trường:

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

## Kế thừa Profile {#profile-inheritance}

Profiles có thể mở rộng (kế thừa) từ các profile khác:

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

## Chuỗi kế thừa {#inheritance-chains}

`extends` chỉ nhận một profile cha duy nhất (không hỗ trợ đa kế thừa). Thay vào đó, hãy xây dựng cấu hình phân tầng dưới dạng một chuỗi:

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

## Biến môi trường trong Profiles {#environment-variables-in-profiles}

Thiết lập biến môi trường cho việc thực thi lệnh:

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

## Cấu hình có điều kiện {#conditional-configuration}

### Task theo Profile {#profile-specific-tasks}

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

### Nhận biết Profile trong Script {#profile-detection-in-scripts}

Profile đang kích hoạt được truyền vào script thông qua biến môi trường:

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

## Tệp Profile {#profile-files}

Các profile không được định nghĩa trực tiếp trong `config.yaml` sẽ tự động được tìm kiếm trong `.xec/profiles/<name>.yaml`:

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

## Chọn Profile động {#dynamic-profile-selection}

Chọn profile trong shell trước khi gọi Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Kiểm chứng Profile {#profile-validation}

Đảm bảo các cấu hình profile đều hợp lệ:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Các mẫu phổ biến {#common-patterns}

### Profile Development {#development-profile}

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

### Profile Staging {#staging-profile}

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

### Profile Production {#production-profile}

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

## Profiles theo vùng địa lý {#region-specific-profiles}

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

## Cờ tính năng {#feature-flags}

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

## Kết hợp Profile {#profile-composition}

Vì `extends` chỉ nhận một profile cha, hãy kết hợp các cấu hình nền theo dạng chuỗi — mỗi lớp kế thừa từ lớp ngay trước nó:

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

## Độ ưu tiên của Profile {#profile-priority}

Các nguồn cấu hình được hợp nhất theo thứ tự sau (nguồn sau ghi đè nguồn trước):

1. Giá trị mặc định tích hợp sẵn
2. Cấu hình toàn cục (`~/.xec/config.yaml`)
3. Cấu hình dự án (`.xec/config.yaml`)
4. Tệp `XEC_CONFIG` và các biến môi trường `XEC_*`
5. Profile đang kích hoạt (chuỗi kế thừa được phân giải từ cha trước)

Profile đang kích hoạt là nguồn có độ ưu tiên cao nhất — giá trị của nó thắng mọi nguồn khác.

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

## Kiểm thử với Profiles {#testing-with-profiles}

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

## Profiles cho CI/CD {#cicd-profiles}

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

## Các phương pháp hay nhất {#best-practices}

### 1. Dùng tên mang tính mô tả {#1-use-descriptive-names}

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

### 2. Kế thừa các thiết lập chung {#2-inherit-common-settings}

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

### 3. Giữ tách biệt các Secret {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Ghi tài liệu cho Profiles {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Kiểm chứng các thay đổi trên Profile {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Khắc phục sự cố {#troubleshooting}

### Không tìm thấy Profile {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Biến không được ghi đè {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Kế thừa vòng tròn {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Xem thêm {#see-also}

- [Lệnh Configuration](../../commands/built-in/config.md) - Quản lý profile
- [Biến](../variables/overview.md) - Hệ thống biến
- [Biến môi trường](../variables/environment.md) - Cấu hình môi trường
