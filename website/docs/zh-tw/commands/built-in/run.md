---
title: "run 指令"
description: "執行專案任務、本機 JavaScript 或 TypeScript 程式，或啟動互動式求值環境"
slug: "/zh-tw/docs/commands/built-in/run"
locale: "zh-tw"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run 指令 {#run}

`xec run` 用於選取具名任務或載入本機 JavaScript/TypeScript 檔案。當某項作業需要專屬的選項、說明文件與可重複使用的 CLI 介面時，請改用[專案指令](../custom/creating-commands.md)。

## 語法摘要 {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

請使用 `pnpm exec xec` 來呼叫固定於目前專案的 CLI 版本。`run` 會在啟動 Xec 的同一個執行階段中執行；它不會透過個別指令的執行階段旗標來選擇 Node、Bun 或 Deno。

## 選擇檔案或任務 {#choosing-a-file-or-task}

包含 `.`、`/` 或 `\` 的名稱會被視為檔案路徑。否則，Xec 會先尋找已設定的任務，再尋找現有的無副檔名檔案。若要明確指定檔案，請使用 `./script`。JavaScript 與 TypeScript 檔案會經由指令碼載入器處理；這並非通用的 shebang 或任意二進位檔執行器。

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

任務組態中的 `script:` 欄位同樣是檔案路徑，而非內嵌原始碼。

## 選項 {#options}

| 選項 | 行為 |
| --- | --- |
| `-e, --eval <code>` | 使用 Xec 的指令碼內容評估執行本機 JavaScript 程式碼 |
| `--typescript` | 為內嵌求值或 REPL 啟用 TypeScript 轉換；`.ts` 檔案則由載入器自動處理 |
| `--repl` | 啟動互動式求值環境（REPL） |
| `--watch` | 監看指令碼檔案並在變更時於全新行程中重新執行 |
| `-p, --param <key=value>` | 具名任務參數；可重複指定多個參數 |
| `-c, --config <path>` | 指定明確的任務組態檔案，而非依專案檔案自動探索 |
| `--dry-run` | 強化版 `main`：在不載入/求值程式或執行可執行組態值的情況下進行預覽 |
| `--verbose`, `--quiet` | 控制指令診斷訊息輸出 |

監看模式（watch mode）僅適用於檔案執行，不適用於具名任務或 `--eval`。它只會重新執行程式，並不提供應用程式生命週期管理、健康檢查或回滾機制。當這些保證非常重要時，請使用應用程式自身的執行階段管理員。

通用的輸出格式旗標不會將任意指令碼的 `console.log` 輸出轉換為結構化 JSON。預期用於自動化的程式應自行輸出穩定的機器可讀結果，並透過非零結束代碼或擲出錯誤來表示失敗。

## 指令碼參數 {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

`--` 分隔符號可防止指令碼專屬的旗標被 Xec 本身解析消耗。指令碼會透過 `args` 及其指令碼內容接收其後的字串；Xec 不會推斷應用程式的引數結構描述。

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

即使指令碼選取了 SSH、容器或 Pod 作為指令目標，指令碼本身仍在本機執行。只有透過該目標呼叫的指令才會在遠端執行；任意的檔案系統與 HTTP 操作依然留在本機的 JavaScript 行程中執行。

## 任務參數 {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

參數值可辨識布林值、數字與合法的 JSON。Shell 引號規則依然適用；JSON 字串在經過 Shell 引號包覆的引數內部仍需使用雙引號。含點號的名稱會保留為字面索引鍵（literal keys），而非建立巢狀物件。明確指定的 `-p` 鍵值對優先於從尾端任務權杖（trailing task tokens）解析出的參數。未命名的任務引數會遭到拒絕。

任務的參數定義會控制必填值、預設值、型別與邊界限制。傳入參數並不代表可以將其內容當作 Shell 原始碼執行。請參閱[任務參數](../../configuration/tasks/simple-tasks.md#parameters)。

## 預覽與版本邊界 {#preview-and-release-boundary}

已發布的 **0.12.0** 版本在指令碼或 eval 執行時並未遵守 dry-run 限制，且存在不安全的原始 YAML 指令內插行為。請勿將該版本的 dry-run 當作無副作用的保證，也不要將未受信任的輸入傳入其 YAML 指令中。

在 **Xec 0.13.0** 中，`--dry-run` 不會載入指令碼、求值內嵌程式碼、啟動 REPL、解析任務目標、執行條件判斷或初始化密鑰提供者。如果組態需要 `${cmd:...}` 或密鑰提供者的值，預覽會因明確的未知值原因而失敗，即使該組態先前已被信任亦然。任務預覽顯示的是未經求值的原始編寫操作，並非執行收據、目標就緒檢查或模擬回滾。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

在依賴新行為前，請先確認已安裝包含上述修正的版本。

## 錯誤與結果 {#errors-and-results}

失敗的任務會導致 CLI 執行失敗，並保留已完成指令的非零結束代碼。取消操作或遺失確認回應可能會留下未知結果；在重試具有副作用的操作前，請先檢查底層作業的實際狀態。

函式庫呼叫端可透過 `TaskManager.run()` 並檢查 `TaskResult.success`。任務失敗可能會以結果物件的形式回傳，而非將 Promise 拒絕（reject）。捕捉錯誤並正常結束的指令碼，對其呼叫端而言即代表宣告成功。

`run` 是由 `RunCommand`、`TaskManager`、`TaskExecutor` 與共用的 `ScriptLoader` 配接器實作。組態與任務邏輯皆位於 `@xec-sh/ops`；並不存在獨立的 `ScriptRunner` 或專屬於 CLI 的重複組態引擎。

## 另請參閱 {#see-also}

- [任務](../../configuration/tasks/overview.md)
- [CLI、指令碼與函式庫 API](../../introduction/when-to-use.md)
- [專案指令](../custom/creating-commands.md)
- [指令參考](../cli-reference.md)
