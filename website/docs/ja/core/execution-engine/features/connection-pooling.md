---
title: "コネクションプーリング"
description: "SSH 接続の上限付き再利用、同時リース、およびリカバリ"
slug: "/ja/docs/core/execution-engine/features/connection-pooling"
locale: "ja"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# コネクションプーリング {#connection-pooling}

SSH 認証はコストの高い処理です。同じ認証情報と信頼ポリシーを共有するコマンド間で認証済み接続を再利用しつつ、各操作のキャンセル処理やライフタイムは個別に管理します。

> 以下の所有権および厳格な信頼契約は、今後の 0.13 実装に関する説明です。公開済みの 0.12 では、スタンドアロンの `@xec-sh/ssh` パッケージの提供や、プールからの借用ごとの `known_hosts` 再チェックは行われません。

## 概要 {#overview}

`@xec-sh/ssh` は接続、上限付きの受付制御（admission）、リース、およびトンネルリスナーを所有します。Core の SSH アダプタはそのプールをコマンド実行とファイル転送に使用します。Core 側はシェルエスケープ、`sudo`、実行結果を担当し、2 つ目のプールは保持しません。

プールは 1 つのアダプタに属します。同じエンジン上で別のターゲットコンテキストを作成するのは低コストであり、そのプールを再利用できます。異なるエンジン間では接続は共有されません。

## SSH コネクションプーリング {#ssh-connection-pooling}

### 基本的な使い方 {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

まず、選択した `known_hosts` ファイルでサーバーの検証済み鍵を信頼登録してください。ターゲットには認証方式を宣言する必要があります。コンテキストの作成だけでは認証は行われません。

### プール設定 {#pool-configuration}

接続の所有権は各ターゲットではなく、アダプタ上で設定します。

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

上記はデフォルト値です。期間の単位はミリ秒です。`maxConnections` は正の整数である必要があり、保留中のハンドシェイク、アクティブな接続、アイドル状態の接続のすべてを含みます。上限に達すると、プールはアイドル接続を退避（retire）させることがありますが、アクティブな接続のみが残っている場合は `ENOBUFS` で受付を拒否します。空きを作るためにアクティブなコマンドを強制終了したり、キャパシティ待ちの無制限な待機キューを維持したりすることはありません。

`idleTimeout: 0` はアイドル退避を無効にします。`maxLifetime: 0` は経過時間によるローテーションを無効にします。定期クリーンアップは 1 分ごとに実行され、アクティブなリースを退避させることはありません。期限切れの接続は、最後のリースが解放されたときに閉じられます。`enabled: false` の場合は操作ごとに個別の接続を作成し、解放時に閉じますが、キャパシティ上限は引き続き適用されます。

### プールメトリクス {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` はコマンド数ではなく、1 つ以上のリースを保持している接続数をカウントします。`totalConnections` は確立済みのプールエントリ数をカウントします。保留中のハンドシェイクはキャパシティを消費しますが、まだ確立済みエントリとしてはカウントされません。スナップショットには `connectionsCreated`、`connectionsDestroyed`、`connectionsFailed`、`averageIdleTime`、`averageUseCount`、`lastCleanup` も含まれます。

すべてのリソースを閉じるには、所有しているエンジンを破棄（dispose）してください。ターゲットコンテキストには個別の `disconnect`、`warmPool`、`drainPool` といった操作はありません。

## 接続ライフサイクルイベント {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

再接続イベントは次回のハンドシェイク試行を通知するものであり、接続成功の受領証ではありません。オブザーバーは例外を投げないように実装してください。受付（admission）オブザーバーが失敗すると、その受付は解放され `SSH_OBSERVER_ERROR` が報告されます。バックグラウンドの監視失敗は、無関係なアクティブ作業を中断することなく、破棄（disposal）時に報告されます。

### ヘルスチェック {#health-checks}

プロトコルキープアライブによって切断されたトランスポートを検出します。ライブ接続を再利用する前に、クライアントは保存されたホスト鍵を現在の `known_hosts`、明示的なピン、またはベリファイアと照合します。失効または拒否された鍵は再接続せずに新規受付を停止し、既存のリースが完了した後にその接続を退避させます。後から信頼ファイルを編集しても、アクティブなリモート作業が暗黙のうちに中断されることはありません。

## マルチホストプーリング {#multi-host-pooling}

アイデンティティ（接続識別子）には、実質的な接続設定であるホスト、ポート、アカウント、認証マテリアル、エージェント識別子、アルゴリズム、検証ポリシーが含まれます。認証情報は内部キー内でハッシュ化され、メトリクスには露出しません。パスワード、鍵バイト列、信頼ポリシーが異なる場合は接続を共有できません。秘密鍵ファイルは取得のたびにサイズ上限付きで読み取られ、その正確なバイト列がアイデンティティと認証の両方に使用されるため、ファイルをローテーションすると接続アイデンティティも変化します。キャンセルシグナルはアイデンティティではなく操作に属します。

1 つのターゲットへの同時実行は、独立したリースを通じて接続を共有します。無関係なターゲットは、プールの上限まで独立して接続を取得します。

## パフォーマンス最適化 {#performance-optimization}

### 接続再利用パターン {#connection-reuse-patterns}

関連する一連の操作ではエンジンを生かしたままにしてください。コマンドごとにエンジンを再作成すると、認証コストの削減効果が失われます。一方で、信頼できる `finally` クリーンアップを備えた所有者にエンジンのスコープを限定し、ジョブの終了後にグローバルソケットを残さないようにしてください。

キャパシティは単なるコマンド数ではなく、同時に存在する異なる接続アイデンティティの数に基づいて決定してください。1 つの SSH 接続で複数のコマンドチャネルを運ぶことができますが、SSH サーバー側のチャネル上限は引き続き適用されます。

## 接続の多重化 {#connection-multiplexing}

SSH チャネルはプールされた接続上でコマンドや転送を多重化します。これは OpenSSH の `ControlMaster` ソケットを使用するものではありません。以前の `multiplexing` 設定にはランタイム実装が存在しなかったため、0.13 では削除され、値が指定されると拒否されます。実際の接続再利用には `connectionPool` を設定してください。

## エラーハンドリング {#error-handling}

`autoReconnect` は、コマンドがディスパッチされる前に確定的な `ECONNRESET` または `EPIPE` で失敗したハンドシェイクのみをリトライします。`maxReconnectAttempts` は追加試行の回数であり、`3` の場合は最大 4 回のハンドシェイクが許可されます。アボート、認証拒否、ホスト鍵拒否は決してリトライされません。

プールはディスパッチ済みのコマンドを再実行しません。確認応答の喪失、実行中コマンドのキャンセル、または期限切れにより、リモートの結果が不明（unknown）になることがあります。Core は `ExecutionOutcomeUnknownError` を報告し、`.nothrow()` を使用してもその不確実性が完了済みコマンド結果に変わることはありません。再試行を検討する前にリモートの影響を調整（reconcile）してください。[SSH の信頼性](/ja/docs/targets/ssh/reliability) を参照してください。

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

- 認証と検証済みの信頼設定を明示的に宣言してください。
- 関連する操作では 1 つの所有エンジンを再利用し、その破棄（disposal）を `await` してください。
- 同時に使用する異なるアイデンティティ数と長期トンネルに合わせてキャパシティを設定してください。
- リソース不足と障害を区別するために、メトリクスと実際の結果を使用してください。

### 非推奨事項 ❌ {#donts-}

- タイムアウトや応答の喪失を、リモート側の変更が失敗した証拠として扱わないでください。
- プールされた接続を再利用可能にするためにホスト検証を無効化しないでください。
- リークしたリースや閉じられていないトンネルハンドルを隠すためにキャパシティを増やさないでください。
- 所有しているエンジンがクリーンアップを完了する前にプロセスを終了しないでください。

## 実装の詳細 {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: 受付制御、リース、退避、およびトンネル。
- `packages/ssh/src/connection-identity.ts`: 実質的な認証および信頼アイデンティティ。
- `packages/ssh/src/connection-pool-metrics.ts`: プールスナップショット。
- `packages/core/src/adapters/ssh/index.ts`: コマンドおよび結果のアダプテーション。

## 関連項目 {#see-also}

- [SSH アダプタ](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [接続の再利用](/ja/docs/core/execution-engine/performance/connection-reuse)
- [SSH トンネリング](/ja/docs/targets/ssh/tunneling)
- [エラーハンドリング](/ja/docs/core/execution-engine/features/error-handling)
