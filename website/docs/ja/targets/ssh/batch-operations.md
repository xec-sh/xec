---
sidebar_position: 5
title: "SSH バッチ操作"
description: "複数の SSH ホストにまたがるコマンド実行"
slug: "/ja/docs/targets/ssh/batch-operations"
locale: "ja"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH バッチ操作 {#ssh-batch-operations}

## 概要 {#overview}

「N 台のホストでこのコマンドを実行する」ための専用 API はありません。複数ホストでの実行は、`$.ssh(host)` コンテキストのリストに対する通常の `Promise.all` / `Promise.allSettled`、またはターゲットパターンを指定した CLI の `xec on` で行います。（`$.batch()` は存在しますが無関係です。これは単一ターゲットに対してコマンド文字列または `Command` オブジェクトの配列を並列化するものであり、タグ付きテンプレートとして呼び出すのではなく直接 `Promise` を返します。そのため `$.batch(hosts)\`cmd\`` のようには動作しません。）

## すべてのホストで実行する {#running-on-every-host}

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

Reject された Promise をアンラップせずに全ホストの結果だけを取得したい場合は、通常 `Promise.allSettled` よりも `.nothrow()` の方が適しています。

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## 同時実行数を制限する {#limiting-concurrency}

数百台のホストに対して `Promise.all` を実行すると、その数だけ SSH 接続が同時に開かれます。代わりに作業をチャンクに分割してください。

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

## 失敗したホストを再試行する {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` は、失敗時に単一ホストのコマンドを再試行します（[SSH 概要](./overview.md)を参照）。再試行は、その効果を安全に繰り返せる操作にのみ使用してください。ここでの `command` はアプリケーション側で管理されるシェルスクリプトです。バッチ内で失敗したホストのみを再試行するには、すべての settled 結果を確認してください。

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

## ローリング / 順次実行 {#rolling--sequential-execution}

すべてのホストへ同時に適用してはならない変更では、順番に実行し、最初の失敗で停止します。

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

1 つのホストが失敗しても後続のホストを実行し続けたい場合は、ループ本体を `try`/`catch` で囲んでください。

## CLI からの実行 {#from-the-cli}

`xec on` は、設定済みの 1 つまたは複数のホストに対してコマンドを実行します。`*` または `{...}` を含むターゲットパターンは、`.xec/config.yaml` の `targets.hosts` に対して展開されます。

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` は、一致したホスト間で並列実行します（デフォルトの最大同時実行数は 10、`--max-concurrent` で変更可能）。指定しない場合、ホストは 1 台ずつ順番に実行されます。`--fail-fast` は、1 台が失敗すると新しいホストの起動を停止します（すでに実行中のホストはキャンセルされません）。ターゲットパターンはホスト名に一致します。タグベースの選択機能はありません。

## 関連ドキュメント {#related-documentation}

- [SSH 概要](./overview.md) - `.retry()` およびその他のコマンドごとのチェーンメソッド
- [接続設定](./connection-config.md) - 多数のホストへファンアウトする際のプールサイズ設定
- [認証](./authentication.md) - ホストごとの認証情報
