---
title: "Target SSH"
description: "Cấu hình các target máy chủ SSH để thực thi lệnh từ xa"
slug: "/vi/docs/configuration/targets/ssh-targets"
locale: "vi"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Target SSH {#ssh-targets}

Target SSH dùng để chạy lệnh trên các máy chủ từ xa. Khai báo chúng trong `targets.hosts` ở tệp `.xec/config.yaml` và tham chiếu dưới dạng `hosts.<name>`.

## Cấu hình cơ bản {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Tham chiếu {#reference}

Các trường mà CLI chuyển tiếp tới kết nối SSH:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

Các khóa khác bên dưới mục khai báo host vẫn được trình phân tích cú pháp chấp nhận nhưng không làm thay đổi kết nối. Connection pooling, sudo, mức độ đồng thời SFTP và keep-alive là cấu hình adapter trên phạm vi toàn tiến trình trong `@xec-sh/core`, không phải YAML cho từng target — xem [Cấu hình kết nối](../../targets/ssh/connection-config.md) và [Sudo & Bảo mật](../../targets/ssh/sudo-security.md).

## Xác thực {#authentication}

### Khóa riêng tư {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` là một đường dẫn đơn lẻ. Không có tích hợp SSH agent: một target cần dùng khóa riêng tư hoặc mật khẩu.

### Mật khẩu {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Kiểm tra khóa máy chủ {#host-key-checking}

`hostKeyChecking` mặc định là `accept-new`: khóa của máy chủ được ghi lại ở lần kết nối đầu tiên và sẽ bị từ chối nếu không khớp ở các lần sau.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Chỉ sử dụng `off` cho các máy chủ dùng một lần như container kiểm thử.

## Biến môi trường {#environment-variables}

`env` được áp dụng cho mọi lệnh thực thi trên target:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Tổ chức các host {#organizing-hosts}

Các máy chủ liên quan là các mục khai báo riêng biệt; quy ước đặt tên giúp dễ dàng định địa chỉ cho chúng:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

Các tác vụ (task) có thể chạy một bước trên nhiều máy chủ — xem [Tác vụ nhiều bước](../tasks/multi-step-tasks.md).

## Ví dụ {#examples}

### Máy chủ web production {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Máy chủ phát triển {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Xử lý sự cố {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Các lỗi thường gặp:

- **Permission denied** — sai `user`, sai đường dẫn khóa hoặc sai quyền truy cập tệp khóa. Tệp khóa phải được đặt quyền `chmod 600`.
- **Host key verification failed** — khóa của máy chủ đã thay đổi kể từ khi được ghi lại. Hãy xóa mục cũ khỏi `known_hosts`, hoặc trỏ `knownHostsPath` tới đúng tệp.
- **Connection refused** — sai `port`, hoặc `sshd` chưa chạy trên target.

## Thực hành bảo mật {#security-practices}

- Ưu tiên xác thực bằng khóa thay vì mật khẩu.
- Lưu mật khẩu và passphrase trong [secrets](../../commands/built-in/secrets.md) (`${secrets.name}`), tuyệt đối không lưu trực tiếp trong YAML.
- Sử dụng `hostKeyChecking: strict` cho các target production.
- Chỉ đưa các biến cần thiết vào `env`; không đặt secret vào đó.

## Bước tiếp theo {#next-steps}

- [Target Docker](./docker-targets.md) - Cấu hình container
- [Target Kubernetes](./kubernetes-targets.md) - Cấu hình pod

## Xem thêm {#see-also}

- [Thực thi qua SSH](../../targets/ssh/overview.md) - Bản thân SSH adapter: sudo, SFTP, tunnel
- [Lệnh on](../../commands/built-in/on.md) - Chạy lệnh trên các máy chủ SSH
- [Lệnh copy](../../commands/built-in/copy.md) - Sao chép tệp qua SSH
- [Lệnh forward](../../commands/built-in/forward.md) - Tạo đường hầm SSH (SSH tunneling)
