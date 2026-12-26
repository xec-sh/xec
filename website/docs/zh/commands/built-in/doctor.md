---
title: "doctor"
description: "检查 xec 运行所处的环境"
slug: "/zh/docs/commands/built-in/doctor"
locale: "zh"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

报告 `xec` 即将运行的机器及项目状态。

## 概要 {#synopsis}

```bash
xec doctor [options]
```

## 描述 {#description}

该命令报告的每一项检查，都曾导致过其他地方令人困惑的故障：未运行的 Docker 守护进程、版本过低而无法支持 `.ts` 任务类型剥离的 Node、不存在项目的目录、或即将被所在仓库提交的密钥存储。这些问题都会在实际使用时才报错，而且报错信息往往围绕着最先触发它的那个操作——例如超时、进程启动失败，或者远离真正原因的解析错误。

直接询问环境状态比从堆栈跟踪倒推问题更省事。对于无法直接查看机器状态的智能体而言，这也是在决定如何执行任务之前了解可用条件的唯一方式。

## 选项 {#options}

- `--deep` - 同时连接 Docker 守护进程并读取当前 Kubernetes 上下文。默认不启用，因为配置错误时这两项操作都可能挂起，而查找二进制文件并查询其版本则不会。
- `-o, --output <format>` - `text`（默认）、`json`、`yaml`、`csv`

## 示例 {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## 输出 {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

每项检查都带有**稳定 ID**——`runtime.node`、`tool.docker`、`project`、`secrets`——脚本应当匹配这些 ID。面向人类的名称可能会调整措辞。

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

报告本身就是结果，因此输出到 stdout；末尾的汇总统计与其他说明信息一同输出到 stderr。

输出中绝不会命名或打印任何密钥。粘贴到 Issue 前还需要脱敏的诊断信息算不上真正的诊断。

## 退出码 {#exit-codes}

- `0` - 没有检查失败。警告不会导致失败：它们描述的是并非总是必需的缺失项，因此缺少 `kubectl` 不会阻断在没有集群的机器上执行 `xec doctor && ./deploy.sh`。
- `1` - 至少有一项检查失败。

## 相关命令 {#related-commands}

- [new](new.md) - 创建 `doctor` 报告为缺失的项目
- [secrets](secrets.md) - `doctor` 会检查该存储是否已排除在 git 之外
