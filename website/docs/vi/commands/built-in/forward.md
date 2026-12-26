---
title: "Lệnh forward"
description: "Chuyển tiếp cổng từ các target từ xa về máy cục bộ"
slug: "/vi/docs/commands/built-in/forward"
locale: "vi"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# Lệnh forward {#forward}

Chuyển tiếp cổng giữa hệ thống cục bộ và các target từ xa (máy chủ SSH, container Docker, pod Kubernetes).

## Cú pháp {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Mô tả {#description}

Lệnh `forward` thiết lập các đường hầm chuyển tiếp cổng giữa máy cục bộ của bạn và các target từ xa. Lệnh hỗ trợ chuyển tiếp cổng SSH, ánh xạ cổng container Docker và chuyển tiếp cổng pod Kubernetes.

## Tham số {#arguments}

- `<target>` - Target để chuyển tiếp từ đó (máy chủ SSH, container Docker hoặc pod Kubernetes)
- `<port-mapping>` - Đặc tả ánh xạ cổng (xem Định dạng ánh xạ cổng bên dưới)

### Định dạng ánh xạ cổng {#port-mapping-format}

Ánh xạ cổng có thể được chỉ định như sau:
- `PORT` - Chuyển tiếp cùng số cổng (local:PORT → remote:PORT)
- `LOCAL:REMOTE` - Chuyển tiếp cổng cục bộ sang cổng từ xa khác
- `0:REMOTE` - Tự động chọn cổng cục bộ khả dụng
- `PORT1,PORT2` - Chuyển tiếp nhiều cổng (phân cách bằng dấu phẩy)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Nhiều ánh xạ tùy chỉnh

## Tùy chọn {#options}

### Tùy chọn chung {#common-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn tới tệp cấu hình

### Tùy chọn tổng quát {#general-options}

- `-p, --profile <profile>` - Hồ sơ cấu hình sẽ sử dụng
- `-i, --interactive` - Chế độ tương tác để thiết lập chuyển tiếp cổng
- `-b, --bind <address>` - Địa chỉ gắn kết cục bộ (mặc định: 127.0.0.1)
- `-r, --reverse` - Chuyển tiếp cổng đảo ngược (từ xa về cục bộ) - chỉ dành cho target SSH
- `--background` - Chạy chuyển tiếp cổng ở chế độ nền
- `-v, --verbose` - Bật đầu ra chi tiết
- `-q, --quiet` - Ẩn đầu ra
- `--dry-run` - Xem trước việc chuyển tiếp cổng mà không thiết lập thực tế

## Ví dụ {#examples}

### Chuyển tiếp cổng cơ bản {#basic-port-forwarding}

Chuyển tiếp các cổng dịch vụ phổ biến:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Ánh xạ cổng tùy chỉnh {#custom-port-mapping}

Ánh xạ sang các cổng cục bộ khác:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Tự động chọn cổng {#auto-port-selection}

Để Xec tự chọn các cổng cục bộ khả dụng:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Địa chỉ gắn kết khác nhau {#different-bind-addresses}

Kiểm soát địa chỉ gắn kết cục bộ:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Chế độ nền {#background-mode}

Chạy chuyển tiếp cổng ở chế độ nền:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Chế độ tương tác {#interactive-mode}

Sử dụng lời nhắc tương tác để cấu hình:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Các loại target {#target-types}

### Máy chủ SSH {#ssh-hosts}

Chuyển tiếp cổng qua đường hầm SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Container Docker {#docker-containers}

Chuyển tiếp cổng từ các container Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pod Kubernetes {#kubernetes-pods}

Chuyển tiếp cổng từ các pod Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Cách dùng nâng cao {#advanced-usage}

### Chuyển tiếp nhiều cổng {#multiple-port-forwarding}

Chuyển tiếp nhiều cổng đồng thời:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Chuỗi đường hầm {#tunnel-chains}

Tạo các kịch bản chuyển tiếp phức tạp:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Khám phá dịch vụ {#service-discovery}

Sử dụng cùng các mẫu khám phá dịch vụ:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Cấu hình {#configuration}

Thiết lập các tùy chọn `forward` mặc định trong `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Bảo mật mạng {#network-security}

### Bảo mật địa chỉ gắn kết {#bind-address-security}

- `127.0.0.1` (mặc định) - Chỉ truy cập cục bộ
- `0.0.0.0` - Cho phép truy cập từ mạng (sử dụng thận trọng)
- IP cụ thể - Gắn kết vào một giao diện mạng cụ thể

### Lưu ý về tường lửa {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

**Cổng đã được sử dụng:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Bị từ chối quyền (cổng < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Kết nối bị từ chối:**
- Xác minh dịch vụ target đang chạy
- Kiểm tra các quy tắc tường lửa
- Xác nhận cấu hình target

### Gỡ lỗi {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Dọn dẹp {#cleanup}

Các kết nối chuyển tiếp cổng được tự động dọn dẹp khi:
- Tiến trình bị kết thúc (Ctrl+C)
- Phiên terminal kết thúc
- Hệ thống tắt máy

Đối với các kết nối chuyển tiếp chạy nền:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Lưu ý về hiệu năng {#performance-considerations}

- Chuyển tiếp SSH bổ sung chi phí mã hóa
- Chuyển tiếp Docker sử dụng `socat` để tối ưu hiệu quả
- Chuyển tiếp Kubernetes sử dụng `kubectl` gốc
- Nhiều cổng dùng chung một đường hầm khi có thể

## Giới hạn {#limitations}

- Chuyển tiếp đảo ngược (`-r`) chỉ khả dụng cho các target SSH
- Không hỗ trợ chuyển tiếp UDP
- Không hỗ trợ chuyển tiếp cổng động (SOCKS)
- Tối đa 65535 cổng cho mỗi target

## Các lệnh liên quan {#related-commands}

- [on](on.md) - Thực thi lệnh trên máy chủ SSH
- [in](in.md) - Thực thi lệnh trong container/pod
- [copy](copy.md) - Truyền tệp tới/từ các target

## Mã thoát {#exit-codes}

- `0` - Thành công, đã thiết lập chuyển tiếp
- `1` - Lỗi chung
- `2` - Tham số không hợp lệ
- `3` - Không tìm thấy target
- `4` - Gắn kết cổng thất bại
- `5` - Lỗi mạng
