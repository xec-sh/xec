---
title: "チャネルとファイル"
description: "明示的な所有権と境界付きのクリーンアップを備え、型付きの PTY、SFTP ストリーム、およびフォワーディングを使用する"
slug: "/ja/docs/ssh/channels-and-files"
locale: "ja"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# チャネルとファイル {#channels-and-files}

コマンド実行、インタラクティブターミナル、ファイル転送、およびポートフォワーディングは、すべて同一の SSH 接続実装を共有しています。リソースのライフタイムはそれを所有するコールバック内に留めるか、返されたハンドルを明示的に破棄してください。

## インタラクティブチャネル {#interactive-channels}

`withShell` はコールバックのライフタイムの間、PTY を所有します。戻る前にリモートチャネルが閉じるのを待機してください。リクエストタイムアウトはオープン処理のみに境界を設け、返されたチャネルの使用時間の境界はアプリケーション側で個別に制御します：

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

コールバックの外部で別の所有者がチャネルを必要とする場合は、`requestShell` を使用してください。このチャネルは stdout、stderr、リサイズ、およびシグナル操作を備えた型付きデュプレックスストリームです。シグナルの送信はリモートへのアクション要求であり、到達や終了を証明するものではありません。書き込みを行う前に error リスナーと終了リスナーを登録してください。リクエストの signal はオープン処理を中断しますが、ハンドオフ後はチャネルの所有者がその後のライフタイムを管理する必要があります。上記の例では、同じ signal を使用してクローズ待機の境界を設け、コールバックが解決または拒否された時点で `withShell` がチャネルを破棄します。

ターミナルアプリケーション向けの完全な接続例とピン留めされた公開鍵の例については、[インタラクティブ SSH](../targets/ssh/interactive-shell.md) を参照してください。

## SFTP ストリーム {#sftp-streams}

読み取りエラー、書き込みエラー、およびバックプレッシャーがすべて同じ所有者に届くように、Node のストリーム合成を使用してください：

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

デッドラインは合計時間に境界を設け、SFTP の非アクティブ制限は停滞したリクエストに境界を設けます。下流の通常のバックプレッシャーはネットワークの停滞とはみなされません。ダウンロードが中断されると、ローカルに不完全なファイルが残ることがあります。ファイルを公開する場合は、アプリケーションが所有する一時ファイルに書き込み、検証したうえで、アプリケーションが意図するコミット操作を実行してください。

コールバックによる所有権管理が適さない場合は、`requestSFTP` が型付きのコールバック / ストリームインターフェースを公開します。呼び出し元はそのサブシステムを終了または破棄する必要があります。セッションが閉じられると保留中の操作はすべて完了扱いとなり、遅れて発火したコールバックが所有権を復活させることはできません。

小さいファイルの場合、`sftp.readFile(path, options, callback)` はデフォルトで最大 64 MiB まで読み取ります。`maxBytes` オプションには 0 から 1 GiB までの整数を指定でき、ファイルを開く前にチェックされます。上限を超えると読み取りは失敗し、所有しているハンドルが閉じられます。この上限はサーバーが主張するファイルサイズではなく、実際に受信したバイト数に対して適用されます。より大きなファイルにはストリームを使用してください。転送ワーカー数とチャンクサイズには上限が設けられており、失敗したハンドル操作を同じパスに対して暗黙的にリトライすることはありません。

## 簡易転送 {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

`putFile` と `getFile` はどちらも**ローカルパスを第 1 引数**に取ります。個々の転送のデッドラインや SFTP 受け入れ制限を制御するには、`withSFTP` の内部で呼び出し、そのサブシステムを第 3 引数として渡してください。第 4 引数にはサブシステムのライフサイクルオプションではなく、転送オプションを指定します。これらの転送はデプロイメントトランザクション、内容検証、またはロールバックを提供するものではありません。書き込みの確認応答（acknowledgement）が成功しても、リモートファイルシステムにおける永続化が保証されたことにはなりません。サーバーとアプリケーションで必要な場合はサポートされている SFTP fsync 拡張機能を使用し、その実際の結果を検査してください。

ディレクトリ転送メソッドは空のディレクトリを保持し、シンボリックリンクや特殊ファイルを辿らず、パス結合の前に安全でないリモートエントリ名を拒否します。探索のデフォルト上限は最大深度 64、最大 10,000 エントリ（フィルタリングされたエントリもカウントに含みます）であり、これらはディレクトリオプションで設定できます。ダウンロード時は置き換え前に各ファイルをプライベートにステージングし、既存のシンボリックリンク宛先を拒否し、観測されたディレクトリ ID を確認します。操作中、宛先ディレクトリは呼び出し元によって排他的に所有されている必要があります。ポータブルなファイルシステム API では、別のローカルライターによる並行した親ディレクトリの置き換えに対して安全にすることはできず、ディレクトリ全体が 1 つのアトミックなトランザクションになるわけではありません。`mkdir` は SFTP を使用し、フォールバックとしてシェルコマンドを構築することはありません。

## フォワーディング {#forwarding}

| API | 所有権 |
| --- | --- |
| `forwardOut` | 呼び出し元が所有する発信 TCP チャネル |
| `forwardOutStreamLocal` | 発信 Unix ソケットチャネル |
| `forwardIn` / `forwardInStreamLocal` | `dispose()` と `closed` を持つ、確認応答済みのリモートリスナー |
| `SSHConnectionPool.tunnel` | ローカルリスナーとその接続リース |
| `SSHConnectionPool.reverseTunnel` | 専用接続およびリモートリスナーの所有権 |

StreamLocal の両メソッドには OpenSSH 互換のピアが必要です。デフォルトのベンダーチェックでは、ピアが OpenSSH 5 以降を通知している必要があります。また、ピアは Unix ソケットフォワーディングをサポートし、サーバー設定で許可している必要があります。

コマンドの自動化には、[Core のターゲット紐づきトンネリング API](../targets/ssh/tunneling.md) の使用を推奨します。プールの直接フォワーディングメソッドには、明示的な接続設定が必要です。

リモートリスナーのリクエストには、SSH レスポンス FIFO 内にアプリケーションリクエスト ID が存在しません。割り当ての確認応答を失った場合、その接続は無効化され、不明な結果（unknown outcome）が報告されます。暗黙的に 2 回目の割り当てを発行してはなりません。リモートリスナーを閉じる際は、アンバインドの確認応答を待機します。アンバインドが拒否された場合やタイムアウトした場合は、調停または意図的なリトライのために所有権が保持されます。

## 関連項目 {#see-also}

- [接続と失敗](./connections.md)
- [信頼と暗号化](./security.md)
- [Core におけるファイル操作](../core/execution-engine/features/file-operations.md)
