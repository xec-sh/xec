---
sidebar_position: 3
title: "跨環境作業"
description: "在本機、SSH、Docker 與 Kubernetes 目標間共用具型別的步驟"
slug: "/zh-tw/docs/guides/infrastructure/multi-environment"
locale: "zh-tw"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# 跨環境作業 {#working-across-environments}

Xec 在本機行程、SSH 主機、Docker 容器與 Kubernetes Pod 之間採用同一套指令介面。先共用指令步驟，再於呼叫端點選擇目標。以下範例假設所提及的主機、容器與 Pod 皆已存在，且呼叫端擁有存取權限。

## 步驟即為接受引擎參數的函式 {#a-step-is-a-function-that-takes-an-engine}

共用步驟僅需可呼叫的指令介面；各目標內容（target contexts）則額外提供特定操作，例如 SSH 檔案傳輸或 Kubernetes 日誌讀取。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## 針對多個目標執行同一個步驟 {#running-one-step-against-many-targets}

`parallel` 會依宣告的並行數上限啟動延遲執行的指令（lazy commands）並等待其結果。唯讀的機群探測可藉此在單次執行中檢查每一個目標。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

預設的 `stopOnError: false` 會收集遭到拒絕的指令以及回傳非零結束代碼的結果。`.nothrow()` 可保留失敗指令的結果以供後續檢查。

### 指出失敗的目標名稱 {#naming-which-target-failed}

`results` 會保留輸入的順序。失敗項目中可能包含執行結果，或是在指令完成前所擲出的錯誤。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### 在第一個異常目標時停止 {#stopping-at-the-first-bad-target}

搭配並行數 `1` 與 `stopOnError` 可進行循序滾動部署。已經啟動的指令會等待其執行結束。請保持輸入指令為延遲執行狀態，以確保並行上限能控制它們的啟動時機。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## 重試不穩定的步驟 {#retrying-a-flaky-step}

`retry` 會使用 `isRetryable` 來分類指令結果。此範例針對特定的 curl 失敗重複執行唯讀的就緒請求。若發生結果未知的 SSH 連線中斷，該錯誤會傳遞給呼叫端進行檢查。

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

對於會變更狀態的操作，請先確認前一次嘗試的結果及其冪等性合約（idempotency contract），再決定是否重新執行。

## 彼此相依的階段 {#stages-that-depend-on-each-other}

對於簡短的指令碼，`await` 能明確表達執行順序。SSH 的公開傳輸方法會共用其目標組態與連線處理機制。

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

對於可重複使用的建置圖，請使用具備 `dependsOn`、並行控制、矩陣與快取組態的 Xec 任務。對於應用程式部署，請使用共用的部署操作並定義應用程式的健康檢查與回滾程序。參閱[任務組態](../../configuration/tasks/overview.md)、[部署操作](../../ops/deploy.md)

## 在目標間共用組態 {#sharing-configuration-between-targets}

建立一次已設定好的目標物件，再將其傳遞給需要它的各個步驟。

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` 會將組態作用域限定於單一非同步操作，包含其內部的並行任務。

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## 本機制未涵蓋的範圍 {#what-this-does-not-give-you}

特定應用程式的復原機制仍需明確宣告程序與健康檢查。已完成的指令僅能證明其自身的結束狀態；在將一次推出記錄為已接受前，請務必驗證實際部署的版本與服務狀態。持久性控制器可建立於這些指令、任務與部署 API 之上，同時自行保有應用程式登錄表與復原策略。
