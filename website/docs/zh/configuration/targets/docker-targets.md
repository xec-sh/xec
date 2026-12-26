---
title: "Docker 目标"
description: "配置用于容器化执行的 Docker 容器目标"
slug: "/zh/docs/configuration/targets/docker-targets"
locale: "zh"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker 目标 {#docker-targets}

Docker 目标用于在容器内部运行命令。请在 `.xec/config.yaml` 的 `targets.containers` 下声明它们，并通过 `containers.<name>` 引用。

一个目标可以指定现有容器（`container:`）或镜像（`image:`）。两者的行为有所不同。

## 现有容器 {#existing-container}

使用 `container:` 时，每条命令都会作为 `docker exec` 在该运行中的容器内执行：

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

目标容器必须已经处于运行状态；Xec 不会负责启动它。

## 临时容器 {#ephemeral-container}

使用 `image:` 时，每条命令都会基于该镜像启动一个全新容器并在里面运行，命令退出后该容器会被移除：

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

连续执行的两条命令会运行在两个不同的容器中——状态不会在它们之间持久化。如果需要持久化状态，请改用 `container:`。

## 参考 {#reference}

CLI 会转发给 Docker 适配器的字段如下：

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

如果同时设置了 `container` 和 `image`，则 `image` 优先，命令会在全新容器中运行。

容器条目下的其他键（`ports`、`network`、`restart`、`privileged`、`labels`、`healthcheck`、`tty`、`runMode`、资源限制）会被解析器接受，但不会转发给连接。容器的生命周期管理——创建、启动、配置网络、发布端口——属于脚本中的 [Docker 流式 API](../../targets/docker/overview.md) 或 [docker 命令](../../commands/built-in/docker.md) 的职责，而不属于目标 YAML 配置。

## 环境变量 {#environment-variables}

`env` 会应用到在该目标上执行的每条命令：

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## 示例 {#examples}

### 针对数据库容器运行测试 {#tests-against-a-database-container}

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

### 可复现的构建环境 {#reproducible-build-environment}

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

## 故障排查 {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

常见失败原因：

- **找不到容器（No such container）** — `container:` 指定的名称未能匹配任何运行中的容器。请运行 `docker ps` 检查。
- **镜像拉取失败** — `image:` 指定的镜像在本地不可用且无法拉取。请先手动拉取镜像。
- **挂载文件权限被拒绝** — 容器内用户对挂载路径没有所有权。请设置 `user:` 以匹配宿主机 UID。

## 下一步 {#next-steps}

- [Kubernetes 目标](./kubernetes-targets.md) - Pod 配置
- [SSH 目标](./ssh-targets.md) - 远程主机配置

## 另请参阅 {#see-also}

- [Docker 执行](../../targets/docker/overview.md) - Docker 适配器与流式 API
- [in 命令](../../commands/built-in/in.md) - 在容器中运行命令
- [docker 命令](../../commands/built-in/docker.md) - 管理容器、镜像与网络
