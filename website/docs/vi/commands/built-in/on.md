---
title: "Lệnh on"
description: "Thực thi lệnh trên các host SSH"
slug: "/vi/docs/commands/built-in/on"
locale: "vi"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# Lệnh on {#on}

Thực thi lệnh trên các host SSH.

## Cú pháp {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Mô tả {#description}

Lệnh `on` thực thi các lệnh, script hoặc task trên các host SSH từ xa. Lệnh này cung cấp khả năng thực thi SSH thống nhất với hỗ trợ thao tác song song, khớp mẫu (pattern matching) và kết nối SSH trực tiếp.

## Tham số {#arguments}

- `<hosts>` - Đặc tả host SSH (hỗ trợ pattern)
- `[command...]` - Lệnh cần thực thi (tùy chọn cho chế độ REPL/tương tác)

### Đặc tả host {#host-specification}

Có thể chỉ định host theo các dạng sau:
- `hosts.name` - Host SSH đã cấu hình
- `hosts.*` - Tất cả host SSH đã cấu hình
- `hosts.web-*` - Khớp theo mẫu (pattern matching)
- `{hosts.web1,hosts.web2}` - Nhiều host cụ thể
- `user@hostname` - Kết nối SSH trực tiếp
- `hostname` - Kết nối trực tiếp (dùng người dùng hiện tại)

## Tùy chọn {#options}

### Tùy chọn chung {#common-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn tới tệp cấu hình

### Tùy chọn tổng quát {#general-options}

- `-p, --profile <profile>` - Hồ sơ cấu hình (profile) cần sử dụng
- `-i, --interactive` - Chế độ tương tác để chọn host và tùy chọn
- `--task <task>` - Thực thi một task đã cấu hình trên các host
- `--repl` - Khởi động phiên REPL với $target khả dụng
- `-t, --timeout <duration>` - Thời gian chờ tối đa của lệnh (ví dụ: 30s, 5m)
- `-e, --env <key=value>` - Biến môi trường (có thể dùng nhiều lần)
- `-d, --cwd <path>` - Thư mục làm việc trên host từ xa
- `-u, --user <user>` - Người dùng thực thi lệnh (ghi đè cấu hình)
- `--parallel` - Thực thi song song trên nhiều host
- `--max-concurrent <n>` - Số lượng thực thi đồng thời tối đa (mặc định: 10)
- `--fail-fast` - Dừng ngay khi có lỗi đầu tiên trong chế độ song song
- `--max-failures <n>` - Dừng sau `n` lần thất bại, hoặc một tỷ lệ phần trăm của cụm máy (`20%`)
- `-v, --verbose` - Bật đầu ra chi tiết
- `-q, --quiet` - Ẩn đầu ra
- `--dry-run` - Xem trước quá trình thực thi mà không chạy thật

## Ví dụ {#examples}

### Thực thi lệnh cơ bản {#basic-command-execution}

Thực thi các lệnh đơn giản trên host SSH:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Thực thi song song {#parallel-execution}

Chạy lệnh đồng thời trên nhiều host:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Các đầu ra giống nhau được gom nhóm lại, giúp bạn thấy ngay máy nào có kết quả khác biệt thay vì phải tự đi tìm:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Cả hai giới hạn đều ngăn các host mới *bắt đầu* chạy. Các host đang chạy vẫn được phép hoàn tất để báo cáo kết quả thay vì bị hủy bỏ, và mọi host chưa từng bắt đầu sẽ được nêu tên.

### Thực thi script {#script-execution}

Chạy script với ngữ cảnh SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Thực thi task {#task-execution}

Chạy các task đã cấu hình trên các host:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Chế độ REPL {#repl-mode}

Khởi động REPL với ngữ cảnh SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Chế độ tương tác {#interactive-mode}

Sử dụng lời nhắc tương tác để cấu hình:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Biến môi trường {#environment-variables}

Thiết lập biến môi trường cho việc thực thi từ xa:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Thư mục làm việc {#working-directory}

Thiết lập thư mục làm việc từ xa:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Kiểm soát thời gian chờ {#timeout-control}

Thiết lập thời gian chờ thực thi:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Ghi đè người dùng {#user-override}

Thực thi dưới danh nghĩa người dùng khác:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Sử dụng nâng cao {#advanced-usage}

### Khớp mẫu {#pattern-matching}

Sử dụng pattern để chọn nhiều host:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Kết nối SSH trực tiếp {#direct-ssh-connections}

Kết nối tới các host chưa có trong cấu hình:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Kiểm soát thực thi song song {#parallel-execution-control}

Tinh chỉnh việc thực thi song song:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Xâu chuỗi lệnh {#command-chaining}

Thực thi nhiều lệnh liên tiếp:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Ngữ cảnh script {#script-context}

Các script có quyền truy cập vào ngữ cảnh SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Cấu hình {#configuration}

Cấu hình các host SSH trong `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Tính năng SSH {#ssh-features}

### Tùy chọn kết nối {#connection-options}

Lệnh này tuân thủ cấu hình SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Xác thực {#authentication}

Hỗ trợ nhiều phương thức xác thực:
- Khóa SSH (khuyên dùng)
- SSH agent
- Xác thực bằng mật khẩu
- ProxyJump trong cấu hình SSH

### Dùng chung kết nối (Connection Pooling) {#connection-pooling}

Các kết nối được dùng chung để tối ưu hiệu năng:
- Tái sử dụng các kết nối hiện có
- Các lệnh chạy song song chia sẻ kết nối
- Tự động dọn dẹp khi thoát

## Xử lý lỗi {#error-handling}

Lệnh xử lý các lỗi SSH một cách gọn gàng:

- Từ chối kết nối (Connection refused)
- Xác thực thất bại
- Không thể truy cập host
- Không tìm thấy lệnh
- Bị từ chối quyền truy cập
- Vượt quá thời gian chờ

Dùng `-v, --verbose` để xem thông tin lỗi chi tiết.

## Lưu ý về hiệu năng {#performance-considerations}

- Connection pooling giúp giảm chi phí thiết lập kết nối
- Thực thi song song cho nhiều host
- Truyền phát (streaming) cho đầu ra dung lượng lớn
- Hiệu quả cho các thao tác hàng loạt

## Lưu ý về bảo mật {#security-notes}

- Ưu tiên khóa SSH thay cho mật khẩu
- Mật khẩu được đọc từ biến môi trường
- Không ghi log dữ liệu nhạy cảm
- Tuân thủ tệp `known_hosts` của SSH

## Khắc phục sự cố {#troubleshooting}

### Sự cố kết nối {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Sự cố xác thực {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Sự cố hết thời gian chờ {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Các lệnh liên quan {#related-commands}

- [in](in.md) - Thực thi trong container/pod
- [run](run.md) - Chạy script và task
- [forward](forward.md) - Chuyển tiếp cổng SSH

## Đầu ra {#output}

stdout mang nội dung kết quả chính; stderr mang mọi thông tin mô tả quá trình tạo ra kết quả đó. Tiến trình, cảnh báo, lỗi trên từng host và bảng tổng kết cuối cùng đều là thông tin chẩn đoán, do đó `xec on web-1 "cat /etc/hosts" > hosts` sẽ chỉ ghi đúng nội dung tệp đó mà không kèm thêm gì khác.

Với một host duy nhất, stdout của host được truyền nguyên vẹn từng byte — không cắt bớt khoảng trắng, không thêm tiền tố. Với nhiều host, đầu ra được gom nhóm như minh họa ở trên, và bản báo cáo gom nhóm đó chính là kết quả trả về nên được xuất ra stdout.

stderr của bản thân lệnh luôn đi ra stderr mà không cần cờ `--verbose`.

`-o json` thay thế toàn bộ đầu ra bằng một tài liệu JSON duy nhất:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Mọi trường luôn có mặt, kể cả các trường rỗng.

## Mã thoát {#exit-codes}

- `0` - Mọi host đều thành công
- Mã thoát riêng của lệnh, khi chỉ có đúng một host chạy và thoát với mã khác 0 — nhờ đó có thể dùng `xec on web-1 "test -f /etc/nginx.conf"` trong câu lệnh `if`
- `1` - Mọi trường hợp còn lại: một host không thể kết nối, một pattern không khớp với host nào, hoặc nhiều host thất bại nên không có một mã lỗi đơn lẻ nào để báo cáo
