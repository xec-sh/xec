---
title: "ポートフォワーディング"
description: "所有された SSH および Kubernetes フォワードを通じてリモートサービスへ到達する"
slug: "/ja/docs/core/execution-engine/features/port-forwarding"
locale: "ja"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# ポートフォワーディング {#port-forwarding}

フォワードは、ローカルリスナーを通じて 1 つのリモートサービスを公開します。SSH リバースフォワードは、SSH サーバー上のリスナーを通じてローカルサービスを公開します。操作が完了するまでハンドルを保持し、`finally` で必ずクローズしてください。

## 概要 {#overview}

- SSH ローカルトンネルは、リモートのホストとポートへ転送します。
- SSH リバーストンネルは、リモートリスナーからローカルのホストとポートへ転送します。
- Kubernetes フォワードは、`kubectl` を通じて特定の Pod ポートを公開します。

呼び出し元が返却されたアドレスを利用できる場合は、OS によって割り当てられたポートを使用してください。フォワードを使用するアプリケーション側でも、引き続きサービスの認証および準備状態の管理を担当します。

## SSH ポートフォワーディング {#ssh-port-forwarding}

### ローカルポートフォワーディング {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

返却されるハンドルは `localPort`、`localHost`、`remoteHost`、`remotePort`、`isOpen`、`closed` を公開します。`open()` はクローズ済みのローカルトンネルを再度開きます。

### リバースポートフォワーディング {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

ローカルサービスはすでに起動している必要があります。リモートリスナーのデフォルトはループバックです。デプロイのアクセスポリシーでその公開が求められている場合にのみ、別のアドレスにバインドしてください。

## Kubernetes ポートフォワーディング {#kubernetes-port-forwarding}

Pod API は `kubectl` が準備完了を報告するまで待機してからハンドルを返します。動的ポートを選択する場合を含め、返却されたポートを使用してください。

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

固定のローカルポートを使用するには、`pod.portForward(8080, 3000, options)` を使用します。フォワードは `localPort`、`remotePort`、`isOpen`、`open()`、`close()` を公開します。

## 複数のフォワード {#multiple-forwards}

一括でオープンする場合、別のオープンが失敗しても成功したハンドルを保持してください。遅延して成功したハンドルも確実にクローズできるよう、すべてのオープン結果を待機してからクリーンアップを行います。

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

同じ所有権ルールが複数の Pod フォワードにも適用されます。

## セキュリティ上の考慮事項 {#security-considerations}

リスナーをループバックにバインドし、SSH ホストの身元を検証し、Kubernetes のコンテキストと名前空間を固定してください。フォワーディングは、その SSH または Kubernetes アカウントの権限を通じてアクセスを許可します。宛先サービス自体の認証および認可ポリシーも併せて適用してください。

## ユースケース {#use-cases}

### データベースへのアクセス {#database-access}

返却されたリスナー経由でデータベースクライアントを使用します。この例では、承認されたパスワードファイルまたは認証情報環境を通じて `psql` の PostgreSQL 認証が設定されていることを前提としています。

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### リモート Pod のデバッグ {#debugging-a-remote-pod}

Pod のインスペクターを動的なローカルポートに公開し、オペレーターの作業が終わるまで開いたままにします。アプリケーション側で事前にインスペクターを有効にしておく必要があります。

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## サポートされていない機能 {#what-isnt-supported}

これらの API は、個別の固定宛先フォワードを扱うものです。SOCKS プロキシ、Kubernetes Service の選択、および自動再接続には追加の契約が必要です。再接続はトランスポートを変更し、アクティブなクライアントセッションを無効化する可能性があるため、アプリケーションは処理を再開する前に処理中のリクエストの結果を検査する必要があります。

## エラーハンドリング {#error-handling}

セットアップの失敗はオープン呼び出しを拒否（reject）します。セットアップ後は、クライアントリクエストまたはクローズされたトランスポートを通じて失敗が表面化する可能性があります。サービス操作とクリーンアップを 1 つの `await` スコープ内にまとめ、エラーをアプリケーション診断情報に保持してください。

### 自動ポート選択 {#automatic-port-selection}

SSH の `localPort` を省略するか `pod.portForwardDynamic(remotePort)` を呼び出すと、オペレーティングシステムがリスナーポートを選択します。オープン処理の Promise が解決された後に、実際に返されたポートを読み取ってください。固定ポートの指定は、そのポートがすでに使用中である場合に失敗する可能性があります。

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

- 各ハンドルを保持し、`finally` で `close()` を await する。
- リスナーを開いた後、宛先サービスを確認する。
- クライアント設定では返却されたポートを使用する。
- 明示的なデッドラインでセットアップおよびクライアントリクエストに上限を設ける。
- 複数のフォワードを同時に開く際は、成功したハンドルを追跡する。

### 非推奨事項 ❌ {#donts-}

- リスナーが準備完了しても、データベースやアプリケーションの健全性が証明されるわけではありません。
- トランスポートの失敗は、処理中の変更操作が拒否されたことを証明するものではありません。
- 一括オープンが失敗しても、すでに成功しているハンドルは自動的に閉じられません。

## 実装の詳細 {#implementation-details}

SSH コンテキストは共有の SSH アダプターを使用します。Kubernetes は `kubectl` に対して共通のローカルプロセスライフサイクルを使用し、その出力からフォワーディングの準備完了を確認します。各ハンドルは自身が作成したリスナーまたはプロセスを所有します。

## 関連項目 {#see-also}

- [SSH アダプター](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes アダプター](/ja/docs/core/execution-engine/adapters/k8s-adapter)
- [コネクションプーリング](/ja/docs/core/execution-engine/features/connection-pooling)
