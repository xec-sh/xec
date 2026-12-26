---
sidebar_position: 5
title: "SSH 批次操作"
description: "在多部 SSH 主機上執行指令"
slug: "/zh-tw/docs/targets/ssh/batch-operations"
locale: "zh-tw"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH 批次操作 {#ssh-batch-operations}

## 概覽 {#overview}

Xec 並沒有專屬的「在 N 部主機上執行此指令」API。多主機執行是直接透過標準的 `Promise.all`/`Promise.allSettled` 搭配 `$.ssh(host)` 環境清單，或是使用 CLI 的 `xec on` 搭配目標模式（target pattern）來完成。（`$.batch()` 雖然存在但用途不同：它用於對單一目標並行執行一組指令字串或 `Command` 物件陣列，而且會直接傳回 `Promise`，不能作為標籤樣板函式呼叫——`$.batch(hosts)\`cmd\`` 是無效的。）

## 在每部主機上執行 {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

當你只想取得每部主機的結果，而不想處理被拒絕的 Promise 時，`.nothrow()` 通常比 `Promise.allSettled` 更適合：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## 限制並行數 {#limiting-concurrency}

對數百部主機直接執行 `Promise.all` 會同時開啟等量的 SSH 連線。請改以分塊（chunk）方式處理工作：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## 重試失敗的主機 {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` 會在單一主機的指令失敗時進行重試（請參閱 [SSH 概覽](./overview.md)）。請僅將重試機制用於效果可安全重複執行的操作。此處的 `command` 是由應用程式擁有的 Shell 腳本。若要只針對批次中失敗的主機進行重試，請檢查每一個已結算（settled）的結果。

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## 滾動／循序執行 {#rolling--sequential-execution}

對於不可同時套用到所有主機的變更，請依序執行並在首次失敗時停止：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

若希望某部主機失敗後仍繼續執行後續主機，請將迴圈主體包裹在 `try`/`catch` 中。

## 從 CLI 執行 {#from-the-cli}

`xec on` 會針對一或多個已組態的主機執行指令。包含 `*` 或 `{...}` 的目標模式會依據 `.xec/config.yaml` 中的 `targets.hosts` 進行展開：

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` 會在符合條件的主機間並行執行（預設最大並行數為 10，可透過 `--max-concurrent` 設定）；未指定時則會逐一執行。`--fail-fast` 會在有主機失敗後停止啟動新的主機（已在執行中的主機不會被取消）。目標模式只會比對主機名稱——不支援依標籤（tag）選取。

## 相關文件 {#related-documentation}

- [SSH 概覽](./overview.md) - `.retry()` 與其他單一指令鏈式方法
- [連線組態](./connection-config.md) - 扇出（fan out）至大量主機時的連線池大小設定
- [驗證](./authentication.md) - 個別主機的憑證設定
