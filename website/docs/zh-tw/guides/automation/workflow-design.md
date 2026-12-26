---
title: "設計專案工作流程"
description: "選擇工作或命令、使用 Ops 檢查產生的網站，並重複使用工作區建置圖。"
slug: "/zh-tw/docs/guides/automation/workflow-design"
locale: "zh-tw"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# 設計專案工作流程 {#design-a-project-workflow}

從開發人員需要的結果著手。針對[目錄檢查](./first-automation.md)，一個測試和一個工作就已足夠。當商店成長為一個工作區（workspace）時，請保留 `xec run check` 作為進入點，並讓工作區工具決定要測試哪些套件。

## 選擇進入點 {#choose-an-entry-point}

| 專案需求 | 歸屬位置 |
| --- | --- |
| 帶有期限的具名命令 | [`.xec/config.yaml`](../../configuration/overview.md) 中的工作（task） |
| 現有應用程式或測試內的子處理程序 | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| 根據結果計算下一個動作的 TypeScript | 使用 [`xec run`](../../commands/built-in/run.md) 執行的腳本 |
| 專案專屬選項與說明文字 | `.xec/commands/` 中的[自訂命令](../../commands/custom/creating-commands.md) |
| 具備明確相依性的多個操作 | [管線](../../ops/pipeline.md)或[工作流程](../../ops/workflow.md) |
| 終端機輸入與進度顯示 | [`@xec-sh/kit`](../../kit/index.md) |
| 套件發佈與復原 | [發佈工作流程](../../ops/release.md) |

為每項工作選擇單一進入點。如果工作（task）可以直接呼叫工具，那麼再多寫一個轉送參數的腳本只會增加一處維護負擔。

## 為現有操作建立專案命令 {#give-an-existing-operation-a-project-command}

假設商店發佈了一份產品指南。編輯人員預覽本地建置結果，而 CI 則檢查另一個輸出目錄。專案本身提供其網域、必要檔案與已記錄的章節。共用的 [Ops 網站驗證器](../../ops/index.md#modules) 已經知道如何剖析 HTML 並追蹤本地連結。

在設定好[專案登錄檔](../../introduction/installation.md#project-installation)後，將 `@xec-sh/ops@0.13.10` 新增為確切版本的開發相依套件。將 `@xec-sh/cli` 維持在相同版本。若您會對專案命令進行型別檢查，請宣告 `commander` 以供型別匯入使用。將下列內容儲存為 `.xec/commands/check-site.ts`。

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

為了進行小型演練，請建立一個空的 `preview/guide.css`，並將下列內容儲存為 `preview/index.html`。

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

預期輸出為 `{"pages":1,"anchors":1,"links":2}`。接著只將連結改為 `#missing`。該命令必須失敗並指出該參照。還原該連結，然後將 `--output` 指向真正的建置目錄。基準線會計算保留的章節數量。連結檢查會涵蓋每個轉譯出的頁面，包括新增的頁面。不同來源（origin）的絕對 URL 會被略過。請將來源與必要路由保留在命令中，以確保 CI 套用相同的原則。

註冊命令時，除了宣告其介面之外不應產生任何副作用。請在 action 內部讀取輸入並執行檢查。如此一來，在全新的 checkout 環境中 `--help` 也能正常運作。如果某項作業需要執行數個固定檢查，請在建置步驟之後，從單一[工作](./ci-cd-pipelines.md#simple-build-pipeline)以 `command: xec check-site --output build` 呼叫該命令。

## 將執行與目的地分離 {#separate-execution-from-destination}

CLI 會在本地執行 TypeScript 腳本。目標（target）則決定 Xec 命令在何處執行。本地檔案讀取仍使用 CLI 主機的檔案系統。

| 目的地 | 執行前檢查項目 |
| --- | --- |
| 本地 | 工作目錄、權限與可用的可執行檔 |
| SSH | 主機身分識別、憑證與遠端輸入的路徑 |
| Docker | Daemon 存取權限、映像檔內容與掛載檔案 |
| Kubernetes | Context、命名空間、Pod、容器與權限 |

例如，在容器中執行的測試需要一份與本地檢查所使用之目錄相同的複本或掛載。在調查不同的測試結果之前，請先比對輸入修訂版本。

## 讓建置圖留在它該在的位置 {#keep-the-build-graph-where-it-belongs}

假設商店已經在使用 Turbo。其 `turbo.json` 定義了 `build` 與 `test`，包含哪些測試需要已編譯的相依套件。請將 `.xec/config.yaml` 中的單一專案工作替換為以下工作區工作。

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

請先從鎖定檔進行安裝。之後開發人員與 CI 即可執行 `pnpm exec xec run check`。Turbo 會排程套件作業並根據宣告的輸入重複使用輸出。請讓套件腳本（如 `test`）專注於個別套件。從套件的測試中呼叫根目錄的 check 會重新啟動整個建置圖。

## 矩陣與快取各有職責 {#matrices-and-caches-have-different-jobs}

矩陣列出要測試的組合。標記為 `node: 24` 的那一列需要一個確實提供 Node 24 的 runner 或映像檔。請讓 CI 選取每個執行階段，並將 `node --version` 與結果一併記錄下來。

建置快取會還原產物。請納入會改變輸出的輸入項目，例如編譯器版本。單靠快取的處理程序結果並無法還原遺失的 `dist/` 目錄。

## 在部署前先設計失敗情境 {#design-failure-before-deployment}

1. 讓一個測試失敗，並驗證部署絕對不會啟動。
2. 為並行作業設定上限。在清理共用目錄前，等待已啟動的作業完成或停止。
3. 如果遠端命令逾時，請檢查目的地。該操作可能已在連線關閉後完成。
4. 在重試或回復前，先比對已部署的產物與經過檢視的修訂版本。如果無法確定目前啟用的是哪個修訂版本，請停止並回報不確定的結果。
