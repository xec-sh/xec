---
sidebar_position: 1
sidebar_label: "概覽"
title: "@xec-sh/ops — DevOps 維運函式庫"
description: "以函式庫形式提供部署、管線、工作流程、健康檢查與探索功能"
slug: "/zh-tw/docs/ops"
locale: "zh-tw"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

您可以在 Node.js 程式中直接使用 Ops，或在 [Xec 專案命令](../guides/automation/workflow-design.md)中匯入相同的函式。將專案輸入保留在呼叫端，並在多個儲存庫之間共用實作。

## 安裝 {#installation}

為 pnpm 12 設定[專案套件庫](../introduction/installation.md#project-installation)。

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## 模組 {#modules}

| 模組 | 用途 | 進入點 |
|--------|---------|-----------|
| [Deploy](./deploy) | 具備部署策略與回滾機制的部署器 | `Deployer` |
| [Pipeline](./pipeline) | 支援矩陣建置的 CI/CD 管線 | `Pipeline` |
| [Workflow](./workflow) | 以 DAG 為基礎的任務編排 | `Workflow` |
| [Health](./health) | HTTP/TCP/命令健康檢查 | `HealthChecker` |
| [Discovery](./discovery) | Docker/K8s/SSH 基礎設施探索 | `Discovery` |
| [Release](./release) | 準備不可變套件並核對發布狀態 | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | 依據路由契約檢查已建置的網站 | `@xec-sh/ops/site` |
| [Dependency audit](#design-principles) | 針對 OSV 檢查每份 pnpm lockfile 文件 | `@xec-sh/ops/audit` |
| [Retry](./retry) | 具備退避機制的重試原則 | `RetryPolicy` |
| [Config](./config) | 組態管理 | `ConfigurationManager` |
| [Secrets](./secrets) | 加密機密儲存 | `SecretManager` |

## 快速範例 {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

對於遠端操作，請明確繫結 SSH、Docker 或 Kubernetes 執行器。部署目標名稱僅為標籤，並不會將本機執行器轉變為遠端連線。請參閱[部署目標繫結](./deploy.md)。

## 重用專案操作 {#design-principles}

若為固定順序的操作，請使用[任務](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)。當多個儲存庫需要相同的驗證邏輯時，請從專案命令呼叫其公開 API。例如，下列線上檢查會從工作目錄讀取已提交的 pnpm lockfile。

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

此稽核涵蓋套件管理器與平台專用套件，即使目前機器並未安裝它們亦然。它會將套件名稱與版本傳送至 OSV，請確認私有套件名稱是否允許這麼做。若發現弱點、回應不完整或發生網路錯誤，該操作便會拒絕（reject）。在 Xec 工作目錄中，`pnpm exec xec verify --audit` 即執行此檢查。

[網站範例](../guides/automation/workflow-design.md)會離線檢查產生的 HTML。針對 pnpm 工作區發布，請使用 `@xec-sh/cli/release` 中的 [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) 宣告一次工作流程與封存原則。其實作採用相同的 Ops 發布 API。

## 共用的本機建置快取 {#shared-local-build-caches}

`withKernelFileLock` 可序列化使用相同本機鎖定檔的程序。它透過 `lockf` 支援 macOS，並透過 `flock` 支援 Linux。其他平台則會收到明確的錯誤。

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

父目錄必須屬於目前使用者且具備私密權限。符號連結、硬連結鎖定檔以及可供其他使用者寫入的檔案都會被拒絕。取得鎖定的逾時時間以秒為單位傳入；傳入零代表立即嘗試。

開啟的檔案描述子會持續持有鎖定，直到回呼函式結算（settle）為止。若程序終止，作業系統核心會自動釋放鎖定。請在操作之間將鎖定檔保留在原地，讓所有參與程序取得相同的 inode。回呼函式的結果與失敗皆會傳遞給呼叫端。

## 指令碼工具函式 {#script-utilities}

Xec 指令碼會接收與 `@xec-sh/ops` 公開介面相同的工具函式。

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

自 0.12.0 起，`which` 改為非同步。它使用共用的執行引擎，僅在確認不存在時才回傳 `null`；執行與傳輸失敗則會向上傳遞。`ps` 同樣會將命令與剖析失敗回報給呼叫端。

`parseArgs` 會在 `_` 中保留位置引數、包含 `=` 的值、負數值以及 `--` 之後的引數。其字典物件沒有物件原型（object prototype），且 `_` 選項名稱保留給位置引數使用。若需要具宣告的選項結構描述與短選項群組，請使用 Node 的 `util.parseArgs`。
