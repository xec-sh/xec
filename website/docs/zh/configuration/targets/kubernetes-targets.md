---
title: "Kubernetes 目标"
description: "配置用于集群执行的 Kubernetes Pod 目标"
slug: "/zh/docs/configuration/targets/kubernetes-targets"
locale: "zh"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes 目标 {#kubernetes-targets}

Kubernetes 目标通过 `kubectl exec` 在 Pod 内运行命令。在 `.xec/config.yaml` 的 `targets.pods` 下声明它们，并通过 `pods.<name>` 引用。

## 基本配置 {#basic-configuration}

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

必须已安装 `kubectl` 并完成针对目标集群的身份验证。

## 参考说明 {#reference}

CLI 会转发给 Kubernetes 适配器的字段如下：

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

以 `-l` 开头的 `pod` 值会在 exec 调用运行前被解析为匹配该标签选择器的第一个 Pod：

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Pod 条目下的其他键（如 `selector`、`timeout`、`shell`、按目标配置的缓冲区限制）会被解析器接受，但不会转发给连接。

## 显式命名集群 {#naming-a-cluster-explicitly}

如果没有设置 `context`，目标就会属于当前 `kubectl config current-context` 恰好指向的任何集群——一个名为 `production` 的目标可能会悄然在预发布环境上运行。生产目标应当明确指定其集群名称：

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## 环境变量 {#environment-variables}

`env` 会应用到在该目标上执行的每一条命令：

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## 示例 {#examples}

### 数据库迁移 {#database-migration}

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

### 调试特定 Pod {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## 故障排查 {#troubleshooting}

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

常见失败原因：

- **找不到 Pod**——Pod 名称已过期（每次部署都会替换 Pod），或者标签选择器没有匹配到任何对象。建议优先使用 `-l` 选择器，而不是写死字面量 Pod 名称。
- **集群错误**——未设置 `context`，且 `current-context` 指向了其他集群。
- **找不到容器**——Pod 中包含多个容器，而 `container:` 指定的名称不在其中。可使用 `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'` 列出所有容器。

## 下一步 {#next-steps}

- [SSH 目标](./ssh-targets.md) - 远程主机配置
- [Docker 目标](./docker-targets.md) - 容器配置

## 另请参阅 {#see-also}

- [Kubernetes 执行](../../targets/kubernetes/overview.md) - Kubernetes 适配器与 Pod API
- [in 命令](../../commands/built-in/in.md) - 在 Pod 中运行命令
- [forward 命令](../../commands/built-in/forward.md) - 端口转发
- [logs 命令](../../commands/built-in/logs.md) - 日志流式输出
