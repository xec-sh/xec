---
title: "核心概念"
description: "了解命令、目標、執行結果與編排邊界"
slug: "/zh-tw/docs/introduction/core-concepts"
locale: "zh-tw"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# 核心概念 {#core-concepts}

四個核心概念串聯起 Xec 的各個層級：執行環境（execution context）選擇目標、命令描述工作內容、結果描述觀察到的輸出狀態，而工作流程則決定接下來的行動。

## 執行環境與命令 {#execution-engine}

來自 `@xec-sh/core` 的 `$` 是預設的執行環境。將其作為標籤樣板（tagged template）呼叫會回傳一個 `ProcessPromise`；`await` 它則會執行命令並產生執行結果。

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

安插進樣板的變數值會依選定的 shell 進行跳脫處理。請確保字面命令本身是受信任的。跳脫無法授權操作、驗證路徑，也無法阻止某個值被目標程式解讀為選項；在適當情況下，請使用目標程式的 `--` 分隔符。

像 `.cd()`、`.env()` 與 `.timeout()` 這類方法用於組態執行設定。它們不會在遠端機器上安裝工具或複製檔案。

## 目標與配接器 {#targets}

配接器（adapter）負責為單一環境實作命令執行：

| 目標 | 命令執行位置 | 先決條件 |
| --- | --- | --- |
| 本機（Local） | CLI / 應用程式主機 | 可執行檔與適當的本機權限 |
| SSH | 遠端主機 | 連線能力、憑證與主機金鑰驗證 |
| Docker | 現有或明確請求的暫時性容器內 | Docker 背景服務 / CLI 與容器或映像檔 |
| Kubernetes | Pod 內部 | `kubectl`、叢集 context 與 Pod 權限 |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH 在程式化 API 中使用 `username`。YAML 主機定義則使用 `user`。
Docker 容器名稱不是 Docker 主機，而 Kubernetes Pod 名稱也不是叢集 context。命令與檔案系統路徑皆歸屬於所選定的目標。

## 專案組態 {#configuration-system}

組態檔為目標與任務賦予穩定的專案名稱：

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

執行 `xec run runtime-version`，或在 POSIX shell 中以 `XEC_PROFILE=staging xec run runtime-version` 選擇設定檔（profile）。Profile 會合併組態；它們並非獨立的權限作用域。

執行預設值應放在 `targets.defaults` 下，而非頂層的 `defaults` 鍵。關於優先順序請參閱[組態參考手冊](../configuration/config-file.md)，關於已發佈執行器的限制請參閱[任務參考手冊](../configuration/tasks/overview.md)。

## 結果與錯誤 {#error-handling}

成功的命令會提供 `stdout`、`stderr`、`exitCode` 與 `ok`。命令在失敗時通常會拒絕（reject）Promise。若要檢查預期內的非零結束狀態：

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` 會回傳去除前後空白的 stdout；`.json()` 會將 stdout 解析為 JSON。當空白字元或獨立的 stderr 很重要時，請使用完整的結果物件。

本機逾時或網路連線關閉並不能證明遠端效果是否已經完成。請將這類不確定性與已知的命令失敗分開處理。重試唯讀的觀察操作與重試資料庫遷移是完全不同的策略。

任務 API 也會回報明確的成功布林值：

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

這裡的 `check` 必須由專案定義。單純 `await tasks.run()` 並不會自動斷言成功：執行失敗可能會被包含在回傳結果中。

## 循序、串流與並行 {#parallel-execution}

獨立的 `await` 表達式會建立明確的執行順序：

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

管線（pipe）是將一個命令的輸出連接到另一個命令的輸入；它不是無關建置命令之間的相依邊界。對於獨立作業，請使用有上限的並行處理：

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

關於串流、輸出限制與背壓（backpressure），請參閱[執行引擎指南](../core/execution-engine/overview.md)。串流輸出並不代表所有緩衝限制都已停用。

## 資源擁有權 {#connection-pooling}

在所屬的操作期間重複使用已組態的引擎，並在操作結束時於 `finally` 中關閉其連線與資源。當其他無關的呼叫端仍在使用共用引擎時，切勿從輔助函式中處置（dispose）該引擎。

取消操作需要正確解除該操作自身的清理作業。當無法確認清理是否完成時，請保留失敗或未知結果的狀態；已取消的用戶端並不代表遠端命令已經停止。

## 選擇工作流程層 {#architecture-overview}

- **Core** 將命令執行嵌入現有的應用程式中。
- **腳本（Scripts）** 使用 TypeScript 表達資料流、驗證與清理邏輯。
- **YAML 任務** 為簡潔的專案命令與循序／並行步驟命名。
- **動態命令** 提供帶有引數、選項與說明畫面的專案 CLI。
- **Ops 管線／工作流程／發佈** 各自負責其對應的編排合約。
- **Kit** 提供共用的終端機互動介面。

CLI 注入的全域變數是專為由 Xec 執行的腳本所提供的便利功能；在僅匯入 Core 的程式中，它們並不是環境全域變數。YAML 任務的變數安插也與標籤樣板引數跳脫機制截然不同。

## 延伸閱讀 {#see-also}

- [架構](./architecture.md)：實作與套件職責。
- [何時使用 Xec](./when-to-use.md)：選擇合適的進入點。
- [可攜式腳本](./portable-scripts.md)：執行階段與 shell 邊界。
- [任務](../configuration/tasks/overview.md)：0.13.0 版支援的行為。
