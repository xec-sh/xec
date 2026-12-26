---
sidebar_position: 3
title: "SSH 接続設定"
description: "接続プーリング、タイムアウト、およびアダプター全体の SSH 設定"
slug: "/ja/docs/targets/ssh/connection-config"
locale: "ja"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH 接続設定 {#ssh-connection-configuration}

## 概要 {#overview}

設定には 2 つの異なるレベルが存在します。コマンドごとのオプション（`host`、`username`、`privateKey`、`hostKeyChecking` など）は[認証](./authentication.md)で扱われており、すべての `$.ssh({...})` 呼び出しに指定します。このページではもう一方のレベル、すなわち接続プールのサイジング、SFTP の並行性、sudo のデフォルトなど、プロセスが行うすべての SSH 接続に適用され、呼び出しごとではなく一度だけ設定されるアダプター全体の設定について説明します。

## 接続プーリング {#connection-pooling}

プーリングはデフォルトで有効です。同じ `$.ssh(...)` コンテキストを通じて同じホストへ行う呼び出しは、1 つの基盤となる接続を再利用します:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

接続はユーザー名、ホスト、ポート、**および**認証情報のフィンガープリント（鍵/パスフレーズ/パスワードをハッシュ化したもの — 平文で保存やログ出力されることはありません）ごとにプールされます。同じ `user@host` に対して異なる認証情報を持つ 2 つの呼び出しは、暗黙的に 1 つの接続を共有するのではなく、別々の接続を取得します。

### プールのデフォルト値 {#pool-defaults}

| 設定 | デフォルト | 意味 |
|---|---|---|
| `enabled` | `true` | プーリングのオン/オフ |
| `maxConnections` | `10` | アダプターインスタンスごとの上限 |
| `idleTimeout` | `300000`（5 分） | アイドル状態の接続はこの時間経過後にクローズされます |
| `maxLifetime` | `3600000`（1 時間） | アイドル状態の接続はこの時間経過後にリサイクル対象となります。アクティブなリースは保持されます |
| `keepAlive` | `true` | 一定間隔で keep-alive を送信します |
| `keepAliveInterval` | `30000`（30 秒） | 送信頻度 |
| `autoReconnect` | `true` | チェックアウト時に切断されていることが判明したプール接続を再接続します |
| `maxReconnectAttempts` | `3` | 諦めて新しい接続を開くまでの最大試行回数 |
| `reconnectDelay` | `1000` | 再接続試行間の基本遅延（試行回数に比例して増加） |

keep-alive は SSH トランスポートリクエストを使用します。リモートホスト上でシェルコマンドを実行することはありません。

### アダプター全体の設定の適用 {#applying-adapter-wide-configuration}

`.xec/config.yaml` にはターゲットごとのプール設定はありません — CLI のターゲットリゾルバ（`apps/xec/src/utils/command-base.ts`）は、設定されたターゲットから `$.ssh(...)` へ `host`、`username`、`port`、`privateKey`、`password`、`passphrase`、`hostKeyChecking`、`knownHostsPath`、および `env` のみを転送します。プール、SFTP、および sudo の設定は、プロセス全体に対してコード内で一度だけ設定します:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` はデフォルトの `$` インスタンスを置き換えるため、起動時に `$.ssh(...)` を使用する前に一度呼び出してください。同じプロセス内で複数の独立した設定を使用するには、代わりにアダプターを直接構築して登録してください:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### プールの動作 {#pool-behavior}

1. チェックアウトされた接続は `.isConnected()` でテストされます。切断されており `autoReconnect` がオンの場合、アダプターは新しい接続を開く前に再接続（最大 `maxReconnectAttempts` 回、試行ごとに遅延を増加）を試みます。
2. コマンドディスパッチ前の接続失敗はリトライできます。コマンドがサーバーに到達した可能性がある場合、中断された応答は呼び出し元に報告され、リトライ前に影響の整合性を確認できるようになっています。
3. バックグラウンドスイープが 60 秒ごとに実行され、`idleTimeout` を過ぎてアイドル状態の接続、`maxLifetime` を超えた接続、または切断が確認された接続をクローズします — 実行中のコマンドを持つ接続が使用中に破棄されることはありません。
4. 新しい接続が必要なときにプールが `maxConnections` に達している場合、最も長く使われていない（LRU）アイドル接続が破棄されて空きが作られます。

### メトリクス {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## タイムアウト {#timeouts}

独立した 2 種類のタイムアウトがあります:

- **コマンド実行タイムアウト** — 単一のコマンドが強制終了されるまでに実行できる最大時間。SSH コンテキスト上で `.timeout(ms)` を使って呼び出しごとに設定するか、`configure({ defaultTimeout: 30_000 })` でグローバルに設定します（30 秒が組み込みのデフォルトであり、SSH 固有ではなくすべてのアダプターで共有されます）。

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **接続/ハンドシェイクタイムアウト** — TCP+SSH ハンドシェイクの確立にかかる最大許容時間。SSH ターゲットに `readyTimeout` を設定するか、共有デフォルトとしてアダプターの `defaultConnectOptions` を使用します。

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

タイムアウトしたコマンドは、その接続をプールに戻して再利用するのではなくプールから削除します（呼び出し元がすでに所有していないチャネル上で書き込み中の可能性があるため）。

## SFTP の並行性 {#sftp-concurrency}

ファイル転送（`uploadFile`、`downloadFile`、`uploadDirectory`）は SFTP を使用し、無効化またはチューニングできます:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

`sftp.enabled: false` の場合、`uploadFile` / `downloadFile` / `uploadDirectory` は接続する代わりに `AdapterError` をスローします。

## トラブルシューティング {#troubleshooting}

| 症状 | 考えられる原因 | 変更すべき設定 |
|---|---|---|
| 接続がハングし、その後タイムアウトする | ファイアウォールまたはポートの誤り | `defaultConnectOptions.readyTimeout`、ポート番号の確認 |
| `HOST KEY VERIFICATION FAILED` | ホストが再構築された、または何者かが接続を傍受している | 信頼できるチャネル経由で新しいフィンガープリントを検証し、ピン留めされた鍵を置き換える |
| プールが枯渇し、コマンドがキューに溜まる | ファンアウトに対して `maxConnections` が低すぎる | `connectionPool.maxConnections` を引き上げる |
| すべてのコマンドが新しい接続を開く | プーリングが無効、接続設定が異なる、または接続が異常状態 | プール設定を調査し、認証およびエンドポイントオプションを一定に保つ |

## 関連ドキュメント {#related-documentation}

- [SSH 概要](./overview.md) - 基本事項とコマンド実行
- [認証](./authentication.md) - コマンドごとの接続および認証オプション
- [トンネリング](./tunneling.md) - プールされた接続を介したポートフォワーディング
- [バッチ操作](./batch-operations.md) - 複数のホストに対して一度に実行
