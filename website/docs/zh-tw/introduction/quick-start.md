---
sidebar_position: 2
sidebar_label: "快速入門"
title: "快速入門"
description: "執行腳本、定義工作、檢視組態以及選取目標"
slug: "/zh-tw/docs/introduction/quick-start"
locale: "zh-tw"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# 快速入門 {#quick-start}

請使用 Node.js 22.18.0 或更新版本。若只需要執行單一現有命令，請安裝 Xec 並直接前往[工作範例](#project-configuration)。下方腳本示範如何讀取參數並處理命令的輸出。

## 在專案中安裝 {#installation}

為 npm 或 pnpm 12 設定[專案登錄檔](./installation.md#project-installation)。公開安裝不需要權杖（token）。請在包含 `package.json` 的目錄中執行 npm 命令。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

請提交專案登錄檔設定、資訊清單與鎖定檔。下方範例使用 `npx xec` 來執行本地 CLI。若使用 pnpm，請執行 `pnpm exec xec`。

## 執行腳本 {#execute-a-script}

建立 `inspect.ts`：

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec 提供 `$`、`args` 與其他已記錄的腳本全域物件。型別參照可幫助編輯器理解它們；它並不會啟動 Xec。若您改在現有應用程式中執行程式碼，請從 `@xec-sh/core` 明確匯入 `$`。

當工作流程需要資料剖析、具型別的輸入、分支邏輯或 `try`/`finally` 時，請使用 TypeScript。由 Xec 載入的檔案會以 CLI 處理程序的權限執行；它並未經過沙箱隔離。

## 為重複的作業命名 {#project-configuration}

建立 `.xec/config.yaml`：

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`、`greet` 與 `check` 屬於此專案。`xec run` 是用來執行它們的內建命令。問候語透過環境變數傳遞，而非成為 shell 命令的一部分。Xec 0.13.10 也會透過 Core 的參數逸出機制傳遞支援的 YAML 命令替換。請確保撰寫的組態是受信任的：其字面命令與腳本皆為可執行程式碼。

## 選取目標 {#working-with-different-environments}

針對現有的 SSH 伺服器，請使用下列內容擴充相同的組態：

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

在使用嚴格模式之前，請先透過您的 SSH 信任程序驗證並記錄伺服器的主機金鑰。接著執行：

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

針對現有的 Docker 容器或 Kubernetes Pod，對應的內建命令為：

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

最後這兩個命令需要相符的目標定義與執行中的資源。Xec 不會僅因為命令列上出現名稱，就在目標中建立應用程式或安裝 Node。

## 明確處理結果 {#error-handling}

在 Xec 腳本中：

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

命令預設會在非零結束代碼時拒絕（reject）。`.nothrow()` 可讓您檢視已完成的命令結果；傳輸失敗與不確定的遠端完成狀態仍需個別處理。切勿僅因為呼叫端遺失回應就重複執行會變更狀態的命令。

## 擴展專案介面 {#creating-custom-commands}

當操作人員需要結構化選項、情境式說明或確認機制時，請選擇[動態命令](../commands/custom/creating-commands.md)。將實作保留在可重複使用的函式中，並在步驟需要明確的相依性圖表時使用 [Ops 管線](../ops/pipeline.md)。兩者皆不需要替代的 shell 執行器。

`--dry-run` 專屬於所選取的命令。在 0.13.10 中，腳本與工作預覽不會實際執行程式。需要可執行值的組態在預覽期間會遭到拒絕。預覽無法證明連線能力、服務健康狀態或最終結果；請參閱 [`run` 合約](../commands/built-in/run.md)。

## 另請參閱 {#see-also}

- [您的第一個自動化](../guides/automation/first-automation.md) 執行無人值守的目錄測試。
- [設計專案工作流程](../guides/automation/workflow-design.md) 新增帶有具型別選項的 Ops 檢查。
- [核心概念](./core-concepts.md)：執行、目標與擁有權。
- [組態](../configuration/overview.md)：檔案、設定檔與變數。
- [工作](../configuration/tasks/overview.md)：支援的工作行為與限制。
- [`run` 參考文件](../commands/built-in/run.md)：參數與執行模式。
