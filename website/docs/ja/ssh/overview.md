---
title: "SSH ライブラリ"
description: "Xec のコマンド実行とは独立して、型付きの接続、チャネル、SFTP、およびフォワーディングに @xec-sh/ssh を使用します。"
slug: "/ja/docs/ssh/overview"
locale: "ja"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH ライブラリ {#ssh-library}

`@xec-sh/ssh` は、Xec Core が使用している接続およびプロトコルレイヤーです。ターミナル、ファイルマネージャー、転送サービス、あるいは SSH チャネルを直接所有する必要があるアプリケーションを構築する場合に使用してください。コマンドの自動化には [SSH ターゲット](../targets/ssh/overview.md) を使用してください。Core では引数エスケープ、作業ディレクトリ、環境変数、sudo ポリシー、および共通の実行結果が追加されます。

**利用可能バージョン:** `@xec-sh/ssh` は Xec 0.13.0 から公開されています。このガイドを使用する際は、そのバージョン以降をピン留めしてください。Xec 0.12.0 にはこの SSH パッケージは含まれていません。

## 1つの接続から始める {#start-with-one-connection}

次の例では、ソケットがすでに設定されているエージェントを使用します。事前に、独立して検証されたサーバーキーを `~/.ssh/known_hosts` にプロビジョニングしてください。

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` はリモートサーバーによって解釈される完全なコマンド文字列を受け取ります。その文字列に挿入された任意のテキストをエスケープすることはありません。動的な引数には Core のタグ付きテンプレートを使用してください。返却される出力では空白文字が保持されます。リモートの 0 以外の終了は結果として返されますが、完了確認応答が失われた場合は明示的な不明な結果（unknown-outcome）エラーで reject されます。

## 所有 API の選択 {#choose-the-owning-api}

| 目的 | 公開エントリーポイント |
| --- | --- |
| クォート済み引数と共通結果でコマンドを実行する | `@xec-sh/core` の `$` |
| 1 つの接続とそのチャネルを所有する | `@xec-sh/ssh` の `SSHClient` |
| 上限付きキャパシティで認証済み接続を共有する | `SSHConnectionPool` |
| 接続せずにキーを検証する | `SSHKeyValidator` |
| 明示的なホスト信頼を検査または維持する | `KnownHostsVerifier` と `sshHostFingerprint` |
| アプリケーション制御の署名を実装する | `SSHAgent` |
| デプロイおよびリカバリ可能なワークフローをオーケストレートする | `@xec-sh/ops` |

このパッケージは、認証、ホスト信頼、多重化、チャネル制限、SFTP、フォワーディング、およびトランスポートのクリーンアップを所有します。Core は 2 つ目のプールやプロトコルラッパーを保持する代わりにこの実装を利用しています。プロトコル内部実装には公開パッケージエクスポートはありません。

## ランタイム契約 {#runtime-contract}

Node.js の最低バージョンは 20.19.0 です。実装には ESM と標準の `node:crypto`、`node:net`、`node:fs`、`node:stream` API を使用しています。C++ アドオン、NAN 依存関係、WASM 暗号化、インストール時のコンパイルは含まれていません。

Bun と Deno はそれぞれの Node 互換 API を使用するため、利用するリリースでの相互運用性検証が必要です。アルゴリズムの利用可能性はバージョン番号から推測するのではなく、実際のランタイム機能から検出されます。機能が欠落している場合、そのアルゴリズムはネゴシエーションから除外され、より弱い代替手段を選択することはありません。

これはクライアントライブラリです。SSH サーバーを公開したり、OpenSSH の設定ファイルインタプリターを再現したり、ブラウザ向け SSH トランスポートを実装したりするものではありません。プライベート実装テストは、すべてのオペレーティングシステムやサーバーを認定するものではありません。

## 関連項目 {#see-also}

- [接続と失敗](./connections.md)
- [チャネルとファイル](./channels-and-files.md)
- [信頼と暗号](./security.md)
- [ssh2 との比較および移行](./comparison.md)
