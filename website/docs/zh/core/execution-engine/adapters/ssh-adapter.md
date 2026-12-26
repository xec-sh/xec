---
title: "SSH 适配器"
description: "Xec SSH API、所有权规则以及完整使用指南链接。"
slug: "/zh/docs/core/execution-engine/adapters/ssh-adapter"
locale: "zh"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH 适配器 {#ssh-adapter}

使用 SSH 目标来执行命令、传输文件以及建立隧道。适配器负责命令组合、输出交付和执行结果；@xec-sh/ssh 则负责主机信任、连接池以及通道生命周期。已发布的 0.13.0 版本边界已将重复的底层机制从 Core 中移除。

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | 所有权与结果 |
| --- | --- |
| `$.ssh(target)` | 可调用的目标上下文；链式配置方法会保留目标与 SSH 辅助能力。 |
| `uploadFile`、`downloadFile` | 支持取消、非活动超时限制以及保留连接池租约的 SFTP 传输。 |
| `uploadDirectory`、`downloadDirectory` | 有界并发目录复制，包含隐藏文件和空目录；传输不完整时会拒绝。 |
| `tunnel`、`reverseTunnel` | 显式目标、关闭确认、`closed` Promise 以及保留的连接租约。 |
| 来自 `@xec-sh/ssh` 的 `SSHClient` | 高级客户端，用于直接操作通道、SFTP、自定义认证、子系统和端口转发。 |
| `SSHAgent`、`SSHChannel`、`SFTPClient` | 公共 Xec 契约接口；不引入额外的传输层类型依赖。 |

被中断的命令可能会产生未知结果（unknown outcome）。Xec 会报告该状态，并且不会自动重放该命令。文件传输中断可能会在目标端留下部分写入的文件。在设计恢复逻辑之前，请参阅[可靠性与所有权](../../../targets/ssh/reliability.md)。

- [目标概览](../../../targets/ssh/overview.md)：命令执行、文件操作与事件。
- [连接配置](../../../targets/ssh/connection-config.md)：连接池生命周期与超时设置。
- [认证](../../../targets/ssh/authentication.md)：密钥、代理与主机校验。
- [交互式 Shell](../../../targets/ssh/interactive-shell.md)：PTY、窗口大小调整与取消控制。
- [隧道](../../../targets/ssh/tunneling.md)：本地转发与反向转发。
- [批量操作](../../../targets/ssh/batch-operations.md)：多目标与并发控制。
- [Sudo 安全](../../../targets/ssh/sudo-security.md)：权限提升与凭据传递。
