---
title: "擴充 Xec"
description: "在不使用外掛系統的情況下組合與擴充執行引擎"
slug: "/zh-tw/docs/core/execution-engine/api/extensions"
locale: "zh-tw"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# 擴充 Xec {#extending-xec}

Xec 沒有外掛系統，這是刻意設計的結果。`$` 是一個函式，而 `$.with()` 會傳回另一個 `$`，因此您在 TypeScript 中既有的函式與物件組合方式，就是擴充 Xec 的方式。不需要註冊任何內容，您所建構的功能也不會因為外掛合約的變更而失效。

本頁涵蓋現有的四個擴充點：已組態的引擎、包裝函式、事件，以及全行程組態。

## 已組態的引擎 {#configured-engines}

`$.with(config)` 會傳回一個帶有您設定的新引擎。原本的引擎保持不變，因此預設組態（preset）只是一個您可以匯出與共用的值。

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

預設組態可以彼此組合，因為 `.with()` 的結果同樣具有 `.with()`：

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

相同的呼叫也能選取目標，這正是讓預設組態成為特定環境專用組態的方式：

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## 包裝函式 {#wrappers}

若要新增行為而非組態，請包裝 `$`。它是一個普通的函式，因此包裝函式也是一個普通的函式。

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

對於非單一命令層級的操作——例如部署步驟、健康檢查、發佈作業——請撰寫一個接收引擎的普通非同步函式。如此一來，它就能在不知道實際取得哪一個環境的情況下，對每個環境運作：

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

這個簽章——接收一個引擎、傳回一個結果——就是完整的擴充模型。這也是為什麼為某個環境撰寫的步驟，可以原封不動地在另一個環境上執行。

## 事件 {#events}

引擎會針對命令、連線、傳輸與快取發出事件。您可以使用它們來進行日誌記錄、指標蒐集與稽核追蹤。

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

敏感值在事件發出之前就會經過遮罩處理，因此寫入日誌的監聽器不會洩漏出現在命令中的密碼。

### 事件名稱 {#event-names}

| 群組 | 事件 |
|---|---|
| 命令 | `command:start`、`command:complete`、`command:error`、`command:retry` |
| SSH | `ssh:connect`、`ssh:disconnect`、`ssh:execute`、`ssh:reconnect`、`ssh:key-validated`、`ssh:pool-metrics`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed` |
| Docker | `docker:run`、`docker:exec` |
| 檔案 | `file:read`、`file:write`、`file:delete`、`transfer:start`、`transfer:complete`、`transfer:error` |
| 連線 | `connection:open`、`connection:close` |
| 快取 | `cache:hit`、`cache:miss`、`cache:set`、`cache:evict` |
| 重試 | `retry:attempt`、`retry:success`、`retry:failed` |
| 暫存檔 | `temp:create`、`temp:cleanup` |

### 模式與篩選器 {#patterns-and-filters}

`onFiltered` 接受 `*` 萬用字元，以及一個用來決定監聽器是否執行的選用述詞（predicate）。

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

監聽器會針對每個事件進行強型別檢查，因此 `command:complete` 上的 `event.duration` 與 `ssh:connect` 上的 `event.host` 都會在編譯時期完成檢查。

## 全行程組態 {#process-wide-configuration}

`configure()` 會為預設的 `$` 設定預設值。請在啟動時呼叫一次。

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

盡可能優先使用 `$.with()`。`configure()` 會修改全域狀態，因此適合用於程式自身的進入點，而不適合用於函式庫。

若只想針對程式的某一部分而非整個程式變更組態，請使用 `within()`，它即使在並行任務之間也會將變更限制在自身的作用域內：

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## 自訂配接器 {#custom-adapters}

雖然存在 `$.registerAdapter(name, adapter)`，但 `BaseAdapter` 並非公開 API 的一部分，因此目前無法在此套件外部撰寫配接器。如果您需要 Xec 支援尚未涵蓋的環境，請提交 Issue 而不是繞過此限制——新增一個環境代表對核心合約的變更，應當作為合約變更進行審查。

若要執行 Xec 目前尚未提供配接器的工具，請按照[包裝函式](#wrappers)所示，在接收引擎的函式中包裝該工具自己的 CLI。這樣可以在不假裝該環境為原生支援的前提下，保持呼叫端介面的一致性。
