---
title: "扩展 Xec"
description: "无需插件系统即可组合与扩展执行引擎"
slug: "/zh/docs/core/execution-engine/api/extensions"
locale: "zh"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# 扩展 Xec {#extending-xec}

Xec 没有插件系统，这是刻意为之的设计。`$` 是一个函数，而 `$.with()` 会返回另一个 `$`，因此你在 TypeScript 中日常用来组合函数与对象的方式，就是扩展 Xec 的方式。无需注册任何内容，你构建的扩展也不会因插件契约的变更而失效。

本页介绍现有的四种扩展点：已配置引擎、包装器、事件以及进程级配置。

## 已配置引擎 {#configured-engines}

`$.with(config)` 会返回一个携带你的设置的新引擎。原始引擎保持不变，因此预设（preset）本身就是一个可以导出和共享的值。

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

预设之间可以相互组合，因为 `.with()` 的返回值同样具有 `.with()` 方法：

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

同一调用也可用于选择目标，预设正是通过这种方式适配特定环境的：

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## 包装器 {#wrappers}

如果需要添加行为而非配置，可以包装 `$`。它是一个普通函数，因此包装器也只是一个普通函数。

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

对于非单条命令粒度的逻辑——例如部署步骤、健康检查或发布流程——请编写一个接收引擎作为参数的普通异步函数。这样它就能在任何环境中运行，而无需关心传入的究竟是哪一种环境：

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

这种“接收引擎、返回结果”的签名就是全部的扩展模型，也是为某个环境编写的步骤能够原封不动地运行在另一环境中的原因。

## 事件 {#events}

引擎会为命令、连接、文件传输和缓存发出事件。你可以利用它们实现日志记录、指标采集和审计追踪。

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

敏感值会在事件发出前被脱敏掩码，因此将事件写入日志的监听器不会泄露命令中出现过的密码。

### 事件名称 {#event-names}

| 分组 | 事件 |
|---|---|
| 命令 | `command:start`、`command:complete`、`command:error`、`command:retry` |
| SSH | `ssh:connect`、`ssh:disconnect`、`ssh:execute`、`ssh:reconnect`、`ssh:key-validated`、`ssh:pool-metrics`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed` |
| Docker | `docker:run`、`docker:exec` |
| 文件 | `file:read`、`file:write`、`file:delete`、`transfer:start`、`transfer:complete`、`transfer:error` |
| 连接 | `connection:open`、`connection:close` |
| 缓存 | `cache:hit`、`cache:miss`、`cache:set`、`cache:evict` |
| 重试 | `retry:attempt`、`retry:success`、`retry:failed` |
| 临时文件 | `temp:create`、`temp:cleanup` |

### 模式与过滤器 {#patterns-and-filters}

`onFiltered` 支持使用 `*` 通配符，以及一个可选的谓词函数用于决定是否触发监听器。

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

监听器针对每个事件都具备强类型约束，因此 `command:complete` 上的 `event.duration` 与 `ssh:connect` 上的 `event.host` 都会在编译期接受类型检查。

## 进程级配置 {#process-wide-configuration}

`configure()` 用于为默认 `$` 设置全局默认值。请在启动时调用一次。

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

请尽可能优先使用 `$.with()`。`configure()` 会修改全局状态，因此适用于程序自身的入口点，而不适合用于库代码中。

如果只想在程序的部分作用域内而非整个进程中修改配置，请使用 `within()`，它即使在并发任务之间也能将变更严格限定在自身作用域内：

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## 自定义适配器 {#custom-adapters}

虽然存在 `$.registerAdapter(name, adapter)`，但 `BaseAdapter` 并非公共 API 的一部分，因此目前无法在包外部编写适配器。如果你希望 Xec 支持某个尚未覆盖的环境，请提交 issue，而不是绕过这一限制——新增执行环境属于对核心契约的变更，应当作为核心变更进行评审。

若需立即运行 Xec 尚无适配器的工具，可以按照[包装器](#wrappers)一节中的方式，将该工具自身的 CLI 包装在一个接收引擎的函数中。这既能保持调用方接口统一，又不会将其伪装成原生环境。
