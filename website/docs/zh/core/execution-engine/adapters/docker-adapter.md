---
title: "Docker 适配器"
description: "在 Docker 容器中执行命令"
slug: "/zh/docs/core/execution-engine/adapters/docker-adapter"
locale: "zh"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker 适配器 {#docker-adapter}

Docker 适配器支持在 Docker 容器内执行命令，并提供完整的生命周期管理与高级特性。

## 概述 {#overview}

Docker 适配器（`packages/core/src/adapters/docker/index.ts`）提供容器命令执行能力，包括：

- **容器生命周期管理**（创建、启动、停止、移除）
- **Docker Compose 集成**，适用于多容器应用
- **卷（Volume）与网络管理**
- **日志获取**
- **镜像构建与管理**
- **健康检查**

## 基本用法 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)` 和 `$.docker(options)` 都会返回指向该容器的普通 `ExecutionEngine`，与其他目标具有相同的链式调用 API。默认情况下，一次性容器在命令退出后会被移除；设置 `autoRemove: false` 会保留其已停止状态以便检查。选项对象还支持名称、端口、卷、网络、标签和入口点（entrypoint）。对于长时运行的服务和资源限制，请使用下方的流式构建器（fluent builder）。

## 容器配置 {#container-configuration}

### 使用现有容器 {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### 在已存在的容器中运行 {#running-in-a-container-that-already-exists}

`$.docker({ container })` 会运行 `docker exec`，因此容器的挂载、网络与生命周期保持其现有状态。此时传入 `volumes` 会被拒绝而不是被忽略：挂载点是在容器创建时固定的，如果静默接受该参数，命令就会在调用方误以为已重新挂载的文件系统上执行。请指定 `image`（或 `runMode: 'run'`）以使用这些挂载配置创建新容器。

`Privileged` 和引擎的 `defaultEnv` 在两种模式下均会生效。此前它们只会传递到 `exec` 而不会传递到 `run`，导致同一份目标配置会根据未经显式选择的模式而产生截然不同的行为。

### 创建新容器 {#creating-new-containers}

普通的 `$.docker({ image, ... })` 形式会运行单个附加命令。它会转发 `image`、`container`（名称）、`volumes`、`workdir`、`user`、`env`、`ports`、`network`、`platform`、`pull`、`labels`、`entrypoint` 和 `privileged`。对于独立管理的服务，请使用无参调用 `$.docker()` 返回的流式构建器：

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` 会附带此前配置的所有选项运行 `docker run -d`，随后同一个构建器还可以调用 `.exec()` 在运行中的容器内执行命令，或调用 `.stop()`、`.restart()` 和 `.remove()`。在调用上述方法之前不会真正执行任何操作——前面的调用只是在构建配置。

## 取消与所有权 {#cancellation-and-ownership}

以下所有权与对账（reconciliation）契约自 Xec 0.13.0 起提供，较早的 0.12.0 包不具备此保证。

运行模式（run mode）会先创建容器、获取其完整的不可变 ID，然后再在附加 stdout/stderr 的情况下启动容器。普通的进程句柄会将该身份暴露为 `handle.resource`（`type: 'docker-container'`、`id`）。`handle.pid` 仍标识本地 Docker CLI 进程，而非容器内的进程。

超时、`AbortSignal`、`handle.kill()` 以及适配器销毁（disposal）都会同时等待本地传输与所拥有的容器结束。Xec 会检查 Docker 的状态，对仍在运行的容器发起有界停止（bounded stop），并在返回前确认其已退出。停止操作使用请求的信号（默认为 SIGTERM），并在 Docker 升级信号前等待 1 秒；SIGKILL 没有宽限期。清理操作共享同一份 `managementTimeout` 预算（默认 60 秒，即使禁用了普通管理超时也适用）。状态观测、停止或移除失败时仍会报错，包括使用了 `nothrow` 的情况。命令超时只有在上述退出确认完成后才会转换为退出码 124。

`autoRemove: false` 会保留已停止的容器。如果在准入阶段被中断，未启动的容器会被移除，从而防止待启动任务逃逸取消控制。未确认的 `create` 绝不会授权启动；其错误会说明受管但未启动的资源是否已完成对账并被移除，或清理状态仍未确认。被并发替换的同名容器绝不会成为清理目标。

保留的 `sh.xec.execution` 标签会在创建前被赋予唯一的操作 UUID，且不能通过用户选项传入。如果创建响应丢失，Xec 会在管理超时期限内通过该标签对账，校验完整 ID 和标签，并仅移除仍处于未启动状态的受管容器。空的容器列表观测结果并不能证明挂起中的请求绝不会完成。当守护进程不可用、身份存在歧义、发现意外运行中的资源或超过期限时，系统会返回明确的不确定性错误，并附带供后续检查使用的标签；不会接管任何相邻资源。

Exec 模式针对的是现有容器，其生命周期不由 Xec 拥有。停止本地传输**并不**能证明远程命令已经停止，且 Xec 绝不会因为 exec 被取消而停止整个容器。对于需要确认取消效果的任务，请使用带有必要网络或卷访问权限的受管 run 模式容器，而不要在长时运行的服务中使用 shell 包装脚本。SSH 和 Kubernetes 各自保留其自身的传输契约，不会获得 Docker 的这种所有权保证。

### 持久化所有权 {#durable-ownership}

在执行前持久化操作意图。将 `operationId` 设为对应的 UUID，并将 `retry: { maxRetries: 0 }`。`onResource(resource, signal)` 会在创建前带着守护进程身份被 await 一次，并在启动前带着完整容器 ID 再次被 await。请将这两个值持久化到同一条日志中。回调拒绝会阻止下一步副作用发生；传入的 signal 会强制执行命令期限。

`ExecutionResource` 仅包含 `type`、`operationId`、`daemonId` 以及可选的 `id`。请使用 `assertExecutionResource` 校验持久化的数据。`inspectExecution(resource)` 是只读操作。`terminateExecution(resource)` 仅会停止并移除经过验证的受管资源。两者都会校验原生守护进程 ID；变更的上下文或不可达的守护进程无法证明资源不存在。没有完整 ID 的未确认创建操作即使在资源列表为空时也仍属于未知状态。

`ExecutionOutcomeUnknownError` 携带 `code: 'EXECUTION_OUTCOME_UNKNOWN'`、`kind: 'outcome-unknown'` 以及类型化的资源证据。请在对账完成前保留该操作的生命周期栅栏（lifecycle fence）。普通的 run 模式返回会确认清理完成；当 `autoRemove: true` 时，已记录的完整 ID 不再存在，无需额外的检查请求。

一个操作 ID 仅标识单次尝试。准入控制与幂等重放属于调用方持久化日志的职责，而不是内存缓存。带有显式操作 ID 的自动重试会被拒绝；要发起另一次尝试，必须使用新的 ID 并确认前一次结果。在现有容器内执行 exec 无法提供此所有权契约。

对于受限任务，请使用不可变的本地镜像 ID、`pull: 'never'` 以及 `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`。这些设置直接由普通 run 适配器强制执行，无需单独的 Docker 命令。

## 卷管理 {#volume-management}

### 挂载卷 {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### 卷操作 {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## 网络配置 {#network-configuration}

### 网络模式 {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### 网络管理 {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Docker Compose 集成 {#docker-compose-integration}

### 使用 Compose 项目 {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Compose 操作 {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

目前 Compose 流式 API 上还没有 `.scale(...)` 或 `.service(name)` 子目标——如需扩缩容，可以通过原始命令传入 `--scale`（`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``）；一旦知道 Compose 为某个服务分配的容器名称，就可以像访问普通容器一样，使用 `$.docker('<compose-project>_web_1')` 或 `$.docker().container(name)` 访问单个服务。

## 容器生命周期 {#container-lifecycle}

### 生命周期管理 {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

流式构建器上没有 `.pause()` / `.unpause()` 方法——如果需要暂停容器，请使用普通命令：`` $.docker().run`pause my-app` ``。

### 优雅关闭 {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` 和 `DockerContainer.stop(timeoutSeconds)` 接受一个可选的整数宽限时间，范围为 0 到 600 秒。0 表示要求 Docker 立即停止；省略则保留 Docker 配置的默认值。适配器会将显式指定的宽限时间叠加到其 `managementTimeout`（单位毫秒，默认 60,000）上，使其自身的请求期限不会打断所请求的关闭宽限期。RPC 调用方必须为这两段时间及传输开销预留充足时间。显式配置 `managementTimeout: 0` 会保持请求期限为禁用状态，但不会禁用 Docker 自身的宽限期。

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` 在移除观测到的不可变容器身份之前，会采用相同的停止契约。传输失败仍属于未确认的结果：重试前请检查状态。停止是一项原生生命周期操作，不会改变外部控制器的期望状态。例如 Omnitron 这类控制器可能会在栈仍声明为运行中时重新启动该容器。

### 健康检查 {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## 镜像管理 {#image-management}

### 构建镜像 {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` 会执行构建并解析为构建出的标签。目前没有逐层的进度回调——`.progress()` 仅选择构建时打印哪种 Docker 原生输出样式（`auto`、`plain`、`tty`）。

### 镜像操作 {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## 日志 {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

流式构建器上的 `.logs({ follow: true })` 仍然会等待整个 `docker logs -f` 调用完成，而该命令本身不会自行结束——因此不适合用于实时追踪日志。若要在日志到达时流式读取，请直接运行命令并交由 Xec 自身的流式机制处理：

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

对于统计信息，同样没有专门的 stats API——请以相同方式运行 `docker stats`：

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## 高级容器选项 {#advanced-container-options}

临时容器构建器（ephemeral builder）涵盖了 `docker run` 暴露的大部分选项：资源限制、重启策略以及一批与安全相关的标志。

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

如需按标签查询容器，请使用普通命令——Xec 侧没有过滤器构建器：`` $.docker().run`ps --filter label=com.example.app=web` ``。

## 错误处理 {#error-handling}

Docker 失败会抛出 `DockerError`（包含 `container`、`operation` 和 `originalError`），或者在针对普通 `container` 的命令中抛出 `CommandError`——两者均继承自 `ExecutionError` 并带有 `kind` 属性，可供您直接分支判断，而无需解析错误消息：

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## 实现细节 {#implementation-details}

Docker 适配器分布在以下文件中实现：
- `packages/core/src/adapters/docker/index.ts` —— 主适配器实现，以及底层的 compose/build 辅助函数
- `packages/core/src/adapters/docker/docker-fluent-api/` —— 本页展示的流式 API（`ephemeral()`、`container()`、`build()`、`compose()`、`network()`、`volume()`、`swarm()`）
- `packages/core/src/adapters/docker/docker-api.ts` —— `DockerContainer`，内部使用的底层生命周期包装器

## 另请参阅 {#see-also}

- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 适配器](/zh/docs/core/execution-engine/adapters/k8s-adapter)
- [流式处理](/zh/docs/core/execution-engine/features/streaming)
