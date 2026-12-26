---
sidebar_position: 8
title: "SSH の信頼性と所有権"
description: "Xec が接続ポリシー、境界付き操作、および明確な失敗報告を管理します。"
slug: "/ja/docs/targets/ssh/reliability"
locale: "ja"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH の信頼性と所有権 {#ssh-reliability-and-ownership}

ターゲット指向の操作には `@xec-sh/core` を、対話型チャネルや完全な SFTP クライアントがアプリケーションに必要な場合は `@xec-sh/ssh` を使用してください。パブリック型、認証アダプター、および操作のライフサイクルは Xec に属します。アプリケーションは Xec が所有する SSH パッケージとそのコントラクトをインポートします。そのプライベートプロトコルは ssh2 に由来します。システムの SSH 実行ファイルや個別のトランスポート型は不要です。このページでは、公開されている 0.13.0 API について説明します。

## コマンドと不確定な結果 {#commands-and-uncertain-outcomes}

コマンドの成功には、終了ステータスまたはシグナルと、完了したチャネル配信が必要です。そのいずれかを持たずにチャネルが閉じた場合、`EXECUTION_OUTCOME_UNKNOWN`、`kind: 'outcome-unknown'`、および `recoverable: false` で失敗します。コマンド送出後に接続または確認応答（acknowledgement）が失われた場合も同様です。アダプターも `.retry()` もその操作を再実行しません。これにより、応答が失われただけの理由でデプロイやデータベース変更が二重に実行されるのを防ぎます。

接続の確立は送出前であればリトライできます。コマンドがまだ開始されていないため、明示的なチャネルオープン拒否も制限付き予算内でリトライ可能です。一度実行が開始された可能性がある場合は、その影響を検査するか、アプリケーションレベルの操作 ID と永続的なレシートを使用して復旧する必要があります。

`SSHClient.exec` は、デフォルトで保持する出力をストリームあたり 10 MiB に制限します。`maxBuffer` を設定するか、ストリーミングコンシューマーと併用して `collectStdout: false` / `collectStderr: false` を使用してください。UTF-8 出力はパケット組み立て後にデコードされ、`Buffer` 入力はそのバイト列をそのまま保持します。`AbortSignal` はキュー待ちの作業と実行中の作業の両方をキャンセルしますが、リモートプロセスやその子孫プロセスが終了したことを保証するものではありません。

## マネージドファイル転送 {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

同じリクエストオプションが `uploadFile`、`downloadFile`、および `uploadDirectory` に適用されます。`timeoutMs` はサブシステムのオープンを制限し、`operationTimeoutMs` はリクエストの無通信時間を計測します。転送の進捗によって無通信デッドラインは更新されます。キャンセルまたは停止したリクエストは、無関係な他の SSH チャネルを閉じることなく、その SFTP サブシステムを閉じて未処理のすべての操作を settle します。ストリームはコンシューマーのバックプレッシャーを尊重するため、開かれたアイドル状態のライターが、呼び出し側がまだ次のデータを供給していないという理由だけでタイムアウトすることはありません。

デフォルト値は、サブシステムのオープンが 15 秒、リクエストの進捗なしが 30 秒、サブシステムあたりの同時実行可能な未完了リクエスト/ストリーム数が 256 です。ファイル操作はクリーンアップまでプールされた接続を保持するため、アイドルプールのエビクションによって中断されることはありません。失敗したバッチは新しい作業の送出を停止し、サブシステムを解放する前にすでに送出済みの作業をドレインします。高レベルのディレクトリ転送は、部分的なコピーを成功として暗黙的に扱うのではなく、不完全な転送時に reject します。

書き込みが中断された場合は未知の結果（unknown outcome）が報告され、転送先にはすでにバイトデータが存在している可能性があります。転送は、アトミックな置換、スナップショット、再開可能なトランザクション、あるいは自動的なサーバー間レプリケーションではありません。リトライする前に、アプリケーションのポリシーに従って不完全な転送先を検証または削除してください。隠しファイルや空のディレクトリは含まれますが、シンボリックリンクや特殊ファイルはコピーされません。パス区切り文字を含むダウンロード対象ディレクトリ名は拒否されます。これらのヘルパーはファイルシステムのサンドボックスではなく、並行して変更されるローカルディレクトリにおけるシンボリックリンク置換から保護するものではないため、呼び出し側は依然として信頼できるローカル保存先を選択する必要があります。

## 接続とリバースリスナー {#connections-and-reverse-listeners}

`connectionPool.maxConnections` は、準備完了状態の接続**および進行中のハンドシェイク**の上限（デフォルト 10）を制限します。コマンド、転送、およびローカルトンネルは、接続がエビクトされる前にリースを取得します。上限に達した場合、Xec はアイドル状態の接続を置き換えることができますが、すべてのスロットがビジー状態の場合、新しい操作は `ENOBUFS` で失敗します。作業をキャンセルまたは完了させるか、明示的に予算を増やしてください。再利用を無効にした場合でも、接続の追跡と上限予算の適用は行われ、最後の操作の後に接続が閉じられます。`dispose()` は終端操作であり、保留中のハンドシェイクをキャンセルします。新しいライフサイクルには新しいアダプターを作成してください。

プール診断では、アクティブなリースを持つ接続をアクティブ、リースのない接続をアイドルとしてカウントします。SSH プロトコルのキープアライブは、ターゲット上でコマンドを実行せずに生存確認を行います。期限切れのアイドル接続と、それに対応するターゲットごとのロック状態は回収されますが、クリーンアップによってアクティブなロックキューが切り離されることはありません。

リバーストンネルは、他の操作と同じターゲット、認証情報、ホスト検証、および接続予算を使用する**専用接続**を所有します。これにより、不確定なグローバル SSH リクエストがコマンドや転送から隔離されます。`reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` は、サーバーによって確認されたポートを待機します。`timeoutMs` は認証後の割り当て確認応答を制限し、接続の `readyTimeout` が認証を制限します。キャンセルは接続の確立と割り当てに適用され、すでに返されたトンネルには適用されないため、そのトンネルは明示的に閉じてください。

`SSHClient.forwardIn(address, port, onConnection, request)` および `forwardInStreamLocal(path, onConnection, request)` は、同じデフォルトの 15 秒の確認応答デッドラインを使用します。サーバーからの明示的な拒否では、低レベル接続は再利用可能なまま残ります。送出後のタイムアウト、切断、またはキャンセルは `SSH_OUTCOME_UNKNOWN`（Core により `EXECUTION_OUTCOME_UNKNOWN` にマッピング）を報告し、その接続を無効化します。これは、リスナーがすでにリモートに存在している可能性があり、SSH のグローバル応答にはリクエスト ID がないためです。遅延して届いた応答でリスナーを復活させることはできません。クライアントを共有する低レベルの呼び出し側は、この接続全体の失敗を考慮する必要があります。リバースリスナーには専用のクライアントを使用してください。

`close()` の成功は、アンバインド確認応答を待機します。アンバインドが拒否された場合やタイムアウトした場合、ハンドルは所有されたままとなり、クローズをリトライできます。`closed` はトランスポートが消失したときにも resolve しますが、それは**ローカルの所有権**を解放するだけであり、ネットワーク分断中にリモート側が即座にクリーンアップされたことを証明するものではありません。結果が不明（unknown outcome）な割り当てを盲目的に繰り返さないでください。

## 対話型および高度なクライアント {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

このクライアントは、シェル、exec、サブシステム、TCP および Unix ソケットフォワーディング、リバースフォワーディング、SFTP ストリーム/ハンドル/メタデータ/拡張、キーボードインタラクティブ認証、ホスト鍵ピン留め、およびカスタムエージェントを提供します。ハードウェアベースまたはアプリケーション制御の署名者を実装するには `SSHAgent` をインポートしてください。Xec がそれをトランスポートに適合させます。`connection` はライフサイクルイベントのみを公開します。直接のトランスポート呼び出しは、`requestSubsystem`、`setNoDelay`、`denyNewSessions`、`requestSFTP`、フォワーディング、またはコマンドメソッドに置き換えてください。既存のクライアントを別のホストに接続する前に、まずそれを破棄（dispose）してください。`SSHAdapter.tunnel` および `reverseTunnel` を直接呼び出す場合は明示的なターゲット引数が必要です。ターゲットの自動バインディングには `$.ssh(target).tunnel(...)` を使用してください。事前にコマンドを実行しておいても、フォワーディング先が選択されることはなくなりました。

存在しないファイルと接続エラーを区別するには `stat` を使用してください。互換用の `exists` コールバックも、第 2 引数としてオプションのエラーを提供します。否定のブール値だけではファイルが存在しないことを確定できません。

## 単一の接続コントラクト {#one-connection-contract}

`$.ssh(...)`、`SSHAdapter` ターゲット、および `SSHClient.connect(...)` は、Xec の `SSHConnectionConfig` を共有します。エージェントソケットおよびプレーンな `SSHAgent` オブジェクト、キーボードインタラクティブハンドラー、明示的なホストフィンガープリント、アルゴリズム、およびハンドシェイクのキャンセルにおいて、トランスポートライブラリのインポートは不要です。アダプターのデフォルト値が共通ポリシーを提供し、定義されたターゲットオプションがそれを上書きします。

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

プール ID は、エージェント/コールバックの ID やアルゴリズム制約を含む有効な接続ポリシー全体をカバーします。鍵ファイルは取得前に読み取られるため、ローテーションされた鍵バイトが以前の接続を借用することはありません。外部から供給されたソケットは排他的のまま維持されます。キャンセルされた借用が既存の認証済みソケットを取得することはできません。コマンドのタイムアウトはそのチャネルをキャンセルし、失敗が繰り返された接続は残りのユーザーが終了した後に引退（retire）します。現在のホスト信頼性は再利用のたびに再検証されますが、エージェントや認証局を取り消してもアクティブな操作は遡及的に停止しません。それらのセッションはアプリケーションポリシーに従って破棄してください。

## 所有されたトランスポートとリリース成果物 {#transport-patches-and-release-artifacts}

プロトコルと低レベルライフサイクルは @xec-sh/ssh に属します。Core はそのパッケージに委譲しており、ルート専用の依存関係パッチ、トランスポートのバンドル、および特別な prepack コピーは削除されました。ソースの由来、具体的な修正点、および意図的な互換性変更については、[比較ページ](../../ssh/comparison.md) を参照してください。

SSH リリースゲートは、公開のために受け入れられた正確な Core および SSH アーカイブをインストールし、パブリック API、厳密な型宣言、および悪意あるピアに対する挙動をチェックします。開発用チェックアウトでは、同じコマンドで既存のビルドを 1 回パックできます。リリース準備（release preparation）ではすでにパック済みのファイルが供給され、受け入れ検査（acceptance）ではそれらを再ビルドまたは再パックしません。合成ネットワークチェックでは、Docker や実際のアプリケーション認証情報を使用せず、ループバックと外部デッドラインを使用します。

## 検証と限界 {#verification-and-limits}

ネイティブプロトコルテストでは、暗号処理、鍵、エージェントフレーミング、再鍵生成（rekeying）、チャネルクレジット、および SFTP 確認応答を検証します。ライフサイクルテストでは、欠落したコールバック、キャンセル、応答ロスト、制限付きキュー、およびファイルシステムパスをカバーします。OpenSSH 相互運用性フィクスチャは別個のスイートであり、必要なフィクスチャが利用できない場合はテスト合格ではなくセットアップ失敗となります。

これらは特定のシナリオに基づくチェックであり、あらゆるプロトコル欠陥が排除されていることを主張するものではありません。公開（publication）とフリートへの適用（fleet activation）には、個別の証跡および認可境界があります。

## 関連項目 {#see-also}

- [SSH ライブラリ](../../ssh/overview.md)
- [信頼性と暗号技術](../../ssh/security.md)
- [ssh2 との比較](../../ssh/comparison.md)
