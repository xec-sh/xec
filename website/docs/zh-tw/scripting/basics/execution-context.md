---
title: "指令碼執行內容"
description: "選擇命令的執行位置、讀取指令碼引數，並讓本地與遠端副作用保持明確。"
slug: "/zh-tw/docs/scripting/basics/execution-context"
locale: "zh-tw"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# 指令碼執行內容 {#script-execution-context}

指令碼會在本地的 Xec 處理程序中執行。其命令可以執行於本地，或執行於由 CLI 選定的 SSH 主機、Docker 容器或 Kubernetes Pod 上。這項區別至關重要：讀取本地檔案與在伺服器上執行命令屬於不同的副作用。

## 瞭解 `$target` 與 `$` {#understanding-target-and-}

| 引擎 | 其命令的執行位置 |
| --- | --- |
| `$` | 正在執行 Xec 的本地機器 |
| `$target` | 由 `xec run`、`xec on` 或 `xec in` 選定的目標 |

`xec run inspect.ts`、`xec inspect.ts` 與 `xec -e` 會將兩個引擎都繫結至本地機器。`xec on hosts.staging inspect.ts` 則會將 `$target` 繫結至已組態的 SSH 主機；`$` 仍維持在本地執行。選擇遠端目標並不會移動指令碼本身的執行位置。

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

失敗的遠端命令絕不可回退（fallback）至 `$`：那會改變接收該操作的機器。請處理該失敗或停止工作流程。

## 全域內容變數 {#global-context-variables}

Xec 在載入指令碼時會提供下列值：

| 全域變數 | 含義 |
| --- | --- |
| `$` | 本地可呼叫執行引擎 |
| `$target` | 繫結至所選目標的可呼叫執行引擎 |
| `$targetInfo` | 目標身分與組態 |
| `args` | 傳遞給指令碼的引數，不包含可執行檔或指令碼路徑 |
| `argv` | 直譯器、指令碼路徑，接著是指令碼引數 |
| `__filename`, `__dirname` | 指令碼的本地檔案與目錄路徑 |

這些全域變數屬於 Xec 執行器。單純執行 `node inspect.ts` 並不會提供它們。若函式庫預計同時支援這兩種環境，應該接收引擎作為引數，而非依賴環境全域變數。

### 目標資訊 {#target-information}

`$targetInfo.type` 為 `local`、`ssh`、`docker` 或 `kubernetes`。`name` 用於識別所選目標；`host`、`container`、`pod` 與 `namespace` 則是對應目標類型的選用中繼資料。

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

請使用該身分資訊來驗證指令碼的先決條件。切勿記錄整個 `config` 物件：其中可能包含驗證設定。

## 公用函式 {#utility-functions}

執行器亦提供來自 `@xec-sh/ops` 的公用工具，包括 `fs`、`path`、`os`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`yaml` 與 `csv`。終端機輔助工具則包括 `log`、`echo`、`prism`、`kit` 與 `spinner`。

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

即使 `$target` 為遠端目標，檔案系統公用工具依然會在本地機器上運作。`glob` 在所有平台上都會回傳相對於其工作目錄且以 `/` 分隔的路徑；`{ absolute: true }` 則會回傳原生絕對路徑。`*` 會在單一目錄內進行比對，而 `**` 可以跨目錄比對。完整的全域宣告與編輯器組態，請參閱 [TypeScript 設定](./typescript-setup.md#type-definitions-for-global-context)。

## 使用多個目標 {#working-with-multiple-targets}

針對已宣告的目標執行同一份指令碼：

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

在指令碼內部，請對預期在該選定目標上執行的命令使用 `$target`。如果指令碼需要特定目標類型，請在進行變更前拒絕不相容的選項：

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

若要在單一工作流程中使用多個獨立組態的目標，請使用 [Core 配接器](../../core/execution-engine/adapters/concept.md)或[管線](../../ops/pipeline.md)。請重複使用它們的連線與取消合約，而非呼叫另一個 CLI 處理程序來重建目標。

## 參數解析 {#parameter-parsing}

指令碼會接收原始的 `args`。內建的 `parseArgs` 可處理簡易旗標、`--key=value` 配對與位置引數：

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

值會保持為字串或布林值。在產生任何副作用前，請先驗證必要的值。當工作流程需要具型別的選項、說明文字或自動補全時，請使用 Xec 的命令結構定義（schema）來定義[專案命令](../../commands/custom/creating-commands.md)，而非另行建構引數解析器。

由 CLI 擁有的旗標（例如 `--watch` 與 `--dry-run`）會由執行器消耗處理。請將它們放在 `--` 之後以傳遞給指令碼：`xec run inspect.ts -- --dry-run`。接收該引數的指令碼必須自行實作其模擬執行（dry-run）行為。

## 內容隔離 {#context-isolation}

每次 CLI 叫用都擁有獨立的處理程序。Xec 會在指令碼結束時還原其注入的全域變數。它不會對指令碼進行沙箱隔離，也不會追蹤指派給 `globalThis` 的任意值。

監看模式（watch mode）會在同一個處理程序中重新執行程式碼。採用模組作用域的輔助函式與明確的清理機制，可避免在多次執行之間洩漏狀態、計時器或資源。請僅執行您信任的指令碼與匯入模組。

## REPL 內容 {#repl-context}

使用 `xec run --repl` 啟動互動式執行器。它提供相同的本地引擎與公用全域變數。Node REPL 命令（例如 `.help` 與 `.clear`）是點命令（dot-command），而非 JavaScript 函式。

```text
> await $`node --version`
> .help
> .clear
```

## 自訂內容擴充 {#custom-context-extension}

建議使用帶有明確引擎引數的一般函式。這樣既能被匯入、測試，也能在本地或遠端使用，而無需修改全域變數：

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## 環境變數 {#environment-variables}

本地命令會繼承本地處理程序的環境變數。請使用 `.env()` 明確宣告遠端命令的環境變數；切勿假設遠端目標擁有您的本地變數或工具。

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec 會讀取 `XEC_CONFIG` 來選擇組態檔案、讀取 `XEC_PROFILE` 來選擇設定檔（profile），以及讀取 `XEC_DEBUG` 來控制除錯輸出。組態覆寫僅限於支援的資料路徑（例如 `XEC_VARS_APP_NAME`）；環境變數無法取代任務命令。確切的組態合約請參閱[環境變數](../../configuration/variables/environment.md)。請透過預期的環境或機密提供者傳遞機密資訊，並將其值排除在命令字串與日誌之外。

## 最佳實務 {#best-practices}

- 在進行任何變更前先驗證目標與引數。
- 將本地準備工作留在 `$`，並在 `$target` 上執行選定目標的操作。
- 針對資料使用標籤範本內插；當不需要 shell 時，請搭配 `args` 與 `shell: false` 使用 `exec`。
- 保留失敗與取消狀態。`.nothrow()` 允許檢查已完成命令的結束代碼；但它不能證明失聯的遠端操作未產生副作用。
- 負起您所建立資源的擁有權，並在 `finally` 中 `await` 其清理完成。

## 完整範例 {#complete-example}

這個唯讀檢查要求選定目標上必須具備 Node。目標失敗會立即終止指令碼；它絕不會在本地重試該命令。

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## 相關指南 {#related-guides}

- [可攜式指令碼](../../introduction/portable-scripts.md)
- [TypeScript 設定](./typescript-setup.md)
- [專案命令](../../commands/custom/creating-commands.md)
- [錯誤處理](../../core/execution-engine/features/error-handling.md)
