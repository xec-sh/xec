---
sidebar_position: 4
title: "SSH トンネリング"
description: "SSH のローカルポートフォワーディングとリバースポートフォワーディング"
slug: "/ja/docs/targets/ssh/tunneling"
locale: "ja"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH トンネリング {#ssh-tunneling}

## 概要 {#overview}

SSH コンテキストは、ローカルフォワード（`ssh -L`）とリバースフォワード（`ssh -R`）の 2 種類のトンネルを公開しています。いずれも `@xec-sh/ssh` が所有し、今後の 0.13 リリースで Core アダプターを通じて公開されます。動的（ダイナミック）/ SOCKS フォワーディングや組み込みのジャンプホストチェーンは存在せず、アダプター内のどこにも実装されていません。

以下の例では、適切な鍵を保持して稼働中の SSH エージェントと、`known_hosts` 内の検証済みエントリが必要です。エージェントが不在でも暗黙的な認証は行われません。どちらのメソッドも必要に応じて接続を確立します。両方のフォワーディングは、異なるターゲットが同時にトンネルを開く場合を含め、SSH コンテキストのターゲットに直接バインドされます。事前準備用のコマンドは不要です。

## ローカルフォワーディング {#local-forwarding}

ローカルポートを、リモートホストから到達可能な宛先へフォワードします:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` は現在の状態を反映します。`tunnel()` が解決した時点で、トンネルはすでにリスンしています。以前の何もしない `open()` メソッドは 0.13 で削除されました。別のリスナーを作成するには新しいトンネルを開いてください。

同じホストを経由する複数のトンネルを含め、複数のトンネルを同時に開くことができます:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## ライフタイムとリカバリ {#lifetime-and-recovery}

各ローカルトンネルまたはリバーストンネルは、閉じるまでプールされた SSH 接続のリースを保持します。トンネルが開いている間、アイドルタイムアウトや最大有効期間（maximum-age）のクリーンアップによってその接続が破棄されることはありません。`connectionPool.maxLifetime` のデフォルトは 1 時間です。有効期間によるローテーションを無効にするには `0` に設定してください。ローテーションは、接続が使用されなくなったときに適用されます。

`await tunnel.close()` は冪等です。クライアントの受け付けを停止し、保留中のフォワードリクエストをキャンセルし、既存のフォワード済みソケットを破棄します。ハーフオープン状態のクライアントが独自の FIN を送信するのを待つことはありません。トンネルを放棄する際は明示的に閉じてください。基盤となる SSH トランスポートが失敗した場合も `closed` Promise が解決され、`isOpen` は `false` になります:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

各フォワード済みチャネルのオープンには 15 秒の期限があります。低レベルの `SSHClient.forwardOut` API はオプションの `{ timeoutMs, signal }` 引数を受け付けます。キャンセル、タイムアウト、またはトランスポートのクローズによりリクエストは拒否され、キャンセル後に返されたチャネルはすべて解放されます。閉じられたトンネルが暗黙的に再作成されることはありません。再接続やバックオフのポリシーを所有し、どの操作を安全にリトライできるかを判断するのは呼び出し元の責任です。

## リバースフォワーディング {#reverse-forwarding}

ローカルサービスをリモートホストから到達可能にします:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` のデフォルトは `0.0.0.0` ではなく `127.0.0.1` です。より広い範囲に明示的にバインドしない限り、リモートリスナーはループバック専用になります。ローカルサービスをリモートネットワーク全体に公開する動作はデフォルトではなく、明示的なオプトインが必要です。

リバーストンネルは、その SSH コンテキストのターゲットにバインドされます。異なるサーバー上の同じリモートポートは、同時に開かれた場合でも別個のリソースとして扱われます。事前にコマンドを実行する必要はありません。リバーストンネルは排他的な接続リースを所有するため、不確かなグローバル割り当てによって別のコマンドのトランスポートが無効になることはありません。ローカルフォワードと同様に `closed` を公開します。

リバースフォワーディングでは、`close()` はサーバーがリスナーの削除を確認応答した後に解決されます。また、ローカルのブリッジ用ソケットも破棄します。確認応答に失敗した場合は `isOpen` が `true` のまま残り、接続リースも保持されるため、同じハンドルでリトライしてください。応答のないクローズは、結果が未確認であるため 15 秒後に `ETIMEDOUT` で拒否されます。遅れて成功した確認応答は、引き続き `closed` を完了させます。SSH トランスポートが失われるとローカルリソースが解放され、`closed` が解決されます。これはローカルトンネルが使用不能になった証拠であり、切断されたサーバーがいつ損失を検知したかの証明ではありません。Xec がリバースリスナーを暗黙的に再接続することは決してありません。

低レベルの TCP および Unix リモートフォワード（`SSHClient.forwardIn` および `forwardInStreamLocal`）も同じ `dispose()` / `closed` 契約を使用します。ローカルフォワーディングのクローズはローカルリスナーを閉じることで確認されます。クローズに失敗した場合も、リトライが成功するかトランスポートが閉じるまで同様にリースを保持します。

## 関連ドキュメント {#related-documentation}

- [SSH 概要](./overview.md) - 基本概念とコマンド実行
- [接続設定](./connection-config.md) - トンネルが使用するプール済み接続
- [認証](./authentication.md) - トンネルが経由するホストへの接続
