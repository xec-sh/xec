---
title: "logs"
description: "Xem và truyền luồng nhật ký từ bất kỳ target nào"
slug: "/vi/docs/commands/built-in/logs"
locale: "vi"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Xem và truyền luồng nhật ký từ các target trên hệ thống cục bộ, máy chủ SSH, container Docker và pod Kubernetes với khả năng lọc và phân tích nâng cao.

## Tóm tắt cú pháp {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Mô tả {#description}

Lệnh `logs` cung cấp cách thức thống nhất để xem và truyền luồng nhật ký trên mọi loại target trong môi trường Xec của bạn. Lệnh hỗ trợ truyền luồng theo thời gian thực, lọc theo mẫu, truy vấn theo khoảng thời gian và các tác vụ phân tích nhật ký. Khi không chỉ định target, lệnh sẽ khởi chạy chế độ tương tác giúp bạn chọn target và cấu hình tùy chọn xem.

## Tham số {#arguments}

- `[target]` - Đặc tả target (tùy chọn khi dùng chế độ tương tác)
- `[path]` - Đường dẫn tệp nhật ký (bắt buộc với target SSH/cục bộ, tùy chọn với container/pod)

### Định dạng Target {#target-format}

- `local` - Hệ thống tệp cục bộ
- `hosts.name` - Máy chủ SSH
- `containers.name` - Container Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Tất cả container (hỗ trợ ký tự đại diện)
- `hosts.web-*` - Khớp theo mẫu

## Tùy chọn {#options}

### Tùy chọn chung {#common-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn đến tệp cấu hình

### Tùy chọn tổng quát {#general-options}

- `-p, --profile <profile>` - Hồ sơ cấu hình cần sử dụng
- `-v, --verbose` - Bật đầu ra chi tiết kèm thông tin gỡ lỗi
- `-q, --quiet` - Ẩn đầu ra tiến trình và siêu dữ liệu
- `--dry-run` - Xem trước thao tác nhật ký mà không thực thi

### Tùy chọn xem nhật ký {#log-viewing-options}

- `-f, --follow` - Theo dõi đầu ra nhật ký (truyền luồng nhật ký mới theo thời gian thực)
- `-n, --tail <lines>` - Số dòng hiển thị từ cuối tệp (mặc định: 50)
- `--since <time>` - Hiển thị nhật ký từ mốc thời gian (ví dụ: 10m, 1h, 2d)
- `--until <time>` - Hiển thị nhật ký đến mốc thời gian
- `-t, --timestamps` - Hiển thị dấu thời gian cùng các dòng nhật ký
- `--previous` - Hiển thị nhật ký của container trước đó (chỉ dành cho Kubernetes)

### Tùy chọn riêng cho Container/Pod {#containerpod-specific-options}

- `--container <name>` - Tên container (dành cho pod có nhiều container)

### Tùy chọn lọc {#filtering-options}

- `-g, --grep <pattern>` - Lọc nhật ký theo mẫu biểu thức chính quy
- `-v, --invert` - Đảo ngược kết quả khớp grep (loại bỏ các dòng khớp)
- `-A, --after <lines>` - Hiển thị N dòng sau kết quả khớp grep
- `-B, --before <lines>` - Hiển thị N dòng trước kết quả khớp grep
- `-C, --context <lines>` - Hiển thị N dòng trước và sau kết quả khớp grep

### Tùy chọn định dạng đầu ra {#output-format-options}

- `--no-color` - Tắt tô màu theo cấp độ nhật ký
- `--json` - Xuất nhật ký dưới dạng JSON kèm siêu dữ liệu
- `--prefix` - Thêm tiền tố tên target vào mỗi dòng
- `--timestamps` - Thêm dấu thời gian vào các dòng nhật ký

### Tùy chọn đa Target {#multi-target-options}

- `--parallel` - Xem nhật ký từ nhiều target song song
- `--aggregate` - Tổng hợp nhật ký từ nhiều nguồn (sắp xếp theo thời gian)

### Tích hợp tác vụ {#task-integration}

- `--task <task>` - Chạy một tác vụ phân tích nhật ký trên dữ liệu nhật ký

## Ví dụ {#examples}

### Xem nhật ký cơ bản {#basic-log-viewing}

Xem nhật ký gần đây từ các loại target khác nhau:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Truyền luồng nhật ký theo thời gian thực {#real-time-log-streaming}

Truyền luồng nhật ký trực tiếp với cờ `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Lọc theo thời gian {#time-based-filtering}

Lọc nhật ký theo khoảng thời gian:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Lọc theo mẫu và tìm kiếm {#pattern-filtering-and-search}

Sử dụng bộ lọc kiểu grep để phân tích nhật ký:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Xem nhật ký từ nhiều Target {#multi-target-log-viewing}

Xem nhật ký từ nhiều target cùng lúc:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Các lần đọc song song và tổng hợp hữu hạn sẽ chờ mọi nguồn đã tiếp nhận hoàn tất. Một nguồn thất bại sẽ khiến lệnh thất bại nhưng vẫn giữ nguyên đầu ra từ các nguồn thành công. Khi theo dõi nhiều nguồn bằng `--parallel --follow`, nếu một nguồn thất bại thì các luồng khác sẽ bị hủy và chờ đóng hoàn toàn.

`--aggregate` sắp xếp một kết quả hữu hạn. Việc kết hợp nó với `--follow` sẽ bị từ chối trước khi kết nối. Hãy dùng `--parallel --follow --prefix` để xem đầu ra trực tiếp từ nhiều nguồn. `--dry-run` hiển thị các thao tác được chọn mà không mở luồng nhật ký.

### Tính năng riêng cho Container và Pod {#container-and-pod-specific-features}

Tận dụng các khả năng riêng của container/pod:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Định dạng đầu ra {#output-formatting}

Kiểm soát định dạng và cách hiển thị đầu ra:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Tác vụ phân tích nhật ký {#log-analysis-tasks}

Chạy các tác vụ phân tích trên dữ liệu nhật ký:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Chế độ tương tác {#interactive-mode}

Sử dụng chế độ tương tác để được hướng dẫn xem nhật ký:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Các tình huống sử dụng nâng cao {#advanced-use-cases}

Các thao tác và quy trình xử lý nhật ký phức tạp:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Cấu hình Target {#target-configuration}

Các target được phân giải từ tệp `.xec/config.yaml` của bạn:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Đặc tả thời gian {#time-specifications}

Giá trị thời gian hỗ trợ nhiều định dạng:

### Thời gian tương đối {#relative-time}
- `5s`, `30s` - Giây
- `10m`, `45m` - Phút
- `2h`, `12h` - Giờ
- `1d`, `7d` - Ngày

### Thời gian tuyệt đối {#absolute-time}
- `2024-01-01T10:00:00Z` - Định dạng ISO 8601
- `2024-01-01 10:00:00` - Định dạng chuẩn
- `Jan 1 10:00` - Định dạng Syslog

### Thân thiện với người dùng {#human-friendly}
- `1h ago`, `30m ago` - Mô tả tương đối
- `yesterday`, `today` - Tham chiếu theo ngày

## Lọc mẫu nhật ký {#log-pattern-filtering}

Tùy chọn `--grep` hỗ trợ đầy đủ biểu thức chính quy:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Định dạng đầu ra {#output-formats}

Khi stdout không phải là terminal (pipe, CI, `NO_COLOR`), đầu ra chỉ gồm các
dòng nhật ký thuần: không màu sắc, không spinner, không banner, và các đoạn
khớp grep không bị bọc trong mã ANSI. `--no-color` cũng áp dụng hành vi tương tự
trên terminal. Chế độ theo dõi sẽ truyền từng dòng vào pipe ngay khi chúng đến.

### Đầu ra chuẩn {#standard-output}
Định dạng mặc định dễ đọc cho người dùng với tùy chọn tô màu:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Đầu ra JSON {#json-output}
Đầu ra có cấu trúc phục vụ xử lý theo chương trình:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Đầu ra có tiền tố {#prefixed-output}
Đầu ra đa target kèm thông tin nhận diện target:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Tác vụ phân tích nhật ký {#log-analysis-tasks-1}

Tạo các tác vụ phân tích tùy chỉnh trong cấu hình của bạn:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Lưu ý về hiệu năng {#performance-considerations}

### Hiệu năng truyền luồng {#streaming-performance}
- Dùng `--tail` để giới hạn lượng nhật ký ban đầu
- Áp dụng bộ lọc `--grep` để giảm lượng đầu ra
- Cân nhắc dùng `--since` cho các truy vấn giới hạn thời gian

### Thao tác đa Target {#multi-target-operations}
- `--parallel` cải thiện hiệu năng khi đọc nhiều target
- Độ trễ mạng ảnh hưởng đến hiệu năng target SSH

### Tệp nhật ký dung lượng lớn {#large-log-files}
- Truyền luồng (`-f`) hiệu quả hơn so với đọc hàng loạt dung lượng lớn
- Lọc theo thời gian (`--since`, `--until`) giúp giảm khối lượng xử lý
- Việc lọc grep diễn ra ngay tại nguồn khi có thể

## Xử lý lỗi {#error-handling}

Các tình huống lỗi phổ biến và cách khắc phục:

### Không tìm thấy Target {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Không tìm thấy tệp nhật ký {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Từ chối quyền truy cập {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Container không chạy {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Lưu ý về bảo mật {#security-considerations}

### Xác thực SSH {#ssh-authentication}
- Sử dụng xác thực bằng khóa SSH khi có thể
- Tránh xác thực bằng mật khẩu trong tự động hóa
- Cấu hình xác minh khóa máy chủ SSH đúng cách

### Nội dung nhật ký {#log-content}
- Dữ liệu nhạy cảm trong nhật ký được hiển thị nguyên trạng
- Dùng `--grep` để lọc bỏ thông tin nhạy cảm nếu cần
- Cân nhắc chính sách xoay vòng và lưu trữ nhật ký

### Quyền truy cập tệp {#file-access}
- Người dùng SSH cần có quyền đọc các tệp nhật ký
- Nhật ký container được truy cập thông qua Docker daemon
- Nhật ký Kubernetes yêu cầu quyền RBAC phù hợp

## Lệnh liên quan {#related-commands}

- [on](on.md) - Thực thi lệnh trên máy chủ SSH
- [in](in.md) - Thực thi lệnh trong container/pod
- [copy](copy.md) - Sao chép tệp giữa các target
- [forward](forward.md) - Chuyển tiếp cổng

## Cấu hình {#configuration}

Thiết lập giá trị mặc định cho lệnh trong `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Mã thoát {#exit-codes}

- `0` - Thành công
- `1` - Lỗi chung (không tìm thấy target, không thể truy cập tệp)
- `2` - Tham số hoặc tùy chọn không hợp lệ
- `3` - Lỗi cấu hình
- `4` - Lỗi mạng/kết nối
- `5` - Lỗi xử lý nhật ký

## Mẹo và thực hành tốt nhất {#tips-and-best-practices}

### Giám sát nhật ký hiệu quả {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Quy trình phân tích nhật ký {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Tích hợp tự động hóa {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
