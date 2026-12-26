---
sidebar_label: "樣板字面值"
title: "樣板字面值 API"
description: "將受信任的指令語法與引數資料分離，提供明確的 Shell 與 argv 契約"
slug: "/zh-tw/docs/core/execution-engine/template-literals"
locale: "zh-tw"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# 樣板字面值 API {#template-literals-api}

標籤樣板（tagged template）會將您撰寫的指令與執行期收到的值分離。字面部分是受信任的程式語法；替換的值則是引數。當值來自使用者、組態、檔案、API 或其他指令時，請務必維持此邊界。

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

此範例使用 POSIX 工具。請選擇執行目標上可用的工具；安全的插值不會自動讓 Shell 語法或程式具備跨平台可攜性。

## 基本用法 {#basic-usage}

樣板就是一個 Shell 程式。字面文字中的運算子（例如 `|`、`&&` 與 `>`）會由選取的 Shell 解譯。插值中的運算子則維持為資料。

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

若呼叫的程式支援，請明確加上 `--` 分隔符號。跳脫（escaping）可防止值變成 Shell 原始碼，但無法阻止程式將 `--delete` 這類引數視為選項。

## 自動跳脫 {#automatic-escaping}

引號規則依目標 Shell 而定：POSIX 單引號詞組、PowerShell 字面字串，或受支援的 `cmd.exe` 編碼方式。Shell 是透過執行引擎或目標組態選取，而非從引數本身推斷。

**版本邊界：** 外層引號處理與下述的失敗關閉（fail-closed）規則屬於 **Xec 0.13.0** 的修正，尚未包含於已發布的 0.12.0 中。在 0.12.0 上，請將純量替換放在字面引號之外；若需要傳遞確切的任意資料，請明確使用 `shell: false` 引數陣列。

在 Xec 0.13.0 中，也支援一般的 POSIX 與 PowerShell 加上引號的純量值。請勿僅為了跳脫引數而自行加上引號；Xec 已經會自動處理。

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

當樣板包含插值時，複雜的 Shell 展開、here-document、ANSI-C 引號字面值，以及跟隨在跳脫字元後或位於註解內的插值都會被拒絕。加上引號的陣列也會被拒絕，因為單一引號詞組無法代表多個引數。請將操作拆開解析，或使用具備明確引數陣列的腳本；對於不受信任的輸入，切勿使用 `.raw` 繞過此拒絕機制。

`cmd.exe` 的百分比展開、延遲展開與換行符號，無法在各種呼叫模式下透過脫字號（caret）引號可靠地中和。強化後的 `main` 會拒絕這些插值，以及位於字面 cmd 引號內的插值。直接執行 argv 才是適當的做法。NUL 位元組同樣會被拒絕，因為作業系統的引數文字無法包含它們。

## 不透過 Shell 的直接引數 {#direct-arguments-without-a-shell}

當您擁有可執行檔與引數陣列時，請使用公開的指令物件：

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

這能在不經過 Shell 解析器的情況下保留引數邊界。被呼叫的程式仍會自行解譯其選項與輸入；請另行驗證這些語意。遠端轉接器可能需要為其傳輸層編碼 argv，因此請查閱其目標契約，而非假設每個遠端協定都提供原生的 argv 支援。

## 資料型別與處理方式 {#data-types-and-their-handling}

| 值 | 呈現方式 |
| --- | --- |
| 字串 | 單一經跳脫的引數 |
| 數字或布林值 | 其文字值 |
| 陣列 | 分別跳脫的多個引數；空陣列不產生任何引數 |
| 一般物件 | 作為單一引數的 JSON 文字 |
| `null` 或 `undefined` | 單一空引數，保留其位置 |
| Promise/thenable | 在轉譯前先等待其完成（awaited） |
| 執行結果 | 其修剪前後空白後的文字輸出 |

若要使用函式的回傳值，請直接呼叫該函式；插值傳入函式參照並不會執行它。請避免將不可序列化的物件作為指令輸入：循環參照的物件可能會退回其字串表示形式，這並非可靠的資料契約。

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

請勿使用 `undefined` 來省略旗標：它會產生一個空引數。請僅建構實際需要的引數陣列。

## Promise 與非同步值 {#promises-and-async-values}

回傳的指令結果在下一個操作中仍保持為資料：

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

指令啟動前會先等待（await）Promise 值完成。建立輸入 Promise 本身可能就會啟動某些工作，因此樣板的延遲執行（laziness）並不代表用來建構其輸入的所有程式碼都沒有副作用。

## 原始模式 - 不進行跳脫 {#raw-mode---without-escaping}

`$.exec(command)` 接受受信任的完整指令字串。`$.raw` 則是會原封不動插入值的標籤樣板。兩者皆刻意賦予其輸入內容完整的 Shell 程式權限。

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

請勿使用使用者參數、API 回應、機密資訊或指令標準輸出來建構這些字串。本機組態檔案也不會僅因為存在於磁碟上就自動受信任。強化後的 `main` 中的 YAML 任務指令採用相同的 Core 字面/資料邊界；它們不會將每個解析後的值轉成 `.raw` 原始碼。

## 使用環境變數 {#working-with-environment}

透過指令 API 明確傳遞環境變數：

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

請使用目標的環境變數/標準輸入契約來傳遞憑證，並註冊機密資訊以進行診斷遮罩（redaction）。跳脫並不等於遮罩：即使 Shell 無法將機密資訊當成程式碼執行，將其放在引數中仍可能透過處理程序的中繼資料（metadata）洩漏出去。

## 樣板字面值中的錯誤處理 {#error-handling-in-template-literals}

指令在失敗時預設會拒絕（reject）。`.nothrow()` 可讓您檢查已完成的指令結果；請檢查 `ok` 或 `exitCode`。它不會將傳輸中斷或未確認的取消操作轉為成功。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

請等待完成狀態至關重要的指令。遺失確認訊號（acknowledgement）並不能證明遠端操作未執行任何動作，重複執行指令需要針對該操作做出具體判斷。

## 偵錯樣板字面值 {#debugging-template-literals}

詳細模式（verbose mode）與 `command:start` 事件用於描述執行情況。它們並非試執行（dry-run）API。`ProcessPromise.toString()` 也不會公開已解析的指令計畫。若要實現可審閱的自動化流程，請將純粹的輸入/計畫驗證與執行分離，並讓會產生副作用的提供者遠離預覽路徑。

## 另請參閱 {#see-also}

- [本機 Shell 組態](../../targets/local/shell-config.md)
- [可攜式腳本](../../introduction/portable-scripts.md)
- [任務值與預覽契約](../../configuration/tasks/overview.md)
- [執行錯誤](./features/error-handling.md)
