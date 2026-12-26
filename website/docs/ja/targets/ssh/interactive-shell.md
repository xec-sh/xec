---
sidebar_position: 8
title: "インタラクティブ SSH シェル"
description: "キャンセル処理と上限付きシェルリクエストを備えた固定（ピン留め）済みインタラクティブ PTY に、既存の Xec SSHClient 接続を使用します。"
slug: "/ja/docs/targets/ssh/interactive-shell"
locale: "ja"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# インタラクティブ SSH シェル {#interactive-ssh-shells}

インタラクティブターミナルを構築する際は、既存の SSH 実装を直接インポートしてください。

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

この公開された 0.13.0 パッケージは、Core の SSH アダプターが使用しているものと同じクライアントおよびプールを所有しています。その公開境界については [ライブラリガイド](../../ssh/overview.md) を参照してください。

## 認証情報を送信する前にホストを固定する {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` は、認証を行わずに SHA256 ホストフィンガープリントを観測します。観測された値は、独立したソースと比較するまでは信頼されません。`sshHostFingerprint(rawPublicKey)` は、バイナリ公開鍵から同じ OpenSSH 形式のフィンガープリントを計算します。authorized key のテキスト行は、あらかじめ base64 からデコードしておく必要があります。

事前に検証済みのフィンガープリントを `connect` に渡します。

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

この例を使用する前に、両方の設定値があることを確認してください。ピン留めを指定しない場合、クライアントはデフォルトで厳格な known-host 検証を行います。独立した検証なしに `probeHostKey()` の結果を信頼されたピンとして直接割り当てないでください。

ピンが一致しない場合、認証前に `EHOSTKEY` で失敗します。`expectedHostFingerprint` は生の鍵をハッシュするため、カスタムの `hostVerifier` と組み合わせることはできません。レガシーな `hostHash` オプションは拒否されます。既存のアダプターユーザーは `hostKeyChecking` と `knownHostsPath` を維持できます。信頼ポリシーはプールキーに含まれ、再接続時にも保持されます。

## ライフサイクルとバイト処理 {#lifecycle-and-byte-handling}

`connect` は接続セットアップ用の AbortSignal を受け取ります。`requestShell` は独自の `{ timeoutMs, signal }` を受け取り、デフォルトのタイムアウトは 15 秒です。タイムアウト、アボート、または接続のクローズが発生すると、リクエストを拒否（reject）し、リスナーを削除し、遅延して到着したチャネルを破棄します。これらのオプションはセットアップに上限を設けるものであり、すでに確立されたシェルのライフタイムは呼び出し元が所有します。

`dispose()` はグレースフルな切断を要求し、1 秒のフォールバックを持ちます。`dispose(true)` は直ちに接続を破棄します。所有者が離脱した際や認可を失った際は、必ず破棄してください。対話型コマンドは、接続失敗後に自動的に再実行してはなりません。

ターミナル出力は、ストリーミングデコーダーまたはターミナルエミュレーターに到達するまでバイト列のまま保持してください。入力を受け付ける際は、チャネルのバックプレッシャーを使用してください。この API をリモートに公開するアプリケーションは、認可、ホスト信頼ストレージ、所有者ごとのセッション上限、出力上限、切断タイムアウト、および監査も実装する必要があります。Omnitron のターミナルサービスはそのようなコンシューマーの一例であり、これらのコントロールプレーンの関心事は Xec のトランスポート実装には属しません。
