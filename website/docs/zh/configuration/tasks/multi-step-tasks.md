---
title: "多步骤任务"
description: "通过可预测的顺序、受控并发、显式清理与失败结果编排任务"
slug: "/zh/docs/configuration/tasks/multi-step-tasks"
locale: "zh"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# 多步骤任务 {#multi-step-tasks}

流水线（Pipeline）负责协调属于同一操作的多个命令。它可以在失败后停止排队中的工作，并运行显式清理，但并不提供持久化事务、自动服务回滚或精确一次（exactly-once）交付。

下文所述的修正后执行契约自 **Xec 0.13.0** 起生效。已发布的 0.12.0 版本会丢失部分继承的默认值，并可能在快速失败（fail-fast）后跳过 `alwaysRun`；参见[版本边界](./overview.md#version-boundary)。

## 基本多步骤结构 {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

步骤默认按顺序执行。只有在前一个命令完成后，下一个命令才会启动。`timeout` 应用于每个单独的命令，而非整个流水线。

## 步骤类型 {#step-types}

每个步骤从 `command`、`task` 或 `script` 中严格择一：

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

报告文件是由项目自有的脚本。嵌套任务会先继承参数，再为缺失的值应用自身的默认值。缺少必填参数、存在循环引用以及嵌套深度超过十层任务都会显式报错。脚本参数是以字符串形式通过 Xec 的脚本上下文传入的；嵌套任务接收的是参数（parameters），而非 `args`。

## 执行作用域 {#execution-scope}

外层任务的目标、环境变量、工作目录和命令超时时间会自动传递到步骤及嵌套任务中。`step.target` 可为该步骤选择不同的目标；`step.env` 会覆盖任务环境变量，而调用方环境变量拥有最高优先级。步骤不能单独定义自己的 `workdir` 或 `timeout`。继承自调用方的选项优先级同样高于嵌套任务的默认值。当需要独立作用域时，请使用单独的顶层任务或显式的 TypeScript 执行句柄。

`step.targets` 支持有界命令扇出（fan-out），但不能与单个目标、脚本/嵌套任务步骤或对象形式的恢复处理程序组合使用。当恢复逻辑依赖具体失败的机器时，请组合独立的单目标任务。

## 条件执行 {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

条件可以是布尔值、数字或表达式字符串；数字 0 视为 false。条件为 false 时会将该步骤记录为已跳过。格式错误的表达式或未解析的值属于错误，而非成功的跳过。条件通过配置表达式求值器进行求值，不会执行任意 JavaScript 或 shell 命令。

## 注册输出 {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` 会将去除首尾空白后的 stdout 存入 `vars`，供后续顺序步骤使用。它不是 JSON 解析器，也不是持久化产物。空输出同样可以被注册。失败或被跳过的步骤不会提供新值。即使存储的文本中包含 `${cmd:...}`，它也仍作为普通数据保留。并行步骤无法注册彼此依赖的输出。

## 失败与清理 {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

项目必须提供 `report` 和 `fixture:release`。清理操作只能处理归属于本次操作的资源，并且即使在初始化未完成的情况下也必须能安全执行。

| 设置 | 效果 |
| --- | --- |
| `failFast: true`（默认） | 在发生未处理的失败后停止启动普通步骤 |
| `failFast: false` | 在保留失败记录的同时继续执行普通步骤 |
| `onFailure: continue` 或 `ignore` | 显式接受该失败步骤以便流水线继续执行并计入整体成功；该步骤在结果中仍标记为失败 |
| `onFailure: abort` | 即使禁用了 fail-fast，也停止排队中的普通步骤 |
| `onSuccess: abort` | 在该成功步骤完成后结束普通工作 |
| `alwaysRun: true` | 即使普通工作已停止，也运行该步骤 |

条件求值错误无法被错误处理程序当作条件成功而接受。清理失败同样会导致流水线失败。结果会保持源码中的顺序，并带有稳定的索引与跳过原因，因此重复的显示名称不会改变失败分类。

## 重试与恢复 {#retry-and-recovery}

对象形式的 `onFailure` 可以为**单个目标上的单个命令**指定 `retry` 和 `delay`。只有确认的非零命令退出才会被重试。超时、传输被取消或未知结果不会盲目重复执行。任务作者仍需确保重复执行已完成的失败命令是安全的。

重试次数耗尽后，`onFailure.command` 或 `onFailure.task` 可以执行显式恢复动作。二者择一。其结果会单独记录在 `recovery` 中；即使清理成功，也不会将原本失败的动作转换为成功。如果恢复动作也失败了，两个错误都会被保留。

对于部署操作，请先检查实际操作状态再决定是否重试。当需要状态或回滚契约时，请使用 [Pipeline API](../../ops/pipeline.md) 或系统原生的部署管理方；仅靠 YAML 调度无法提供该契约。

## 并行执行 {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

仅对相互独立的操作使用并行执行。默认并行上限为 8。快速失败会停止排队中的步骤，但会等待已经启动的步骤完成。`alwaysRun` 步骤会在所有已启动的普通工作结束后形成一个有序的清理阶段，避免清理动作与仍在运行的任务产生竞态。

进程内脚本（in-process script）无法在并行流水线中运行，包括通过嵌套任务调用的情况。单个 Promise 无法隔离其对进程或全局状态的影响。请改用命令步骤来启动隔离的程序进程，或让 TypeScript 程序显式管理并发。

## 另请参阅 {#see-also}

- [任务契约与发布边界](./overview.md)
- [命令与脚本任务](./simple-tasks.md)
- [参数与配置](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
