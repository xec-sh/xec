---
sidebar_position: 2
sidebar_label: "什么是 Xec？"
title: "什么是 Xec？"
description: "用于命令执行、项目 CLI 和运维工作流的 TypeScript 工具集"
slug: "/zh/docs/introduction/what-is-xec"
locale: "zh"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# 什么是 Xec？ {#what-is-xec}

Xec 是一个面向应用程序周边工作的 TypeScript 工具集，涵盖脚本、项目命令、终端界面、编排以及发布流程。其核心库通过统一 API 在本地、SSH、Docker 容器和 Kubernetes Pod 中执行命令。

## 它解决的问题 {#the-problem-xec-solves}

一个运维工作流往往最初只是几条命令。随着时间推移，它会逐渐演化出参数、多目标、输出解析、状态检查与恢复逻辑。分别维护零散的 Shell 片段、SSH 客户端和 CI 实现，会导致行为难以审查和复用。

Xec 让工作流直接保存在常规代码中，并为其提供公开的项目接口。同一个函数既能服务于命令行操作，也能被自动化调用方使用，且具备明确的执行目标和结果，而非仅限代理内部使用的过程。

## 按项目需要按需使用 {#the-xec-solution}

| 层级 | 职责 |
| --- | --- |
| 核心库（Core） | 构建并执行命令；暴露输出与失败信息。 |
| CLI 脚本 | 无需单独的脚本编译步骤即可运行 TypeScript 自动化脚本。 |
| 配置与任务 | 为环境和可重复的项目操作命名。 |
| 动态命令 | 提供参数、帮助信息以及操作者决策交互。 |
| Ops | 组合流水线、工作流、部署以及发布操作。 |
| Kit | 提供一致的终端 UI。 |

纯本地仓库同样可以从 Xec 的任务接口和 TypeScript 脚本中受益，多远程目标并不是前置条件。反之，应用程序也可以单独使用 Core，而无需采用 Xec 的配置或 CLI。

## 共享 API 保证了什么——以及没有保证什么 {#core-concepts}

标签化命令模板会对插值参数针对所选 Shell 进行转义。执行结果会暴露退出状态和捕获的输出。目标适配器将本地、SSH、Docker 和 Kubernetes 的执行统一在同一套接口之后。

目标环境本身仍决定着可用的工具、Shell 语法、路径和访问权限。类型检查并不能为基础设施变更提供授权。仅凭退出码也无法证明应用已经就绪或具备可恢复性。从 YAML 加载的 Shell 字符串属于受信任的可执行文本，而非标签化模板 API。

## 其他工具的适用边界 {#when-should-you-use-xec}

使用 Xec 去编排那些各自掌管状态的工具：由包构建工具负责构建图，由基础设施编排系统负责期望的基础设施状态，由如 Omnitron 之类的服务管理器负责长期运行的进程。Xec 的任务运行器并非持久化分布式调度器或应用进程监控器（supervisor）。

[适用场景指南](./when-to-use.md)说明了各个层级分别适合哪些场景。[快速入门](./quick-start.md)则从本地脚本与完整任务配置入手，不预设任何生产基础设施。

## 另请参阅 {#see-also}

- [快速入门](./quick-start.md)。
- [核心概念](./core-concepts.md)。
- [包生态系统](./ecosystem.md)。
- [设计项目工作流](../guides/automation/workflow-design.md)。
