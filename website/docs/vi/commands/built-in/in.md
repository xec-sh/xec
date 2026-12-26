---
title: "Lệnh in"
description: "Thực thi lệnh bên trong container Docker hoặc pod Kubernetes"
slug: "/vi/docs/commands/built-in/in"
locale: "vi"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# Lệnh in {#in}

Thực thi lệnh bên trong các container Docker hoặc pod Kubernetes.

## Cú pháp {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Mô tả {#description}

Lệnh `in` thực thi các lệnh, script hoặc tác vụ bên trong container Docker và pod Kubernetes. Lệnh này cung cấp một giao diện thống nhất cho việc thực thi bên trong container trên các container runtime khác nhau.

## Tham số {#arguments}

- `<target>` - Container hoặc pod đích (hỗ trợ mẫu khớp)
- `[command...]` - Lệnh cần thực thi (tùy chọn, mặc định mở shell tương tác)

### Mẫu đích {#target-patterns}

- `containers.name` - Container Docker cụ thể
- `pods.name` - Pod Kubernetes cụ thể
- `containers.*` - Tất cả container Docker
- `pods.*` - Tất cả pod Kubernetes
- `{containers.web,containers.api}` - Nhiều đích cụ thể

## Tùy chọn {#options}

### Tùy chọn chung {#common-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn đến tệp cấu hình

### Tùy chọn tổng quát {#general-options}

- `-p, --profile <profile>` - Hồ sơ cấu hình cần sử dụng
- `-i, --interactive` - Chế độ tương tác (gắn kết vào container)
- `--task <task>` - Thực thi một tác vụ đã cấu hình trên đích
- `--repl` - Bắt đầu phiên REPL với `$target` khả dụng
- `-t, --timeout <duration>` - Thời gian chờ tối đa của lệnh (ví dụ: `30s`, `5m`)
- `-e, --env <key=value>` - Biến môi trường (có thể dùng nhiều lần)
- `-d, --cwd <path>` - Thư mục làm việc trong container
- `-u, --user <user>` - Người dùng dùng để chạy lệnh
- `--parallel` - Thực thi song song trên nhiều đích
- `--max-concurrent <n>` - Số lần thực thi đồng thời tối đa (mặc định: 10)
- `--fail-fast` - Dừng ngay khi gặp lỗi đầu tiên trong chế độ song song
- `--max-failures <n>` - Dừng sau `n` lần thất bại, hoặc một tỷ lệ của cụm đích (`20%`)
- `-v, --verbose` - Bật đầu ra chi tiết
- `-q, --quiet` - Ẩn đầu ra
- `--dry-run` - Xem trước quá trình thực thi mà không chạy thật

## Ví dụ {#examples}

### Thực thi lệnh cơ bản {#basic-command-execution}

Thực thi các lệnh đơn giản trong container:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Shell tương tác {#interactive-shell}

Mở các phiên shell tương tác:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Thực thi script {#script-execution}

Chạy script với ngữ cảnh container:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Thực thi tác vụ {#task-execution}

Chạy các tác vụ đã cấu hình trong container:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Chế độ REPL {#repl-mode}

Khởi động REPL với ngữ cảnh container:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Thực thi trên nhiều đích {#multiple-target-execution}

Thực thi trên nhiều đích cùng lúc:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Biến môi trường {#environment-variables}

Thiết lập biến môi trường cho quá trình thực thi:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Giá trị từ kho lưu trữ bí mật {#values-from-the-secret-store}

`secret://name` đọc giá trị từ kho lưu trữ bí mật của máy hiện tại và truyền nó qua môi trường của tiến trình từ xa:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Giá trị này không bao giờ trở thành một phần của dòng lệnh — không nằm trong lịch sử shell, không xuất hiện trong log ghi lại lời gọi lệnh, không hiện trong `ps` trên cả hai máy — và nó được đăng ký với bộ che dấu (masker) trước khi truyền đi, nên sẽ được ẩn trong đầu ra, sự kiện và thông báo lỗi ngay cả khi lệnh tự in nó ra.

Một tham chiếu đến khóa không có giá trị sẽ thất bại trước khi bất kỳ thứ gì được chạy ở bất kỳ đâu, đồng thời nêu rõ tên khóa, thay vì thất bại ở giữa chừng quá trình triển khai.

### Thư mục làm việc {#working-directory}

Thiết lập thư mục làm việc cho lệnh:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Kiểm soát thời gian chờ {#timeout-control}

Thiết lập thời gian chờ cho quá trình thực thi:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Ngữ cảnh người dùng {#user-context}

Chạy lệnh dưới danh nghĩa một người dùng cụ thể:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Các loại đích {#target-types}

### Container Docker {#docker-containers}

Thực thi trong container Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pod Kubernetes {#kubernetes-pods}

Thực thi trong pod Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Sử dụng nâng cao {#advanced-usage}

### Thực thi song song {#parallel-execution}

Chạy lệnh trên nhiều đích đồng thời:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Nối chuỗi lệnh {#command-chaining}

Nối nhiều lệnh liên tiếp:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Ngữ cảnh script {#script-context}

Script có quyền truy cập vào ngữ cảnh của container:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Kiểm thử tương tác {#interactive-testing}

Sử dụng chế độ tương tác để gỡ lỗi:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Cấu hình {#configuration}

Cấu hình các giá trị mặc định trong `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Tính năng dành riêng cho Docker {#docker-specific-features}

### Tùy chọn Docker Exec {#docker-exec-options}

Lệnh này ánh xạ sang `docker exec` cùng các tùy chọn:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Trạng thái container {#container-states}

- Container phải đang ở trạng thái chạy
- Sử dụng tên hoặc ID của container
- Hỗ trợ khớp mẫu (pattern matching) trên tên

## Tính năng dành riêng cho Kubernetes {#kubernetes-specific-features}

### Tùy chọn Kubectl Exec {#kubectl-exec-options}

Lệnh này ánh xạ sang `kubectl exec` cùng các tùy chọn:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Chọn pod {#pod-selection}

- Pod phải đang ở trạng thái `Running`
- Namespace lấy từ cấu hình
- Hỗ trợ chọn container đối với các pod có nhiều container

## Xử lý lỗi {#error-handling}

Lệnh xử lý các lỗi phổ biến sau:

- Không tìm thấy container/pod
- Container chưa chạy
- Không tìm thấy lệnh bên trong container
- Bị từ chối quyền truy cập
- Vượt quá thời gian chờ

Sử dụng `-v, --verbose` để xem thông tin lỗi chi tiết.

## Lưu ý về hiệu năng {#performance-considerations}

- Lệnh thực thi trực tiếp trong container (không tốn chi phí SSH)
- Thực thi song song cho nhiều đích
- Xử lý theo luồng (stream) cho đầu ra kích thước lớn
- Hiệu quả cao cho các thao tác hàng loạt

## Lưu ý bảo mật {#security-notes}

- Tuân thủ quyền người dùng bên trong container
- Biến môi trường không bị ghi vào log
- Các lệnh nhạy cảm nên sử dụng `--quiet`
- Dùng chế độ tương tác khi cần nhập liệu bảo mật

## Khắc phục sự cố {#troubleshooting}

### Không tìm thấy container {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod chưa sẵn sàng {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Bị từ chối quyền truy cập {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Các lệnh liên quan {#related-commands}

- [on](on.md) - Thực thi lệnh trên máy chủ SSH
- [run](run.md) - Chạy script và tác vụ
- [logs](logs.md) - Xem log của container/pod

## Kết quả đầu ra {#output}

`stdout` mang câu trả lời; `stderr` mang mọi thông tin mô tả về quá trình tạo ra kết quả đó. Với một đích duy nhất, `stdout` của nó được truyền qua nguyên vẹn từng byte, vì vậy `xec in app "cat /etc/hosts" > hosts` sẽ chỉ ghi đúng nội dung tệp đó và không kèm gì thêm. Với nhiều đích, các đầu ra giống hệt nhau được gộp nhóm để làm nổi bật đích có kết quả khác biệt. `stderr` của bản thân lệnh luôn đi ra `stderr` mà không cần thêm `--verbose`.

`-o json` thay thế toàn bộ đầu ra trên bằng một tài liệu duy nhất — có cùng cấu trúc với đầu ra của lệnh [on](on.md), nên một script đọc được lệnh này cũng sẽ đọc được lệnh kia.

## Mã thoát {#exit-codes}

- `0` - Mọi đích đều thành công
- Mã thoát riêng của lệnh, khi chỉ có đúng một đích được chạy và thoát với mã khác 0 — nhờ đó `xec in app "test -f /etc/passwd"` có thể dùng trực tiếp trong câu lệnh `if`
- `1` - Các trường hợp còn lại: một đích không thể kết nối, một mẫu không khớp với đích nào, hoặc nhiều đích thất bại nên không có một mã thoát đơn lẻ nào để báo cáo
