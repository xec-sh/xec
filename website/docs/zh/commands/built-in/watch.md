---
title: "watch"
description: "监听限定目录并在变更时运行命令、任务或脚本"
slug: "/zh/docs/commands/built-in/watch"
locale: "zh"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

监听本地、SSH、Docker 或 Kubernetes 目标上的文件，并在观察到变更时运行操作。当生成文件和依赖目录与触发无关时，请使用范围较小的源码目录，而不要监听整个检出目录。

## 语法 {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## 参数 {#arguments}

- `<target>`：`local`、`hosts.name`、`containers.name` 或 `pods.name`。
- `[paths...]`：要监听的目录；默认为当前目录。

## 选项 {#options}

| 选项 | 含义 |
| --- | --- |
| `--command <command>` | 在选定目标上执行 shell 命令。 |
| `--task <task>` | 运行已配置的 Xec 任务。 |
| `--script <script>` | 通过 Xec 执行 JavaScript 或 TypeScript 脚本。 |
| `--pattern <pattern>` | 包含文件名（basename）匹配模式；可重复指定。 |
| `--exclude <pattern>` | 排除路径；具体语义取决于下方说明的目标类型。 |
| `-d, --debounce <ms>` | 在连续变更后延迟触发操作；默认为 `300`。 |
| `--initial` | 监听器就绪后立即运行一次。 |
| `--poll` | 对**本地**目标使用文件系统轮询。 |
| `--interval <ms>` | 本地轮询间隔或远程回退间隔；默认为 `1000`。 |
| `-p, --profile <profile>` | 选择配置 Profile。 |
| `-i, --interactive` | 通过交互提示选择目标、路径和操作。 |
| `-c, --config <path>` | 选择配置文件。 |
| `--dry-run` | 打印选定的目标、路径和操作，而不实际启动监听。 |
| `--quiet`、`--verbose` | 控制诊断输出。 |

必须提供一项操作：`--command`、`--task` 或 `--script`。

## 示例 {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## 模式语法 {#pattern-syntax}

`--pattern` 匹配的是**文件名（basename）**，而非完整相对路径。请使用简单的 `*` 和 `?` 模式，例如 `*.ts` 或 `config?.json`。需要匹配多种文件类型时请重复传入该选项。大括号展开和递归路径 glob 不属于受支持的匹配器契约。

在当前源码中，文件名模式里除 `*` 和 `?` 以外的所有标点符号都按字面匹配。例如，`*.ts` 会匹配 `report.ts`，但会跳过 `reports`。

诸如 `src/**/*.ts` 的本地位置参数会选择 `src` 作为监听根目录，并递归匹配其最后一段文件名模式。建议显式指定根目录并配合 `--pattern '*.ts'`，这样也能让扫描范围更加清晰。

## 排除模式 {#exclude-patterns}

对于本地监听，排除项为字面量路径片段。请使用 `node_modules`、`.git`、`dist` 或 `.test.`；`**/*.test.*` 不是本地排除 glob。

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

在远程目标上，排除项会传递给 `inotifywait --exclude`，其匹配器采用正则表达式。基于 stat 的远程回退模式不提供逐文件排除事件。

## 操作类型 {#action-types}

命令会在选定目标上运行。脚本使用 Xec 的脚本加载器，并在其上下文中注入选定目标与执行引擎。任务使用项目中配置的任务定义。操作失败时会报告错误并继续监听。

## 防抖 {#debouncing}

静默时间窗口内的变更会合并为一次调度操作。较长的间隔可以在连续保存多个文件时减少重复执行的工作量：

```bash
xec watch local src --task build --debounce 1000
```

防抖并非构建调度器：当前一次操作仍在运行时，后续变更仍可能启动新的操作。需要串行化或协调构建流程的工作流应通过 [Ops workflow API](../../ops/workflow.md) 自行掌控该策略。

## 轮询与原生监听器对比 {#polling-vs-native-watchers}

原生本地监听使用 Node 的 `fs.watch`，依赖操作系统的事件通知。当所在文件系统的通知机制不可靠时，请选择 `--poll`。轮询会每隔一定时间扫描选定根目录，并检查文件标识、大小和修改元数据；即使写入方保留了修改时间，它也能检测到原子替换操作。

轮询消耗的文件系统开销与所选文件数量成正比。它无法观察到在两次扫描之间完成创建并随即删除的变更。这两种模式均不是持久化的事件日志。

## 远程监听实现 {#remote-watching-implementation}

SSH、Docker 和 Kubernetes 目标通过目标的命令执行能力运行 `inotifywait`。当该工具不可用时，远程 shell 会回退为比较文件最大修改时间。`--interval` 会四舍五入为整秒，最小值为 1 秒。支持 GNU 和 BSD `stat`。

这种回退机制报告的是目录级别的变更，而非无损的文件增删序列；未改变最大修改时间的变更可能无法被检测到。`--poll` 选择的是本地 FileWatcher 后端，不会强制更改远程传输方式。当远程监听进程或连接失败时，不保证自动重连。

## 错误处理 {#error-handling}

本地监听器只有在所有根目录都接入成功后才会进入就绪状态。缺失或不可读的根目录会在输出就绪消息或执行初始操作之前失败。后续的监听器错误或意外关闭会导致前台命令失败并释放其监听资源。操作本身的失败则是独立的：它们会被记录日志，同时监听器会继续观察变更。

## 信号处理 {#signal-handling}

第一次收到 `SIGINT` 或 `SIGTERM` 时会取消命令，并等待其所拥有的操作和监听器清理完成。Xec 会报告清理耗时。第二次收到终止信号则会显式强制退出，这可能导致清理不完整。不存在 `SIGUSR1` 配置重载处理器。

## 退出码 {#exit-codes}

收到 `SIGINT` 后退出状态码为 `130`，收到 `SIGTERM` 后为 `143`。成功的空运行（dry run）返回 `0`；监听器初始化或运行时错误使用共享的 [CLI 退出码](../cli-reference.md#exit-codes)，包括路径缺失对应的 `10` 和权限拒绝对应的 `11`。

## 配置 {#configuration}

命令默认值归属于 `.xec/config.yaml` 中的 `commands.watch`：

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## 编程式监听 {#programmatic-watching}

共享监听器可从 `@xec-sh/loader/watch` 获取。其默认值与 CLI 不同：防抖为 `200` ms、仅限脚本扩展名，并排除了 `node_modules`、`.git`、`dist`、`coverage` 和 `.turbo`。将 `extensions: []` 设为数组空值可观察所有文件类型。`ignore` 包含字面量路径片段。

在当前源码中，原生监听器和轮询监听器都会针对每个选定的根目录，用相对于该目录的路径匹配这些片段。例如，显式指定 `dist/src` 为监听根目录时，默认过滤规则会将 `dist/src/index.ts` 纳入监听范围，同时仍会排除 `dist/src/dist/generated.ts`。

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

请在调用 `start()` 之前附加监听器。`ready` 表示所有选定根目录均已开始监听；`error` 会关闭监听器，而 `close` 用于报告该生命周期边界。事件对象包含绝对路径 `path` 以及相对于监听根目录的 `relativePath`。`persistent` 默认为 `true`；仅当后台监听器不应阻止进程退出时才设为 `false`。`close()` 是幂等的。对已启动的监听器再次启动不会创建重复订阅；已关闭的监听器无法重启。

调用方需自行负责任何初始构建。监听器不会合成初始文件变更事件，也不会串行化异步事件处理器。

## 相关命令 {#related-commands}

- [run](run.md)：执行脚本和任务。
- [on](on.md)：在 SSH 主机上执行命令。
- [in](in.md)：在容器或 Pod 中执行命令。
- [logs](logs.md)：查看目标日志。
