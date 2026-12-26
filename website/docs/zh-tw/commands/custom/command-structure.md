---
title: "命令結構"
description: "內建 CLI 命令的結構組成與分派方式"
slug: "/zh-tw/docs/commands/custom/command-structure"
locale: "zh-tw"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# 命令結構 {#command-structure}

本文件說明 CLI 內建命令的組織方式，以及呼叫是如何送達它們的。這是內部架構文件——撰寫您自己的命令並不需要了解這裡的內容；若要自訂命令，請參閱[建立命令](./creating-commands.md)。

## 原始碼架構 {#source-layout}

- `apps/xec/src/main.ts` — 程式設定與呼叫路由
- `apps/xec/src/utils/command-manifest.ts` — 內建命令的名稱、說明與別名
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`、`SubcommandBase` 與選項接線
- `apps/xec/src/commands/*.ts` — 每個內建命令各自獨立的模組
- `apps/xec/src/utils/cli-command-manager.ts` — 從 `.xec/commands/` 探索與載入動態命令

## 命令清單 {#the-command-manifest}

`xec --help` 只需要每個命令的名稱與一行說明，而不需要載入實作本身。命令清單（manifest）承載了說明畫面所需的中繼資料，避免在啟動時急切匯入所有實作及其相依套件。只有當某個命令實際被呼叫時，才會匯入該命令的模組：

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

命令清單與實際模組之間的落差由 `apps/xec/test/command-manifest.test.ts` 把關，該測試會載入每一個模組，若兩者不一致就會失敗。

啟動時，`registerBuiltInCommands()`（位於 `main.ts`）只會匯入已解析命令字詞所指向的那一個模組（`findCommand()` 會解析名稱與別名，例如 `xec cfg` 會載入 `config` 模組）。其餘所有命令都會先註冊為只包含清單名稱、說明與別名的虛設常式（stub）。根解析器能夠區分選項值與命令字詞：例如 `xec --cwd /x config get` 會選出 `config`，而非 `/x`。當某個已描述的虛設常式被呼叫時，它的動作會註冊實際的原生結構描述（schema）並解析該次呼叫。

動態命令也採用相同的處理方式：它們的名稱、說明與字面 `.alias()` 字串會直接從原始碼文字中讀取，而不匯入該檔案；只有在實際呼叫時才會匯入模組。這就是為什麼動態命令的說明與別名能出現在 `--help` 中，卻不會在列出說明時執行該檔案。

## BaseCommand {#basecommand}

每個內建命令都是繼承自 `BaseCommand`（`apps/xec/src/utils/command-base.ts`）的類別。建構函式接受宣告式組態，而 `create()` 會將其轉換為 commander 的 `Command`：

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` 會為每個命令加上三個選項——`-o, --output <format>`（`text|json|yaml|csv`）、`-c, --config <path>` 與 `--dry-run`——以及宣告的引數、別名和自訂選項。短旗標 `-v` 與 `-q` 屬於根命令；長旗標 `--verbose` 與 `--quiet` 也會註冊在命令上。已宣告的旗標並不代表每個命令都支援所有輸出格式或預覽模式：擁有該行為的動作會在產生副作用前驗證這些組合。已宣告的範例會附加至 `--help` 輸出中。

### 從 argv 到 execute() {#from-argv-to-execute}

`create()` 安裝的動作處理常式會解開 commander 的 `(...positionals, options, command)` 呼叫格式，將命令選項與根程式的 `verbose`/`quiet` 合併，保留 Commander 選項來源資訊，若已宣告 `validateOptions` 掛鉤則執行驗證，設定輸出格式化工具，最後呼叫：

`this.execute([...positionalArgs, this.options])`。這是內部呼叫格式，並非獨立腳本。

因此，在 `execute()` 內部，合併後的選項物件永遠是**最後一個**元素，而位置引數位於其前方——所有命令都遵循這個模式：

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

任何從 `execute()` 擲出的例外都會被動作處理常式攔截，並轉交給 `@xec-sh/ops` 的 `handleError()`，它會印出強化後的錯誤訊息，並以 `getExitCode()` 對應表中的結束代碼結束程式——該對應表請見 [CLI 參考手冊](../cli-reference.md#exit-codes)。

### 註冊 {#registration}

命令模組會預設匯出一個用來註冊自己的函式：

內建命令的註冊函式會建構命令類別並將 `cmd.create()` 傳入 `program.addCommand(...)`。專案命令則使用[建立命令](./creating-commands.md)所示的公開 `command(program)` 註冊方式，且不應匯入內部的 `RunCommand` 或 `BaseCommand`。

### 組態感知輔助函式 {#configuration-aware-helpers}

`BaseCommand` 具備命令操作專案組態所需的基礎機制；這些機制全部由 `initializeConfig()` 按需初始化：

- `initializeConfig(options)` — 建立 `ConfigurationManager`（遵循 `--config` 與設定檔 profile）、`TargetResolver` 與 `TaskManager`。
- `getCommandDefaults()` — 取得組態中 `commands.<name>` 區段下屬於該命令的預設值；`applyDefaults()` 只會在根據實際原生結構描述驗證通過後才進行合併。明確指定的值優先於組態值，而組態值會覆寫解析器預設值。只有宣告支援組態預設值的命令才會參與此機制。
- `resolveTarget(spec)` / `findTargets(pattern)` — 查詢已組態的目標（`hosts.web-1`、`containers.*`）。
- `createTargetEngine(target)` — 將解析後的目標對應為執行引擎：`local` 會傳回全域 `$`，而 `ssh`/`docker`/`kubernetes` 會傳回依目標組態建構的 `$.ssh(...)`、`$.docker(...)`、`$.k8s(...)`（包含 SSH 主機金鑰原則與個別目標的 `env`）。

### 輸出與互動輔助函式 {#output-and-interaction-helpers}

一致的使用者體驗來自基礎類別，而非由各命令各自實作：
`output()`/`table()` 會透過 `OutputFormatter` 輸出並遵循 `-o text|json|yaml|csv`；`startSpinner()`/`stopSpinner()` 與 `log()` 會感知 quiet 模式；互動式動作使用 `@xec-sh/kit`，且必須明確處理取消操作；`isDryRun()`/`isVerbose()`/`isQuiet()` 會讀取合併後的選項。

### SubcommandBase {#subcommandbase}

由多個子命令組成的命令（例如 `docker`）會繼承 `SubcommandBase`，實作 `setupSubcommands(command)`，並繼承預設的 `execute()`——在未指定子命令時印出說明畫面。

`ConfigAwareCommand` 是 `BaseCommand` 的向下相容別名——部分模組仍以該名稱匯入它。

## 呼叫路由 {#invocation-routing}

`main.ts` 中的 `run()` 會依下列順序對目前原始碼進行路由。明確的本機 argv 邊界與修正後的選項作用域皆為 npm 0.12.0 之後的新增行為：

1. 單獨的 `--version`/`-V` 會印出版本號並結束——不載入命令，也不讀取組態。
2. 解析根選項並套用 `--cwd`。明確的 `-- <executable> [args]` 會直接以本機 argv 執行，不載入專案命令、組態或目標。
3. 探索選定的原生命令。根層級的 `-e` / `--eval` 與 `--repl` 會路由至 run 命令；位於命令字詞之後的相同拼寫則屬於該命令或腳本。
4. 若命令字詞為腳本路徑，則透過腳本執行階段執行。
5. 若某個已組態的任務名稱不屬於任何命令，則透過 TaskManager 執行，並使用與 `xec run <task>` 相同的具名參數語法。
6. 其他可執行檔名稱會以字面 argv 在本機執行。系統不存在帶目標前綴的直接形式；目標選擇由 `on`、`in` 與任務定義負責。若疑似拼錯內建命令且該名稱不在 PATH 中，系統會給出建議並以 `127` 結束。
7. 原生 Commander 分派會依名稱或別名處理內建命令與專案命令。未提供引數時會顯示說明畫面；無效的選項或引數則會回報解析器錯誤。

## 相關主題 {#related-topics}

- [建立命令](./creating-commands.md) — 在 `.xec/commands/` 中撰寫動態命令
- [命令測試](./command-testing.md) — 測試策略
- [CLI 參考手冊](../cli-reference.md) — 旗標、環境變數與結束代碼
