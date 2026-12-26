---
title: "CLI 参考"
description: "已安装命令的语法、选项作用域、环境变量以及失败契约"
slug: "/zh/docs/commands/cli-reference"
locale: "zh"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI 参考 {#cli-reference}

请使用项目锁定的 CLI，例如 `pnpm exec xec`。以下示例均基于该安装方式。内置命令名称和别名声明于 `apps/xec/src/utils/command-manifest.ts`；每个命令各自拥有其原生选项 Schema。

## 语法 {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

仅当没有已注册命令占用该名称时，才可使用任务简写形式（`xec check`）。`deploy`、`build` 和 `test` 属于项目自定义任务，而非内置工作流。使用前请先查看它们的帮助信息或项目中的任务定义。

## 全局选项 {#global-options}

| 选项 | 含义 |
| --- | --- |
| `-h, --help` | 显示根命令或所选命令的帮助信息 |
| `-V, --version` | 显示已安装的 CLI 版本 |
| `--cwd <path>` | 在发现与执行前设置工作目录 |
| `-v, --verbose` | 启用详细诊断输出 |
| `-q, --quiet` | 抑制 Xec 自身的非必要展示输出 |
| `--no-color` | 禁用彩色输出 |
| `-e, --eval <code>` | 在 Xec 脚本运行时中求值执行代码 |
| `--repl` | 打开交互式脚本运行时 |

### 选项作用域 {#output-control}

请将根选项放在命令词之前。短标志在具体命令内部可能具有不同含义：根选项 `-v` 表示 verbose（详细模式）；而 `logs -v` 表示反转其过滤条件。静默模式无法抑制项目代码自身输出的内容。

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

对于显式本地执行，`xec -- <executable> [arguments]` 会将每个参数按原始数据保留，不会重新解析空格、引号、美元符号和 shell 运算符。若确实需要 shell，请显式请求 shell，例如在 POSIX 上使用 `xec -- sh -c 'printf "%s\\n" hello | wc -l'`。当前源码在这种形式下会跳过项目命令/配置发现，也绝不会猜测主机、容器或 Pod。远程执行请使用 `on` 或 `in`。这些 argv 与发现机制的修正比 npm 0.12.0 版本更新。

## 命令选项 {#command-options}

请使用 `xec <command> --help` 及子命令帮助查看已安装版本的 Schema。`--config`、`--profile`、`--dry-run` 和 `--output` 并非根标志，是否支持以及其作用域归属于所选操作。

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 并发 {#parallel-execution}

`copy` 接受恰好两个端点，并且没有 `--timeout` 选项。`on` 默认按顺序执行，除非提供了 `--parallel`；其并发上限默认为 10。`copy` 在请求并行复制时使用上限 4。限制值表示并发工作数，并不保证线性加速。

### 脚本 {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### 任务参数 {#3-task-execution}

这些任务示例要求已声明带有 `message` 参数的 `hello` 任务。未知的脚本参数会被透传；而任务参数必须具名，并会根据任务定义进行校验。名为 `profile` 的任务参数并不是 Profile 选择器，选择任务配置请使用 `XEC_PROFILE`。

也可以直接调用 `.ts`、`.js` 或 `.mjs` 文件。脚本会在本地执行，上下文中提供 `args`、`argv`、`$` 以及文档化的脚本工具集。由其执行引擎决定 shell 命令在何处运行。TypeScript 转换由 Xec 加载器完成，无需额外引入 `tsx` 或 `ts-node` 引导。

### 动态命令 {#5-dynamic-commands}

项目可在 `.xec/commands/` 中定义自己的命令。其导出的注册函数会接收原生的 Commander program 实例。请在该 Schema 中编写校验和帮助信息，并在 action 中调用公开的 Core/Ops API。动态命令属于受信任的程序代码，甚至在模块加载期间也可能产生副作用；`--help` 或自定义的 `--dry-run` 标志并不是通用的沙箱。

## 配置优先级 {#configuration-precedence}

配置层级从低到高依次为：内置基线、全局文件、项目文件、额外的 `XEC_CONFIG` 文件、`XEC_*` 环境变量值、活动 Profile。随后由所属 CLI 命令应用显式命令行选项。任务参数属于独立的调用命名空间。

### CLI 与命令默认值 {#1-command-line-options}

当前源码直接从对应命令的真实 Schema 解析命令默认值：显式 CLI 值优先于配置，配置优先于解析器默认值。它会保留显式传入的 `false`、`0` 和空字符串，并拒绝未知键。这些修正尚未包含在 npm 0.12.0 中；在该版本上请显式传递关键参数值。参见[配置字段](../configuration/config-file.md#commands-section)。

## 环境变量 {#environment-variables}

| 变量 | 含义 |
| --- | --- |
| `XEC_HOME_DIR` | 使用指定目录作为全局配置目录，替代 `~/.xec` |
| `XEC_CONFIG` | 额外的配置文件，优先级高于项目文件 |
| `XEC_PROFILE` | 活动的配置 Profile |
| `XEC_COMMANDS_PATH` | 额外的动态命令目录 |
| `XEC_DEBUG` | 为相关子系统启用额外的诊断信息 |
| `XEC_NO_INTERACTIVE` | 禁用脚手架交互提示；非终端运行同样无法提示 |
| `NO_COLOR`、`FORCE_COLOR=0` | 标准的色彩控制开关 |

路径覆写会将名称转为小写，并将每个下划线替换为点号：`XEC_VARS_APP_NAME=web` 表示 `vars.app.name = 'web'`。值保持为字符串类型。并不存在名为 `XEC_TIMEOUT`、`XEC_PARALLEL`、`XEC_SHELL` 或 `XEC_VERBOSE` 的通用执行控制变量。请使用命令本身的真实选项或目标/任务设置。

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

以上赋值采用 POSIX shell 语法。在 Windows 上请使用调用方 shell 的语法设置进程环境变量；Xec 不会改写宿主 shell。

## 预览与机器输出 {#preview-and-machine-output}

受支持的空运行（dry run）必须明确指出在不执行实际效果的前提下已知的信息。当前源码会在空运行期间拒绝配置中的命令替换；脚本/eval 预览不会对程序求值，因此无法枚举其副作用。`new` 会显式拒绝不受支持的预览，而不会在带有 `--dry-run` 标志时悄悄写入文件。这些保护机制比 npm 0.12.0 版本更新。

仅在命令明确定义了结构化结果的场景下使用结构化输出。`xec config --output json validate` 会返回 `valid`、`errors` 和 `warnings`。不要把带颜色的文本解析为部署回执，也不要假设通用的输出标志会自动序列化项目脚本打印的全部内容。

### 工作区发布 {#workspace-release}

按照[在其他工作区中注册该命令](../ops/release.md#use-the-library-in-another-workspace)完成配置后，运行 `pnpm exec xec release --help`。每次调用请选择一项操作。

| 操作 | 确认后的效果 |
| --- | --- |
| `--list-packages` | 按依赖顺序打印公开包清单。无需版本号或确认。 |
| `--prepare` | 提交版本号变更、构建、校验归档包并创建本地标签。使用缓存依赖时可加 `--offline`。 |
| `--push` | 原子性推送配置的分支和精确标签。 |
| `--ship` 或 `--resume` | 要求配置的推送 CI 通过、协调仓库上传并验证 GitHub。仅发布到 Omnitron 时需加 `--managed-registry`。 |
| `--github-only` | 验证所有现有上传并恢复 GitHub 状态。仅此操作接受 `--workspace <path>`。 |

请提供不带前导 `v` 的精确版本号。使用 `--dry-run` 查看本地计划，使用 `--yes` 执行所选操作。该计划不会查询远程服务。在发布与恢复重试期间，请保持同一份[更新日志基线](../ops/release.md#changelog-and-release-notes)。

## 退出码 {#exit-codes}

共享错误处理器对已识别错误的映射如下。原生解析器错误、普通抛出的错误以及项目显式退出的状态码可能另有来源；仅凭状态码 `1` 并不能判定操作的远程结果。

| 状态码 | 含义 |
| --- | --- |
| 0 | 命令成功完成 |
| 1 | 通用或未分类失败 |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | `SIGINT` / `SIGTERM` 取消 |

已完成的子命令会保留其非零退出码，即使在静默模式下也是如此。对于成功的直接命令，stdout 和 stderr 会保留各自的流归属和空白字符；静默模式会抑制两个被捕获的流。失败命令使用 stderr 输出诊断信息。当前源码会包含每个被捕获流经过脱敏后的预览（上限 16 KiB），并显式标注是否截断。JSON/YAML 错误在可用时会保留 `exitCode`、`signal`、`stdout`、`stderr` 和 `outputTruncated`；调试模式不会在该文档周围附加额外文本。嵌套命令的原因链也使用相同的预览机制。这修复了 npm 0.12.0 中输出和状态缺失的问题。该大小限制仅适用于诊断展示，不影响 Core 结果捕获契约。

### 取消 {#cancellation}

当前源码会在收到第一个终止信号时中止所属执行作用域并等待其清理完成。操作自身的超时限制依然有效。第二个信号会强制退出并报告清理未完成。这种协调取消路径比已发布的 0.12.0 版本更新。

请优先从脚本返回或抛出异常，而不是调用 `process.exit()`，因为后者会绕过异步等待的清理过程。本地取消或传输丢失并不能证明远程变更已回滚。重试前请先核对目标状态。

## 故障排查 {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

将 `<command>` 替换为您正在诊断的命令。请对照项目 lockfile 核对已安装版本及其帮助信息。切勿仅仅为了排查命令解析问题而删除共享缓存或重启服务。

### 性能分析 {#performance-profiling}

提交延迟报告时，请记录命令、已安装版本、运行时、平台、冷/热缓存状态以及多次重复计时结果。对于 SSH 握手、模块编译或项目发现，不存在通用的毫秒级或内存上限保证。

## 另请参阅 {#see-also}

- [选择命令接口](./overview.md)
- [配置文件](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [自定义命令](./custom/creating-commands.md)
- [可移植脚本](../introduction/portable-scripts.md)
