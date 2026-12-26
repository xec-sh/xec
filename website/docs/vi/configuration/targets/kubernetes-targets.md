---
title: "Target Kubernetes"
description: "Cấu hình các target pod Kubernetes để thực thi lệnh trên cluster"
slug: "/vi/docs/configuration/targets/kubernetes-targets"
locale: "vi"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Target Kubernetes {#kubernetes-targets}

Các target Kubernetes chạy lệnh bên trong pod thông qua `kubectl exec`. Khai báo chúng dưới `targets.pods` trong `.xec/config.yaml`; tham chiếu tới chúng dưới dạng `pods.<name>`.

## Cấu hình cơ bản {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

`kubectl` phải được cài đặt và đã xác thực với cluster.

## Tham chiếu {#reference}

Các trường mà CLI chuyển tiếp tới adapter Kubernetes:

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

Một giá trị `pod` bắt đầu bằng `-l` sẽ được phân giải thành pod đầu tiên khớp với bộ chọn nhãn (label selector) trước khi lệnh exec chạy:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Các khóa khác dưới một mục pod (`selector`, `timeout`, `shell`, giới hạn bộ đệm theo từng target) được trình phân tích cú pháp chấp nhận nhưng không được chuyển tiếp tới kết nối.

## Chỉ định tên cluster tường minh {#naming-a-cluster-explicitly}

Nếu không có `context`, một target sẽ thuộc về bất kỳ `kubectl config current-context` nào đang hoạt động — một target mang tên `production` có thể âm thầm chạy nhầm trên staging. Các target production nên chỉ định rõ tên cluster của mình:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Biến môi trường {#environment-variables}

`env` được áp dụng cho mọi lệnh được thực thi trên target:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Ví dụ {#examples}

### Di trú cơ sở dữ liệu {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### Gỡ lỗi một pod cụ thể {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Khắc phục sự cố {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

Các lỗi thường gặp:

- **Không tìm thấy pod** — tên pod đã cũ (pod bị thay thế sau mỗi lần triển khai) hoặc bộ chọn không khớp với pod nào. Hãy ưu tiên dùng bộ chọn `-l` thay vì tên pod cố định.
- **Sai cluster** — chưa thiết lập `context` và `current-context` đang trỏ đến nơi khác.
- **Không tìm thấy container** — pod có nhiều container và `container:` không khớp với tên của bất kỳ container nào trong số đó. Liệt kê chúng bằng `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Bước tiếp theo {#next-steps}

- [Target SSH](./ssh-targets.md) - Cấu hình máy chủ từ xa
- [Target Docker](./docker-targets.md) - Cấu hình container

## Xem thêm {#see-also}

- [Thực thi trên Kubernetes](../../targets/kubernetes/overview.md) - Adapter Kubernetes và API pod
- [Lệnh in](../../commands/built-in/in.md) - Chạy lệnh trong pod
- [Lệnh forward](../../commands/built-in/forward.md) - Chuyển tiếp cổng
- [Lệnh logs](../../commands/built-in/logs.md) - Truyền phát nhật ký
