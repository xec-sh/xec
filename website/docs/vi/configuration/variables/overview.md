---
title: "Tổng quan về Biến"
description: "Tìm hiểu hệ thống biến trong cấu hình Xec"
slug: "/vi/docs/configuration/variables/overview"
locale: "vi"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Tổng quan về Biến {#variables-overview}

Biến cung cấp các giá trị cấu hình động có thể tái sử dụng xuyên suốt cấu hình Xec của bạn. Chúng cho phép xây dựng cấu hình linh hoạt, tuân theo nguyên tắc DRY (Don't Repeat Yourself - Không lặp lại chính mình) và thích ứng với nhiều môi trường cũng như ngữ cảnh khác nhau.

## Các loại Biến {#variable-types}

### Biến đơn giản {#simple-variables}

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

### Biến phức tạp {#complex-variables}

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

## Nội suy Biến {#variable-interpolation}

### Nội suy cơ bản {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Biến lồng nhau {#nested-variables}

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

### Truy cập mảng {#array-access}

Các phần tử mảng được truy cập bằng ký pháp dấu chấm kèm chỉ mục (cú pháp dấu ngoặc vuông như `${servers[0]}` không được hỗ trợ):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Nguồn Biến {#variable-sources}

### 1. Biến cấu hình {#1-configuration-variables}

Được định nghĩa trong phần `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Biến môi trường {#2-environment-variables}

Truy cập môi trường hệ thống:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Secrets {#3-secrets}

Truy cập các giá trị bảo mật:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Tham số tác vụ {#4-task-parameters}

Truy cập tham số của tác vụ:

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

### 5. Thay thế lệnh {#5-command-substitution}

`${cmd:command}` chạy một lệnh shell **tại thời điểm tải cấu hình** và thay thế bằng đầu ra chuẩn (stdout) đã được cắt bỏ khoảng trắng thừa:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Hãy giữ cho các lệnh này chạy nhanh — chúng được thực thi mỗi lần tải cấu hình. Nếu lệnh thất bại, quá trình tải sẽ thất bại kèm theo thông báo lỗi mô tả chi tiết. Kết quả đã phân giải không bao giờ được ghi ngược lại vào đĩa khi cấu hình được lưu.

:::danger Cấu hình sử dụng tính năng này là mã có thể thực thi

Lệnh sẽ chạy dưới danh nghĩa của bạn, với thông tin xác thực của bạn, bất cứ khi nào một lệnh xec
đọc tệp cấu hình. Tệp cấu hình có thể đến qua `git clone` giống như mọi tệp khác,
vì vậy nếu không có cơ chế kiểm soát, việc đi vào một thư mục và chạy `xec` sẽ tự động chạy các lệnh
của tác giả tệp đó.

Do đó, Xec từ chối tải cấu hình chứa `${cmd:...}` cho đến khi
bạn đã phê duyệt nó, và hiển thị cho bạn những gì nó sẽ chạy:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Sự phê duyệt được ghi nhận gắn với **nội dung** của tệp, vì vậy nếu chỉnh sửa tệp, hệ thống sẽ hỏi
lại — một cấu hình đã được phê duyệt không thể bị thay đổi âm thầm thành một cấu hình
khác. `xec config trust --revoke` thu hồi sự phê duyệt đó; `--list` hiển thị
tất cả những gì đã được phê duyệt.

Trong một pipeline chạy cấu hình do bạn sở hữu, `XEC_TRUST_CONFIG=1` sẽ phê duyệt
cho lần chạy đó mà không ghi nhận gì thêm. Chỉ thiết lập biến này ở nơi mà
cấu hình là của chính bạn.

Các cấu hình không sử dụng thay thế lệnh sẽ không bao giờ bị chặn bởi cơ chế này và không bao giờ
hiện lời nhắc xác nhận.
:::

## Phạm vi Biến {#variable-scope}

### Phạm vi toàn cục {#global-scope}

Có sẵn ở mọi nơi:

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

### Phạm vi hồ sơ {#profile-scope}

Ghi đè các biến toàn cục:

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

### Phạm vi tác vụ {#task-scope}

Tác vụ không có phần `vars:` riêng — hãy sử dụng tham số tác vụ kèm giá trị mặc định cho các giá trị cục bộ của tác vụ:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Phạm vi bước {#step-scope}

Đầu ra của một bước có thể được đăng ký làm biến cho các bước sau. Giá trị được đăng ký là **đầu ra đã cắt khoảng trắng thừa của bước dưới dạng chuỗi**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Giá trị mặc định {#default-values}

Giá trị mặc định sử dụng dấu hai chấm thông thường — mọi thứ sau dấu `:` đầu tiên là giá trị mặc định. Kiểu `:-` của Bash **không** được hỗ trợ (với `${env.PORT:-8080}`, giá trị mặc định theo nghĩa đen sẽ là `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Một tham chiếu không có giá trị mặc định sẽ làm quá trình tải cấu hình thất bại khi không thể phân giải:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Nội suy có thể và không thể làm gì {#what-interpolation-can-and-cannot-do}

Nội suy là một phép **tra cứu đường dẫn**, không phải ngôn ngữ biểu thức. Không có lời gọi phương thức, phép toán số học hay toán tử ba ngôi bên trong `${...}`:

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

Đối với các giá trị cần tính toán, hãy chạy một lệnh shell tại thời điểm tải bằng `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Logic điều kiện thuộc về mệnh đề `when:` của tác vụ (hỗ trợ `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` và dấu ngoặc đơn) hoặc trong các bước script.

## Thứ tự phân giải Biến {#variable-resolution-order}

Các nguồn cấu hình được hợp nhất theo thứ tự sau — các nguồn sau ghi đè các nguồn trước:

1. **Giá trị mặc định tích hợp** - Độ ưu tiên thấp nhất
2. **Cấu hình toàn cục** - `~/.xec/config.yaml`
3. **Cấu hình dự án** - `.xec/config.yaml` (hoặc `xec.yaml`)
4. **Tệp `XEC_CONFIG`** - Tệp bổ sung được tham chiếu bởi biến môi trường
5. **Biến môi trường `XEC_*`** - ví dụ `XEC_VARS_PORT=9000` thiết lập `vars.port`
6. **Hồ sơ đang hoạt động** - Được chọn qua `XEC_PROFILE`; độ ưu tiên cao nhất

Tham số tác vụ (`${params.name}`) được cung cấp theo từng lần gọi và được phân giải trong không gian tên riêng của chúng, nằm ngoài quá trình hợp nhất này.

## Thoát ký tự Biến {#escaping-variables}

Chỉ các chuỗi `${...}` mới được nội suy. Để xuất ra chuỗi `${...}` theo đúng nghĩa đen, hãy thoát ký tự bằng dấu gạch chéo ngược:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Thực hành tốt nhất {#best-practices}

### 1. Sử dụng tên mô tả rõ ràng {#1-use-descriptive-names}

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

### 2. Nhóm các biến liên quan {#2-group-related-variables}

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

### 3. Cung cấp giá trị mặc định {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Viết tài liệu cho biến {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Xác thực sớm {#5-validate-early}

Các tham chiếu không có giá trị mặc định sẽ làm quá trình tải cấu hình thất bại khi không phân giải được, nhờ đó các giá trị bắt buộc sẽ lộ diện ngay lập tức:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Các vấn đề thường gặp {#common-issues}

### Tham chiếu vòng {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Biến chưa được định nghĩa {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Không khớp kiểu dữ liệu {#type-mismatches}

Một biến nắm giữ toàn bộ giá trị sẽ giữ nguyên kiểu YAML của nó (số, boolean, đối tượng); một biến được nhúng trong một chuỗi dài hơn sẽ được chuyển thành chuỗi:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Gỡ lỗi Biến {#debugging-variables}

### Hiển thị giá trị đã phân giải {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Các bước tiếp theo {#next-steps}

- [Biến môi trường](./environment.md) - Sử dụng biến môi trường

## Xem thêm {#see-also}

- [Tệp cấu hình](../config-file.md) - Định nghĩa biến
- [Hồ sơ](../profiles/overview.md) - Biến theo từng hồ sơ
- [Thực hành tốt nhất](../advanced/best-practices.md) - Các mẫu sử dụng biến
