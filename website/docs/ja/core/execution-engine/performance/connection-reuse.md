---
title: "接続の再利用"
description: "操作のライフタイムを共有せずに SSH ハンドシェイクの繰り返しを回避する"
slug: "/ja/docs/core/execution-engine/performance/connection-reuse"
locale: "ja"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# 接続の再利用 {#connection-reuse}

関連する操作間で認証済みの SSH 接続を再利用します。キャンセル処理、出力、および完了の証跡は、コマンドごとに分離して維持します。

## 概要 {#overview}

接続の再利用方法はアダプターによって異なります:

- **SSH** は、認証情報と信頼ポリシーの完全な ID ごとにアクティブな接続をプールします。
- **Docker** と **Kubernetes** は、コマンドごとにネイティブ CLI を呼び出します。デーモン接続の再利用はそれらのツール側の仕組みであり、Xec のプールには属しません。
- **ローカル** 実行はプロセスを起動するため、再利用するトランスポート接続がありません。

今後の 0.13 実装では、SSH プーリングを `@xec-sh/ssh` に移行します。Core は重複する独自のプールを持たず、その単一の所有者を使用します。バージョンの境界、デフォルト値、失敗時の挙動については [コネクションプーリング](/ja/docs/core/execution-engine/features/connection-pooling) を参照してください。

## SSH コネクションプーリング {#ssh-connection-pooling}

### 自動再利用 {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

どちらのコンテキストも、同じエンジンおよび実質的に同一の接続 ID を共有します。コンテキストを作成した時点では接続は行われず、最初のコマンド実行時にトランスポートが開かれて認証されます。パスワード、鍵、エージェント、または信頼ポリシーが異なる場合は、別の接続になります。

### プール設定 {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

上限容量には、保留中の認証や長期間維持されるトンネルのリースも含まれます。ビジー状態のプールは、実行中の操作を強制終了して追い出すのではなく、新しい ID による接続を拒否します。最大有効期間（max-age）とアイドル時のクリーンアップは、接続が使用されなくなった時点で適用されます。以前の `multiplexing` 設定は OpenSSH のコントロールソケットを実装していなかったため、0.13 では拒否されます。

### プールの監視 {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` はコマンド数ではなく接続数をカウントします。再接続イベントは試行を通知するものであり、その成功を意味するものではありません。どちらのイベントもリモートでの変更が完了したことの証跡にはならないため、コマンドの結果を使用して未知の結果（unknown outcome）を調整してください。

## Docker と Kubernetes {#docker-and-kubernetes}

すべてのコマンドは個別の `docker exec`/`docker run` または `kubectl exec` 呼び出しとして実行されます。ターゲットコンテキストは可読性と共通設定のために活用し、SSH のような永続トランスポートを期待したり、これらのアダプターに存在しないプールを設定したりしないでください。

## ベストプラクティス {#best-practices}

関連する一連の作業ではエンジンを再利用し、作業の終了後に破棄（dispose）してください。また、同時実行数はサーバーの実際のキャパシティに合わせて制限してください。ハンドシェイクの失敗は、コマンドのレイテンシとは切り離して監視します。ウォームアップ済みの接続をコールドログインとしてベンチマークしたり、レイテンシ削減のためにホスト検証をバイパスしたりしないでください。0.13 では、プールから借用するたびに、保存されたホスト鍵が現在の信頼ポリシーに対して再検証されます。

## 実装 {#implementation}

- `packages/ssh/src/connection-pool.ts`: 接続とリスナーの所有権管理
- `packages/core/src/adapters/ssh/index.ts`: Core のコマンド/ストリーム/結果アダプター

## 関連項目 {#see-also}

- [コネクションプーリング](/ja/docs/core/execution-engine/features/connection-pooling)
- [パフォーマンス最適化](/ja/docs/core/execution-engine/performance/optimization)
- [SSH アダプター](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [並列実行](/ja/docs/core/execution-engine/performance/parallel-execution)
