---
title: "Tổng quan về Targets"
description: "Tìm hiểu các đối tượng thực thi (targets) trong Xec"
slug: "/vi/docs/configuration/targets/overview"
locale: "vi"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Tổng quan về Targets {#targets-overview}

Targets xác định nơi các lệnh được thực thi. Một target được khai báo một lần trong `.xec/config.yaml` và sau đó có thể được tham chiếu theo tên từ dòng lệnh, các task và các script.

## Các loại Target {#target-types}

Xec hỗ trợ bốn loại target:

### 1. Local {#1-local}

Máy mà Xec đang chạy trên đó. Luôn khả dụng với tên `local` mà không cần bất kỳ cấu hình nào:

```bash
xec in local "make build"
```

### 2. SSH Hosts {#2-ssh-hosts}

Các máy chủ từ xa, được khai báo dưới mục `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker Containers {#3-docker-containers}

Các container, được khai báo dưới mục `targets.containers` — có thể là một container đang có sẵn hoặc tạo mới cho mỗi lệnh:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Kubernetes Pods {#4-kubernetes-pods}

Các pod, được khai báo dưới mục `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Phân giải Target {#target-resolution}

Các target được tham chiếu bằng ký hiệu dấu chấm:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Các mẫu (pattern) có thể chọn nhiều target cùng lúc — cả ký tự đại diện (wildcard) và mở rộng dấu ngoặc nhọn (brace expansion) đều hoạt động:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Giá trị mặc định {#defaults}

`targets.defaults` thiết lập các giá trị được mọi target kế thừa; các khối cấu hình riêng theo từng loại sẽ áp dụng cho từng loại đó. Một target cụ thể sẽ ghi đè cả hai:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## Biến môi trường {#environment-variables}

Mọi loại target đều chấp nhận `env`, được áp dụng cho từng lệnh thực thi trên nó:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Nhiều Target trong Tasks {#multiple-targets-in-tasks}

Một bước trong task có thể chạy trên nhiều target khác nhau:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

Xem [Các task nhiều bước](../tasks/multi-step-tasks.md).

## Hành vi kết nối {#connection-behaviour}

Các kết nối SSH được gom nhóm (pool) và tái sử dụng tự động; các lệnh Docker và Kubernetes đi qua `docker` và `kubectl`. Kích thước pool, sudo và giới hạn SFTP là cấu hình bộ điều hợp (adapter) ở phạm vi toàn tiến trình trong `@xec-sh/core`, không phải cấu hình YAML riêng cho từng target — xem [Cấu hình kết nối](../../targets/ssh/connection-config.md).

## Các phương pháp hay nhất {#best-practices}

### Dùng tên có ý nghĩa {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### Lưu thông tin xác thực trong Secrets {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Phân tách môi trường bằng Profiles {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

Xem [Profiles](../profiles/overview.md).

## Khắc phục sự cố {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## Bước tiếp theo {#next-steps}

- [SSH Targets](./ssh-targets.md) - Cấu hình máy chủ từ xa
- [Docker Targets](./docker-targets.md) - Cấu hình container
- [Kubernetes Targets](./kubernetes-targets.md) - Cấu hình pod

## Xem thêm {#see-also}

- [Lệnh in](../../commands/built-in/in.md) - Chạy lệnh trên các target
- [Lệnh on](../../commands/built-in/on.md) - Chạy lệnh trên các máy chủ SSH
