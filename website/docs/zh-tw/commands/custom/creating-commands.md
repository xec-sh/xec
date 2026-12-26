---
title: "建立自訂命令"
description: "在 .xec/commands 下新增專案專屬命令"
slug: "/zh-tw/docs/commands/custom/creating-commands"
locale: "zh-tw"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# 建立自訂命令 {#creating-custom-commands}

當某項操作需要專屬的引數、驗證機制與說明文件時，請使用專案命令。將命令檔案放置於 `.xec/commands/` 目錄中，並透過 `xec <name>` 呼叫它。若為預先組態的固定執行序列，請使用任務（task）；若為可重複使用的程式，則可使用 TypeScript 腳本。自訂命令不需要額外安裝第二套 CLI 執行器。

## 命令結構 {#command-structure}

命令檔案會匯出一個函式，該函式會接收 CLI 的 [Commander](https://github.com/tj/commander.js) 程式物件並完成自我註冊：

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

匯出的名稱可以是 `command`、`setup` 或預設匯出（default export）——載入器皆可接受這三種寫法。註冊的命令名稱必須與探索到的檔案名稱（或巢狀名稱）相符。TypeScript 會依需求即時轉譯；匯入命令檔案時僅應註冊其結構描述（schema）。請將實際副作用放在動作（action）處理函式內，以確保查詢說明與命令探索過程安全無虞。請將 `commander` 安裝為開發相依套件，以便取得這些範例中使用的 `Command` 型別。

0.13.0 版本的載入器會為巢狀 TypeScript 匯入保留原始目錄路徑，包含動作函式後續動態執行的匯入。這需要 Node 的同步模組勾點（需搭配具備該 API 的 Node 22.15 或更新版本；CLI 本身則要求 Node 22.18）。相較之下，npm 上的 0.12.0 版本會將轉譯後的進入點重新定位至 `.xec/.tmp/`，因此相對路徑匯入與 `import.meta.url` 可能會指向錯誤位置。此修正已納入 0.13.0 版本。

## 命令可使用的資源 {#what-a-command-can-use}

### 腳本全域變數 — 免匯入 {#script-globals--no-imports}

所有在 `xec run` 腳本中可用的全域變數，在自訂命令內部同樣適用：包含 `$`、`kit`、`log`、`prism`、`glob`、`fs`、`retry`、`sleep`、`within`、`yaml` 等。完整清單請參閱[執行內容](../../scripting/basics/execution-context.md)。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### 具型別的匯入 — 即使在空白專案中也適用 {#typed-imports--even-in-a-bare-project}

為了獲得 IntelliSense 支援與明確的相依性宣告，請靜態匯入相關套件。在受支援的 Node CLI 環境中，`@xec-sh/core`、`@xec-sh/ops`、`@xec-sh/kit` 與 `@xec-sh/loader` 皆為隨附相依套件，即使專案尚未安裝它們，系統也會提供給您的命令使用。若專案「已經」安裝了其中任一套件（例如為了固定特定版本），則會優先使用專案自己的複本：標準模組解析規則永遠優先。當您需要編輯器型別提示或固定執行時期版本時，請將這些套件安裝至專案中。其他第三方套件匯入則必須由專案自行宣告並安裝。

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### 目標 {#targets}

執行引擎負責管理遠端執行與其傳輸原則。在建立執行引擎或執行任何命令之前，請先進行預覽確認；單靠一個旗標並不足以保證操作可安全預覽。以下唯讀範例需要經過獨立驗證的主機金鑰指紋與 SSH 代理程式（SSH agent）：

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

此外，實際部署還需要應用程式的構件（artifact）、擁有權與復原合約。單純上傳目錄並重新啟動程序，並不構成具交易語意的安全部署。請重複使用所屬的部署 API，而不要在 CLI 動作中內嵌另一套獨立的發布協定。

### 專案組態 {#project-configuration}

CLI 其餘部分所使用的組態設定，只需一行匯入即可取得：

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## 命令探索 {#discovery}

Xec 會在以下位置搜尋命令檔案：

1. 目前目錄下的 `.xec/commands/` 與 `.xec/cli/`
2. 上層目錄中的 `.xec/commands/`，最多往上搜尋三層
3. `XEC_COMMANDS_PATH` 環境變數所列的目錄，以平台路徑分隔符號隔開（現行原始碼在 Unix 上為 `:`、在 Windows 上為 `;`；npm 0.12.0 版本則固定以 `:` 分隔）

副檔名為 `.js`、`.mjs`、`.ts`、`.tsx` 的檔案會被註冊；`.test.*`、`.spec.*` 與以點號開頭的隱藏檔則會被略過。與內建命令同名的動態命令將會取代該內建命令。

### 巢狀命令 {#nested-commands}

子目錄會轉換為以冒號分隔的命令名稱：

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — 對應 xec db:migrate
  - `backup.ts` — 對應 xec db:backup
- `cache/`
  - `clear.ts` — 對應 xec cache:clear
:::
## 免執行即可取得說明與別名 {#descriptions-and-aliases-without-execution}

`xec --help` 必須在不執行每一個命令檔案的情況下，為每個命令輸出一行簡介——若只為了印出一句說明就載入所有檔案，將會觸發 TypeScript 轉譯並執行每個檔案所匯入的程式碼。因此，探索階段會直接「讀取」檔案內容並依序擷取：

1. 第一個字面值形式的 `.description('...')` 引數，或字面值形式的 `description: '...'` 屬性
2. 若無上述項目，則取檔案開頭 `/** ... */` 註解的第一行
3. 若仍無上述項目，則取 `// Description: ...` 單行註解

別名的解析方式相同：在檔案尚未載入前，系統就會辨識字面值形式的 `.alias('...')` 與 `.aliases([...])` 字串，因此 `xec dep` 能夠順利找到您的 `deploy` 命令。在執行時期才「動態計算」出來的說明文字或別名，於命令實際被呼叫前都不會生效——請務必維持為字面值字串。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

實際呼叫某個命令時，該檔案一定會被完整載入，因此它本身的選項與 `--help` 都會是真實完整的定義。

## 錯誤與結束代碼 {#errors-and-exit-codes}

從動作函式拋出例外錯誤會被回報並以非零結束代碼退出——在 CI 環境中，這就是可觀測的執行結果。失敗的命令可能已經套用了部分變更；請保留其錯誤原因，並在重試前先檢查目標端狀態：

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## 測試命令 {#testing-commands}

命令檔案本質上是一個模組，請比照一般模組進行測試：

在 Vitest 測試套件中，從實際的命令檔案匯入所匯出的 `command` 函式，接著將其註冊到一個全新的 Commander `Command` 實例上。驗證註冊後的命令名稱、選項與說明文字，並呼叫真實的 CLI 以確認其可觀測的執行行為。[命令測試指南](./command-testing.md#output-capture)中收錄了針對已安裝 CLI 的完整測試範例。

在端對端（end-to-end）測試中，CLI 本身就是測試載具：

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## 疑難排解 {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

在 0.13.0 版本的載入器中，不會另外寫出重新定位後的 TypeScript 原始碼。`import.meta.url` 會保留原始撰寫檔案的 URL 並附帶私有的圖譜查詢參數；請使用 `fileURLToPath(import.meta.url)` 取得檔案路徑，或使用 `new URL('./asset', import.meta.url)` 讀取相對路徑資料。每次載入都會取得獨立的本地 ESM 狀態；純套件名稱（bare packages）與 CommonJS 則維持 Node 的標準快取機制。CLI 會在動作執行與清理期間保留模組圖譜，之後再取消註冊其勾點。這屬於受信任的本地程式碼執行環境，而非安全性沙箱。

函式庫作者在 0.13.0 中可使用 `@xec-sh/loader` 提供的 `ModuleGraph`。請在延遲回呼執行期間維持其存活狀態，並在回呼完成後予以處置（dispose）。處置操作不會復原既有副作用，也不會清除 Node 的 ESM 登錄表；若需無限制的監看／重載循環，請使用全新的獨立程序。npm 0.12.0 版本仍會寫入暫存進入點，且當啟用 `XEC_DEBUG` 時會保留該檔案。

## 分享命令 {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` 可將指定目錄加入命令探索路徑
- 上層目錄的 `.xec/commands/` 可服務其底下的所有專案——因此 monorepo 根目錄正是放置共用命令的自然位置
