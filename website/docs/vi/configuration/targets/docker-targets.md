---
title: "Target Docker"
description: "Cấu hình target container Docker cho việc thực thi trong container"
slug: "/vi/docs/configuration/targets/docker-targets"
locale: "vi"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Target Docker {#docker-targets}

Target Docker chạy lệnh bên trong các container. Khai báo chúng dưới mục `targets.containers` trong `.xec/config.yaml`; tham chiếu tới chúng dưới dạng `containers.<name>`.

Một target chỉ định hoặc một container đang tồn tại (`container:`), hoặc một image (`image:`). Hai dạng này hoạt động khác nhau.

## Container hiện có {#existing-container}

Với `container:`, mỗi lệnh tương ứng với một lần chạy `docker exec` trong container đang chạy đó:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

Container phải đang chạy sẵn; Xec không tự khởi động nó.

## Container tạm thời {#ephemeral-container}

Với `image:`, mỗi lệnh chạy trong một container mới tạo từ image đó, và bị xóa sau khi lệnh thoát:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

Hai lệnh liên tiếp chạy trong hai container khác nhau — trạng thái không được giữ lại giữa chúng. Hãy dùng `container:` khi cần giữ lại trạng thái.

## Tài liệu tham khảo {#reference}

Các trường mà CLI chuyển tiếp tới Docker adapter:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

Nếu cả `container` và `image` đều được thiết lập, `image` sẽ thắng và các lệnh chạy trong những container mới.

Các khóa khác dưới một mục container (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, các giới hạn tài nguyên) được trình phân tích cú pháp chấp nhận nhưng không được chuyển tiếp tới kết nối. Vòng đời container — tạo, khởi động, thiết lập mạng, mở cổng — thuộc về [Docker fluent API](../../targets/docker/overview.md) trong script hoặc [lệnh docker](../../commands/built-in/docker.md), không thuộc về YAML của target.

## Biến môi trường {#environment-variables}

`env` được áp dụng cho mọi lệnh thực thi trên target:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Ví dụ {#examples}

### Kiểm thử với container cơ sở dữ liệu {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### Môi trường build có thể tái lập {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## Khắc phục sự cố {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Các lỗi thường gặp:

- **Không có container nào như vậy (No such container)** — tên `container:` không khớp với container nào đang chạy. Kiểm tra bằng `docker ps`.
- **Lỗi kéo image (Image pull failures)** — `image:` không có sẵn ở máy cục bộ và không thể kéo về. Hãy kéo image về trước.
- **Từ chối quyền trên tệp được mount (Permission denied on mounted files)** — người dùng trong container không sở hữu đường dẫn được mount. Đặt `user:` khớp với UID của máy chủ.

## Các bước tiếp theo {#next-steps}

- [Target Kubernetes](./kubernetes-targets.md) - Cấu hình pod
- [Target SSH](./ssh-targets.md) - Cấu hình host từ xa

## Xem thêm {#see-also}

- [Thực thi trên Docker](../../targets/docker/overview.md) - Docker adapter và fluent API
- [Lệnh in](../../commands/built-in/in.md) - Chạy lệnh trong container
- [Lệnh docker](../../commands/built-in/docker.md) - Quản lý container, image, network
