---
sidebar_position: 5
title: "Docker Compose 集成"
description: "在 Xec 中使用 Docker Compose"
slug: "/zh/docs/targets/docker/compose-integration"
locale: "zh"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker Compose 集成 {#docker-compose-integration}

## 概述 {#overview}

Xec 通过流式 Docker API 与 Docker Compose 集成：`$.docker().compose(file?)` 会返回一个绑定到可选 compose 文件的 compose 句柄（当未指定文件时，适用 `docker compose` CLI 自身的发现机制）。所有操作都会调用 `docker compose` CLI，因此该 CLI 支持的所有功能均可使用。

## 获取 Compose 句柄 {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` 会将环境变量应用到每一个 Compose 命令。具有不同变量值的句柄可以并发运行，且调用进程的环境变量会得到保留。

该构建器接受单个 compose 文件。对于 `-f file1 -f file2` 叠加配置，请直接使用支持传入数组的适配器：

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## 启动和停止服务 {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## 在服务中执行命令 {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

对于交互式会话或更精细的控制（user、workdir、流式输出），请直接使用 Docker 适配器指向底层容器：

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## 日志和状态 {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

如需实时跟踪日志，请迭代命令输出：

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## 扩缩容 {#scaling}

目前没有专用的扩缩容方法——请直接使用 CLI 形式：

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## 通过 Xec 目标进行配置 {#configuration-via-xec-targets}

由 Compose 管理的容器也是普通的 Docker 容器，因此在运行起来之后即可直接作为 Xec 目标来操作：

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## CI/CD 示例 {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## 相关文档 {#related-documentation}

- [Docker 目标概述](./overview.md) - Docker 执行基础
- [容器生命周期](./container-lifecycle.md) - 容器管理
- [卷管理](./volume-management.md) - 卷操作
- [网络配置](./networking.md) - Docker 网络
