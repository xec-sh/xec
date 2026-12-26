---
sidebar_position: 1
title: "Docker 目标概览"
description: "容器命令执行、生命周期管理与 Docker 操作"
slug: "/zh/docs/targets/docker/overview"
locale: "zh"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Docker 目标概览 {#docker-target-overview}

Docker 目标用于在容器内部运行命令。Xec 通过调用本地 `docker` CLI（`packages/core/src/adapters/docker/`）来实现这一能力——它并未内置独立的 Docker Engine API 客户端——并在其上封装了一层流畅 API（`$.docker()`），用于管理容器生命周期、Compose、网络、数据卷和镜像。

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## 目标配置 {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## 容器执行 {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

对象形式的目标会将声明的创建选项转发给 `docker run`，包括环境变量、端口映射、网络、平台架构、镜像拉取策略、入口点（entrypoint）和标签（labels）。`workingDir` 和 `workdir` 用于选择容器内的工作目录。向已存在的容器传入仅限创建时可用的选项会被拒绝并给出原因说明。

## 流畅 API {#the-fluent-api}

不带参数调用 `$.docker()` 会返回完整的流畅 Docker API——涵盖全部构建器接口，而不仅仅是 exec 快捷方法：

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

请参阅[容器生命周期](./container-lifecycle.md)，了解完整的构建器接口（`.ports()`、`.healthcheck()`、`.memory()`、生命周期钩子，以及持久容器与临时容器之间的有效选项差异——它们并不共享完全相同的生效选项）。

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

完整参考请参阅：[Compose 集成](./compose-integration.md)。

## 数据卷与网络 {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

向容器内外传输文件通过 `docker cp` 完成，而不是通过数据卷 API：

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

详细信息请参阅：[数据卷管理](./volume-management.md)、[网络管理](./networking.md)。

## 镜像管理 {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## 适配器配置 {#adapter-configuration}

Docker 适配器的默认设置应通过 `configure()` 全局配置一次——而不要自行构造 `new DockerAdapter()`（自己构造的实例不会接入到 `$` 中）：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` 仅作为兜底值：链式调用 `.env(...)`（或命令对象上的原始 `env` 字段）对于同名键始终会覆盖它。启用 `autoCreate` 后，当你首次定位一个尚不存在的容器名称时，系统会透明地创建并启动一个临时容器；如果同时设置了 `autoRemove`，则会在调用 `dispose()` 时将其移除。

该适配器始终调用本地 `docker` 二进制文件——它不会读取该配置中的 `socketPath`、`host`、`port` 或 `version` 字段，因此这些字段不会生效。如需连接远程守护进程，请按照其他 `docker` 调用的常规方式（如 `DOCKER_HOST`、`docker context use`）进行配置，而不是通过 xec 配置。

### 事件 {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### 可用性 {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## 错误处理 {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## 最佳实践 {#best-practices}

1. **使用明确的镜像标签**，避免使用 `latest`
2. **以非 root 用户运行容器**
3. **设置资源限制**，防止资源耗尽（可在临时容器构建器上使用 `memory()`/`cpus()`）
4. **为生产容器配置健康检查**（可在构建器上使用 `healthcheck()`）
5. **保持容器持续运行**，并通过 exec 执行重复命令——在已有容器中执行可以完全跳过容器启动开销，而临时容器每次调用都会产生启动开销

## 相关文档 {#related-documentation}

- [容器生命周期](./container-lifecycle.md) - 详细的生命周期管理
- [Compose 集成](./compose-integration.md) - Docker Compose 用法
- [数据卷管理](./volume-management.md) - 数据卷操作
- [网络管理](./networking.md) - Docker 网络操作
- [Docker 适配器 API](../../core/execution-engine/adapters/docker-adapter.md) - API 参考
