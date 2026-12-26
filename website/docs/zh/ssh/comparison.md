---
title: "与 ssh2 的对比"
description: "基于事实对比 @xec-sh/ssh 与 ssh2 1.17.0，涵盖安全修复、API 变更与刻意保留的设计边界。"
slug: "/zh/docs/ssh/comparison"
locale: "zh"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# 与 ssh2 的对比 {#compared-with-ssh2}

`@xec-sh/ssh` 的私有线协议实现源自 [ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0)。它将该协议谱系与此前在 Xec Core 内部维护的连接、信任、流式传输和所有权机制结合在一起。高层客户端同样保留了其 [node-ssh 谱系](https://github.com/steelbrain/node-ssh) 的 MIT 许可署名。

以下对比针对上述固定的上游版本与 Xec 正在开发中的 0.13.0 源码。它并不意味着上游项目已停止维护、不代表上游后续每次提交都存在相同缺陷，也不表示 Xec 是一个直接即插即用的替代品。[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json) 记录了源码与经过审查的补丁谱系；上游声明仍保留在包内。

## 架构差异 {#architectural-differences}

| 关注点 | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| 覆盖范围 | 客户端、服务端与辅助代理 | 客户端连接、通道、SFTP、连接池与端口转发 |
| 公开 API | 基于事件/回调的传输 API；外部维护的 TypeScript 声明 | ESM、自有 TypeScript 契约、Promise 操作与类型化流 |
| 主机信任 | 由调用方自行提供验证策略 | 默认采用严格的 `known_hosts`；支持显式指纹锁定（pin）或自定义验证器 |
| 连接管理 | 由调用方自行管理复用与退役 | 租约机制、容量预留、实时信任状态与密钥身份识别 |
| 远程副作用 | 由应用自行解释传输事件 | 显式报告未知结果；禁止自动重放命令 |
| 加密分发 | 可选的原生绑定与 JavaScript 路径 | 运行时加密能力；自有 OpenSSH 密钥派生；无需原生插件或安装时编译 |
| 算法支持 | 包含兼容性算法与压缩 | 基于能力检查的收窄策略；请参阅[协商机制](./security.md#negotiation) |
| 集成方式 | 使用方需自行构建所有权管理层 | Core 将 SSH 底层机制委托给同一独立包 |

上游本身已经提供了真正的 SSH 多路复用、PTY、SFTP、端口转发和背压控制。这些能力是继承并适配而来的，并非本分支的发明。真正的变化在于它们的所有权归属、受支持策略、公开契约以及验证标准。请参阅上游的 [API 文档](https://github.com/mscdex/ssh2/tree/v1.17.0#api)和[加密实现](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js)。

## 具体修复与检查项 {#concrete-fixes-and-checks}

下列场景均有专门的回归验证基准。上游 issue 报告仅作为背景参考；通过检查的前提是实际运行候选实现的对应代码。

| 边界 | 解决的故障问题 | 要求的行为 |
| --- | --- | --- |
| 通道开启 | 零包大小可能阻碍发送进度（[1504](https://github.com/mscdex/ssh2/issues/1504)） | 拒绝对端传入的无效通道参数 |
| 接收信用窗口 | 超额数据可能使窗口变为负值（[1505](https://github.com/mscdex/ssh2/issues/1505)） | 在投递前拒绝超额字节；保留有效信用额度 |
| 发送信用窗口 | 窗口调整可能溢出协议范围 | 拒绝溢出；不得虚增可用信用额度 |
| 挂起写入 | 关闭通道可能导致排队中的写入器悬而未决（[1509](https://github.com/mscdex/ssh2/pull/1509)） | 在终止关闭时结算所有已持有的写入操作 |
| 数据包加密 | 嵌套写入可能复用可变的 nonce 状态（[1523](https://github.com/mscdex/ssh2/pull/1523)） | 在执行回调前预留 nonce/计数器状态 |
| SFTP 关闭 | 服务端发起关闭时可能缺少确认回复（[1522](https://github.com/mscdex/ssh2/issues/1522)） | 回复一次确认并结算所有待处理操作 |
| SFTP 流 | 待处理的 OPEN/CLOSE 与取消操作可能使句柄悬而未决 | 保留确认机制与清理所有权 |
| 主机信任 | 缓存的信任决策、已吊销条目以及首次使用竞态条件 | 感知当前吊销状态；串行化并确认首次使用写入 |
| 主机模式匹配 | 回溯正则表达式可能独占 CPU | 受限的通配符匹配 |
| 密钥解码 | 外观类似 PEM 的文本可能被误认为有效密钥 | 解码并验证实际的密钥材料 |
| Agent 签名 | 超大帧或返回算法不匹配 | 限制输入规模并校验签名契约 |
| 任务派发 | 丢失的完成响应可能被误判为安全失败 | 上报未知结果并禁止盲目重放 |

并非表格中的所有行都是上游缺陷。主机信任、连接租约、密钥文件访问以及结果分类同样修正或整合了 Xec 此前封装层中的问题。在评估来源归属与影响范围时，这一区分至关重要。

## 刻意进行的兼容性变更 {#intentional-compatibility-changes}

本包不提供公开的 `Server`、`HTTPAgent`、`HTTPSAgent`、Pageant 桥接或 Cygwin 桥接。它也不再保留旧版 Node 兼容分支、PuTTY PPK、SHA1 签名、DSA、CBC/RC4 或压缩功能。同时不对外提供进入底层线协议引擎的公开导入路径。

部分上游私有协议文件仍保留为 JavaScript；公开 API 声明则完全以 TypeScript 维护。本包并非宣称对全部源码进行了彻底的 TypeScript 重写。它没有任何外部 npm 运行时依赖。原生的 IEEE-P1363 签名移除了 ASN.1 依赖；精简且保留署名的 OpenSSH bcrypt 实现使用原生 SHA512 替代了 TweetNaCl。继承而来的源码均在许可证和来源文件中明确记录。

若服务端要求使用已被移除的算法，协商将会失败。请修复该服务端的策略配置，或选用其他经过明确批准的客户端；本包不会提供静默的兼容性回退。

## 迁移现有应用 {#migrating-an-application}

| 原有用法 | 当前 API |
| --- | --- |
| `new ssh2.Client()` 与 `ready` 回调 | `await new SSHClient().connect(config)` |
| 来自 `@xec-sh/core/ssh` 的 Xec `NodeSSH` | 来自 `@xec-sh/ssh` 的 `SSHClient` |
| `execCommand(command)` | `exec(command, options)` |
| 底层 `cwd` 或 argv 字符串拼接 | Core `$.ssh(target).cd(path)` 与标签模板字符串 |
| 原始传输句柄 | 类型化的通道/子系统/端口转发方法 |
| 每个应用自行维护的连接映射表 | `SSHConnectionPool` 与显式租约 |
| 仅限根项目的 pnpm 补丁 | 自有源码与正常发布的 SSH 归档包 |
| 断连后直接推断成功 | 检查结果、核对远程状态后再作决定 |

自定义主机验证器接收原始密钥字节，并返回布尔值或 Promise。哈希算法选择与传输回调重载已被移除。请勿为了图省事而直接迁移 `hostVerifier: () => true`：请预先配置 known hosts，或提供经过独立验证的指纹锁定（pin）。

在没有可比实测数据的情况下，不作任何吞吐量或启动速度更优的断言。更少的所有权层级与无需原生安装编译属于结构性变化；实际延迟取决于运行时、服务端与具体工作负载。

## 验证边界 {#verification-boundaries}

源码中包含原生加密/密钥/Agent/协议测试、独立的 ssh2 服务端夹具、连接与取消回归测试，以及已打包消费者（packed-consumer）验证门禁。后者必须安装即将发布的精确 Core 与 SSH 归档包，而不能重新打包未经验证的变体。

运行时互操作性检查与源码测试不能替代 Linux/Windows CI 或已安装产物的验收测试。一次通过的发布门禁仅验证该次发布的精确字节内容与测试场景，并不覆盖所有可能出现的对端实现或生产环境集群。

## 另请参阅 {#see-also}

- [SSH 库概览](./overview.md)
- [信任与加密](./security.md)
- [通道与文件](./channels-and-files.md)
- [已验证的发布](../ops/release.md)
