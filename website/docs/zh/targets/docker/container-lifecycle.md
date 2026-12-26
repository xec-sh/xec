---
sidebar_position: 2
title: "Docker 容器生命周期"
description: "使用 Xec 管理 Docker 容器生命周期"
slug: "/zh/docs/targets/docker/container-lifecycle"
locale: "zh"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker 容器生命周期 {#docker-container-lifecycle}

两个流式构建器涵盖了容器生命周期管理：`$.docker().container(name)` 用于操作已经存在（或即将存在）的容器，而 `$.docker().ephemeral(image)` 用于从镜像全新构建并运行容器。两者均从无参数的 `$.docker()` 获取，并且都实现了同一套 `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` 接口——但它们各自真正生效的配置项有所不同，下文将逐一说明。

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## 持久容器 {#persistent-containers}

`.container(name)` 按名称指定目标容器。真正会影响其 `exec`/`run` 调用的设置方法包括 `.workdir()`、`.user()`、`.env()`/`.addEnv()` 以及 `.lifecycle()`：

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

该构建器上同样存在 `.labels()`、`.addLabel()`、`.command()` 和 `.entrypoint()`（继承自与临时容器构建器共享的基类），但它们对持久容器没有任何效果——`.exec()`/`.start()`/`.stop()` 中没有任何逻辑会读取它们。这些设置仅对 `.ephemeral()` 有意义。

## 临时容器 {#ephemeral-containers}

`.ephemeral(image)` 用于构建一条 `docker run` 调用。下面的每一个设置方法都会传递到实际执行的命令中：

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` 会影响 `.exec()` 的行为方式。当容器已命名**且**已启动时，`.exec()`/`.run` 会在同一个运行中的容器内执行命令，行为与持久容器构建器一致：

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

在通过 `.start()` 分配名称之前，未命名构建器的 `.exec()` 会运行一次性的 `docker run --rm ... sh -c '<command>'`——每次调用都会创建一个新容器：

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

如需执行多条命令，请先调用一次 `.start()`。未命名的服务会获得一个自动生成的名称，可通过 `.build().name` 获取。后续的执行与清理操作都会针对该服务进行。对一个已停止的既有服务调用 `.start()`，会启动其记录在案的 Docker 容器实例。已命名构建器要求其目标在 `.exec()` 运行之前已经存在。

`status()` 返回观测到的 Docker 状态。临时容器构建器会从同一次检查结果中推导出 `running`、`healthy` 以及已发布的 `endpoints`，其中包括镜像内定义的健康检查和动态分配的端口。可选的 `lifecycle({ healthCheck })` 回调用于提供应用层就绪状态检查。如果资产清单读取失败或响应格式错误，调用将被拒绝。当确认容器不存在时，将返回 `info() === null` 且 `isRunning() === false`。

## 执行命令 {#executing-commands}

两个构建器暴露了相同的两种调用约定：

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## 等待就绪 {#waiting-for-readiness}

`.waitForReady(timeout?)` 默认超时时间为 30000ms。临时容器构建器会观测容器的运行状态及其健康检查（包括从镜像继承的健康检查）。提供的 lifecycle `healthCheck` 回调则负责应用层就绪判定。没有配置健康检查的容器一旦处于运行状态即视为就绪。持久容器构建器则等待容器进入运行状态。

底层的 `DockerAdapter.waitForHealthy(container, timeout?)` 更为严格——它会直接轮询 `docker inspect` 的 `State.Health.Status`，并且仅在状态变为 `"healthy"` 时才 resolve。如果容器没有配置 `HEALTHCHECK`（无论是镜像中设置还是传入 `runContainer`），就不会上报任何健康状态，此时该调用只会耗尽超时时间并抛出异常。

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## 底层适配器 {#the-adapter-underneath}

已命名的 `.exec()` 调用使用 `DockerAdapter`，可通过 `$.getAdapter('docker')` 直接获取。生命周期命令使用配置好的宿主机执行引擎，以及与适配器相同的容器身份解析器。它位于更底层——直接接收纯容器名和选项对象，不支持链式调用——但也提供了构建器所没有的一些能力：`getStats()`，以及分两步的 create/start（而不只是合并的 `run`）。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` 返回由 `docker stats --no-stream --format json <container>` 解析得到的 JSON——即 CLI 输出的扁平化单容器行结构（`CPUPerc`、`MemUsage`、`MemPerc`、`NetIO`、`BlockIO`、`PIDs`，外加 `Container`/`ID`/`Name`），其字段均已格式化为人类可读的字符串。它不是 Docker Engine HTTP API 返回的嵌套 `cpu_stats`/`memory_stats`/`precpu_stats` 结构——无需对结果做字节级换算，直接读取字段即可。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## 自动创建与清理 {#auto-creation-and-cleanup}

通过 `configure({ adapters: { docker: { autoCreate: {...} } } })` 进行一次配置（参见[适配器配置](./overview.md#adapter-configuration)）：首次对尚不存在的容器名执行 exec 时，会透明地使用 `autoCreate.image` 创建并启动该容器；如果设置了 `autoCreate.autoRemove`，`dispose()` 会移除所有通过这种方式创建的容器。

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## 错误处理 {#error-handling}

被拒绝的停止或移除操作会 reject，并将失败信息保留给调用方。`afterStop` 仅在收到确认停止或确认容器不存在后才会运行。移除操作会在变更前先解析不可变的容器 ID，并在移除后再次核验容器已不存在。如果同名容器被另一个容器替换，系统会明确报告该情况。

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

在未启用 `autoCreate` 的 exec 模式下，容器不存在会在执行命令之前就触发拒绝。`.nothrow()` 仅改变已完成但返回非零退出码的命令的处理方式；它不会把目标解析失败或传输失败转换为合成结果。

## 确认移除 {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` 会根据成功的 Docker 容器清单查询结果解析目标引用，移除该不可变 ID 对应的容器，并在 resolve 前确认其已不存在。对于本就不存在的容器，该操作会幂等成功。无法连接守护进程或权限错误均不能被解释为容器不存在。如果在移除期间有另一个容器替换了原名称，操作会 reject 并保持新容器不被触动。调用方应在重试冲突操作前刷新其容器清单。

在 `main` 分支上，身份核验仅读取容器名称与完整 ID。当另一个容器的可写层正在被移除时，Docker 仍能够解析目标。

如需在移除前进行有序关闭，请使用 `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`。两个步骤均针对同一个不可变 ID。一旦停止失败，就不会执行移除。配置的管理命令超时时间依然生效；宽限期不会允许一条无界阻塞的命令无限等待。默认行为仍为直接移除，仅当第二个参数为 `true` 时才强制移除。

## 取消期间的耐久所有权 {#durable-ownership-during-cancellation}

对于一次性 Docker 执行，请提供一个稳定的操作 UUID，并在返回前持久化每一次 `onResource(resource, signal)` 回调。Xec 会在创建前先注册 Docker 守护进程和操作身份，随后在执行前注册不可变的容器 ID。恢复流程通过 `inspectExecution` 和 `terminateExecution` 使用同一身份，而不会重复执行原始命令。

**未发布的源码变更：**当 Docker 创建了容器但响应丢失时，Xec 还会等待已恢复 ID 的注册完成后，再移除尚未启动的容器。创建后进行的身份写入使用单独的有界恢复信号，因此取消命令不会抹除验证清理所需的所有权证据。请遵循传入回调的信号，而不要用命令自身已中止的信号去替代它。

如果身份写入失败或超过其截止时间，该次执行将保持为未知结果，未启动的容器也会被保留以便后续对账。它既不会被启动，也不会被静默移除。如果清单为空且此前没有任何已记录的 ID，依然无法证明延迟到达的创建请求绝不会完成。这些改进可防止产生新的丢失身份的回执，但无法重建旧版本所创建回执中缺失的证明。

## 相关主题 {#related-topics}

- [Docker 概述](./overview.md) - Docker 目标基础
- [Compose 集成](./compose-integration.md) - Docker Compose 支持
- [卷管理](./volume-management.md) - 管理存储卷
- [网络配置](./networking.md) - 容器网络
