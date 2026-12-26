---
title: "错误码"
description: "用于标识各类失败原因的稳定错误码"
slug: "/zh/docs/commands/error-codes"
locale: "zh"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# 错误码 {#error-codes}

每次失败都会携带一个 `code`。它是脚本或 AI 代理应当用来匹配判断的部分：错误消息是写给人看的，未来可能会调整措辞；而错误码则是稳定契约。

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

错误文档会输出到 **stderr**，而发生失败时 stdout 保持为空，因此将 stdout 重定向到文件的调用方永远不会在输出文件中混入半截诊断信息。

## 为何使用单词而非数字编号 {#why-words-and-not-numbers}

`XE0417` 这样的编号需要你在另一个窗口打开本页才能明白含义，而 `CONNECTION_FAILED` 一目了然。错误码被直接阅读的频率远高于查表检索，将可读的错误码改成数字只会破坏所有已写好的匹配逻辑，却没有任何收益。

系统错误码——如 `ENOENT`、`EACCES`、`ECONNREFUSED`、`ETIMEDOUT`——会原样透传而不做转译。它们本身就是所有运维人员和编程语言早已熟知的通用词汇。

## 错误码列表 {#the-codes}

| 错误码 | 含义 |
|---|---|
| `USER_ERROR` | 命令被要求执行其无法完成的操作；错误消息已说明全部情况。 |
| `VALIDATION_ERROR` | 选项或参数的格式不符合命令要求。 |
| `CONFIG_ERROR` | 项目配置缺失、不可读，或描述了无法成立的设定。 |
| `RESOURCE_NOT_FOUND` | 指定的目标、任务或文件不存在。 |
| `COMMAND_FAILED` | 命令在目标上执行并以非零状态退出。 |
| `TIMEOUT_ERROR` | 命令在超时时间耗尽时仍在运行。 |
| `MAX_BUFFER_EXCEEDED` | 命令产生的输出超出了缓冲区限制；请改用流式处理。 |
| `OPERATION_FAILED` | 本工具自身执行的操作（如复制、传输）未能完成。 |
| `CONNECTION_FAILED` | 无法连接目标，或连接被目标拒绝。 |
| `ADAPTER_ERROR` | 对应类型目标的适配器无法执行该请求。 |
| `DOCKER_ERROR` | Docker 拒绝了该操作，或无法连接到守护进程。 |
| `KUBERNETES_ERROR` | 集群拒绝了该操作，或 kubectl 无法连接到集群。 |
| `NETWORK_ERROR` | 网络操作失败，且适配器无法将其归类为更具体的原因。 |
| `CONTEXT_ERROR` | 目标指定的集群上下文或 kubeconfig 不存在。 |
| `TASK_ERROR` | 已配置的任务失败，或其定义方式导致无法运行。 |
| `RECIPE_ERROR` | 配方（recipe）失败，或其定义方式导致无法运行。 |
| `MODULE_ERROR` | 脚本或模块无法加载。 |
| `FILESYSTEM_ERROR` | 文件操作失败，且没有更具体的错误码适用。 |
| `SECRET_NOT_FOUND` | 该名称下未存储任何密钥。 |
| `GET_ERROR` | 密钥存在，但无法从存储中读取。 |
| `SET_ERROR` | 无法将密钥写入存储。 |
| `DELETE_ERROR` | 无法从存储中移除密钥。 |
| `LIST_ERROR` | 无法枚举存储中的密钥。 |
| `DECRYPTION_FAILED` | 找到了记录但无法解密；口令或运行机器不匹配。 |
| `STORAGE_ACCESS_ERROR` | 密钥存储目录无法读取或写入。 |
| `GIT_OPERATION_FAILED` | Git 密钥提供程序未能完成 Git 操作。 |
| `TEAM_MEMBER_NOT_FOUND` | 该名称下未注册任何团队成员。 |
| `UNKNOWN_ERROR` | 失败未被识别；错误消息以及开启 --verbose 后的堆栈就是全部可用信息。 |

## 退出码 {#exit-codes}

错误码标识*什么*失败了；退出状态仅表明是否发生了失败。两者是有意分开的——Shell 可以根据退出状态采取行动，而程序可以根据错误码精确判断。

- `0`：成功。
- 当操作暴露子命令的失败时（包括单目标 `on`/`in` 执行），会保留子命令的有效非零退出状态。
- 带类型的 Ops 错误映射到 `2`–`9`；文件系统类系统错误映射到 `10`–`13`。
- `130` / `143`：在完成清理后因 `SIGINT` / `SIGTERM` 取消而退出。
- `1`：其他未分类的失败。

请参阅[完整映射](cli-reference.md#exit-codes)。错误标识符与进程退出码是两套独立的契约；例如 `KUBERNETES_ERROR` 本身并不是一个数字状态码。

## 新增错误码 {#adding-a-code}

错误码是一项长期契约，因此该列表是受测试锁定的：如果某个错误码被移除、两个错误码描述了相同的含义，或者源码中抛出了目录中未记载的错误码，`error-codes.test.ts` 都会失败。调用方能够看到的每一个错误码，都可能成为其依赖的匹配条件。
