---
title: "接続と障害"
description: "SSH 接続リース、キャンセル、およびリモート結果を管理し、不確実な操作の再実行を回避します。"
slug: "/ja/docs/ssh/connections"
locale: "ja"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# 接続と障害 {#connections-and-failures}

接続の成功は認証済みトランスポートを確立しますが、それ以降のコマンドをトランザクション化するわけではありません。接続の失敗、明示的なリモートの失敗、および応答がまったく受信されなかったケースを区別してください。

## 接続の所有権 {#connection-ownership}

各 `SSHClient` は 1 つのトランスポートを所有します。同時実行される `connect` 呼び出しや、アクティブな接続の置き換えは拒否されます。使い終わったら `dispose()` を呼び出してください。これにより、上限付きの強制クリーンアップを伴うグレースフルなローカルクローズが開始されます。ただし、`dispose()` の呼び出しはリモートプロセスが停止したことの証明にはなりません。

独立した操作で認証済み接続を再利用する場合は、プールを使用してください。

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

リースには冪等な `release()` があり、2 回呼び出しても別の借り手の所有権を解放することはありません。容量には確立中の接続も含まれます。退役処理（Retirement）はアクティブな借り手の終了を待機し、アイドルクリーンアップが作業中の処理を中断することはありません。すべての容量が使用中または予約済みであり、一致する再利用可能な接続がない場合、`acquire` は `ENOBUFS` で失敗します。アクティブなリースを強制退去させたり、無制限のグローバルキューで待機したりすることはありません。明示的な `pool.dispose()` はプールに残っている接続とトンネルをすべて終了させるため、破棄する前にアクティブな操作の完了を待ってください。

プール識別子には、コールバック識別子、アルゴリズム、秘密鍵のバイト列を含めた認証および信頼ポリシーが含まれます。したがって、鍵ファイルをローテーションした後に、古い内容で認証された接続を借り出すことはできません。外部から渡されたソケットは排他的に扱われます。キャッシュされた接続を再度貸し出す前に、プールは現在のホスト信頼ポリシーを再検証します。既存のアクティブな操作が遡って取り消されることはありません。

## 期限とキャンセル {#deadlines-and-cancellation}

| 境界 | 制御 | 意味 |
| --- | --- | --- |
| 接続およびホスト検証 | `readyTimeout`、接続の `signal` | 確立とベリファイアの待機に上限を設定 |
| キュー待ちまたは実行中のコマンド | `exec(..., { signal })` | 受付または所有チャネルをキャンセル |
| コマンド要求の承認（Acknowledgement） | `channelOpenTimeoutMs` | サーバーによる要求受け入れの待機時間に上限を設定 |
| シェル、サブシステム、または転送要求 | `timeoutMs`、`signal` | オープン処理に上限を設定し、遅延応答を安全に処理 |
| SFTP アクティビティ | `operationTimeoutMs` | 無通信時間の上限を設定。進行があれば期限を更新 |
| SFTP 受付 | `maxPendingRequests` | 未処理のリクエスト数とストリーム数を制限 |

承認期限（acknowledgement deadline）はコマンドの実行時間タイムアウトではありません。希望するコマンド期限を指定するには `AbortSignal` を使用してください。コマンド送出前のキャンセルは `ABORT_ERR` を報告します。送出後に完了の根拠を失った場合は、`SSHOutcomeUnknownError` を報告します。ローカルチャネルを閉じても、リモートの書き込みやプロセスが取り消されたことを確定することはできません。

## 結果を明示的に処理する {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` は機械可読です。`SSHOutcomeUnknownError` は `outcome: 'unknown'` を持ち、元の原因を保持します。`SSHOutputLimitError` も同様に結果不明（unknown outcome）、ストリームとバイト数の上限、および制限付きの部分的な stdout/stderr を保持します。部分的な出力はアプリケーションデータとして扱ってください。機密情報が含まれる可能性があるため、無制限の診断ログに出力すべきではありません。

プールは接続確立時の `ECONNRESET` および `EPIPE` 障害をリトライできます。デフォルトでは 1 秒間隔で追加 3 回試行します。設定には `autoReconnect`、`maxReconnectAttempts`、`reconnectDelay` を使用します。送出済みのコマンドを再実行することは決してありません。認証の拒否、ホスト鍵の拒否、およびキャンセルは自動リトライ対象の一時的な権限障害ではありません。

## リソース制限 {#resource-limits}

デフォルトでは、クライアントは同時に 8 つのコマンドチャネルと最大 256 件の待機中リクエストを受け付けます。このバージョンではこれらのコマンド受付制限は固定値であり、他の種類のチャネルもサーバーのセッション容量を消費します。コマンド出力の保持量はデフォルトでストリームあたり 10 MiB です。要求オープン期限のデフォルトは 15 秒、SFTP 無通信期限のデフォルトは 30 秒で、サブシステムあたり最大 256 件の保留中リクエストおよびストリームを扱えます。大きな出力には保持を無効にしたストリーミングを使用し、下流のバックプレッシャーを損なわないようにしてください。

プールのデフォルト値は、10 接続、アイドル寿命 5 分、最大寿命 1 時間です。これらは受付および再利用のポリシーであり、リモートプロセスの実行期限ではありません。寿命をゼロに設定するとその特定の有効期限は無効になりますが、容量制限は無効になりません。

## 関連項目 {#see-also}

- [信頼と暗号化](./security.md)
- [チャネルとファイル](./channels-and-files.md)
- [コアのエラーハンドリング](../core/execution-engine/features/error-handling.md)
- [SSH ターゲットの信頼性](../targets/ssh/reliability.md)
