---
sidebar_position: 6
title: "安全な sudo パスワード処理"
description: "SSH アダプターが sudo パスワードを渡す仕組みと、各方式における実際のセキュリティ特性"
slug: "/ja/docs/targets/ssh/sudo-security"
locale: "ja"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# 安全な sudo パスワード処理 {#secure-sudo-password-handling}

## 概要 {#overview}

SSH コマンドに `sudo` を設定すると、コマンド*全体*が `sudo`（または `sudo -u <user>`）でラップされます。コマンド文字列内に自分で `sudo` を書いたり、`$.ssh()` にコマンドを別引数として渡したりしないでください。`$.ssh()` が受け取る引数はターゲットのみであり、コマンドはタグ付きテンプレートから渡されます。

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` は最初の `$.ssh({...})` 呼び出し（オブジェクト形式）でのみ設定できます。`.env()` や `.timeout()` のように後から追加する `.sudo(...)` チェインメソッドは存在せず、文字列の短縮形（`$.ssh('user@host')`）にも設定する場所はありません。

## パスワード配信方式 {#password-methods}

`sudo.passwordMethod` は、リモートホスト上の `sudo` にパスワードを届ける方法を選択します。`packages/core/src/adapters/ssh/index.ts` で検証された実際の動作は以下のとおりです。

### `'secure'`（推奨） {#secure-recommended}

ヒアドキュメントを使って**リモート**ホスト上の `/tmp/.xec-askpass-<random>` にワンタイムの askpass スクリプトを書き込み、`chmod 700` を設定して `SUDO_ASKPASS=<path> sudo -A` 経由でコマンドを実行した後、スクリプトを削除してコマンドの実際の終了コードを保持します。これらすべてを 1 回のラウンドトリップで行います。パスワードがリモートホスト上の `ps` やプロセスリスト出力に現れることはありません。

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'`（パスワード設定時のデフォルト） {#stdin-default-when-a-password-is-set}

`printf` を使って `sudo -S` にパスワードをパイプで渡します（`printf '%s\n' <password> | sudo -S sh -c '<command>'`）。アダプターは代わりに `'secure'` を推奨する `console.warn` を出力します。パスワードはリモートのシェルコマンド内に埋め込まれます。パスワードの受け渡しには `secure` を優先してください。

### `'echo'` {#echo}

現在の実装では、`'stdin'` とまったく同じ `printf ... | sudo -S` のパスを実行するため、両者の動作に違いはありません。後方互換性のためにのみ受け入れられる値として存在します。`'stdin'`、あるいはより望ましい `'secure'` を使用してください。

### `'askpass'` {#askpass}

`'secure'` と同じプライベートかつランダム化された askpass スクリプトおよびクリーンアップパスを使用します。

### `password` 未設定の場合 {#no-password-set}

`sudo.enabled` が `true` でも `password` が指定されていない場合、コマンドはパスワードの受け渡しを一切行わず、通常の `sudo sh -c '<command>'` として実行されます。SSH の exec チャネルには `sudo` がプロンプトを出せる対話型ターミナルが存在しないため、この実行が成功するのは対象アカウントがターゲット上で `NOPASSWD` sudo 権限を持っている場合のみです。

## 特定ユーザーとしての実行 {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

これにより `sudo -u postgres sh -c '<command>'` が生成されます。ユーザー名はリモートのコマンドラインに到達する前に `[A-Za-z0-9._][A-Za-z0-9._-]*`（最大 32 文字）で検証されます。そのため、`root; rm -rf /` のような値はクォートされて暗黙的に失敗するのではなく、即座に拒否されます。

## すべてのコマンドに対するデフォルト設定 {#setting-a-default-for-every-command}

すべての呼び出しで `sudo` を繰り返し指定するのを避けるには、コマンドごとではなくアダプター上で一度だけ設定します。

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

このアダプター設定レベルでは、フィールド名は（`passwordMethod` ではなく）`method` であり、さらに `'secure'` のエイリアスとして `'secure-askpass'` も受け付けます。どちらも上記で説明した同じコードパスを通ります。コマンドごとの `sudo.passwordMethod` 型では `'secure'` のみが公開されています。

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler`（`packages/core/src/adapters/ssh/secure-password.ts`）は汎用的なインメモリ認証情報ホルダーです。渡された値を AES-256-GCM で暗号化し、*ローカル*の askpass スクリプトを書き出すことができ、`dispose()` 時にバッファをゼロクリアします。上記の `'secure'` SSH sudo 方式向けにリモートの askpass スクリプトを構築するのはこれ**ではなく**、その方式はシェルヒアドキュメント経由でリモートホスト上に直接スクリプトを構築します。`sudo.secureHandler` は将来の互換性のために `SecurePasswordHandler` インスタンスを受け取りますが、現時点では渡しても SSH sudo の動作には影響しません。

実際に動作する API は以下のとおりです。

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

また、ログ出力前に文字列からパスワードを除去する静的メソッド `SecurePasswordHandler.maskPassword(command, password)` や、静的ヘルパー `generatePassword(length?)` / `validatePassword(password)` も利用できます。`getPassword(service)`、`promptPassword()`、あるいはキーチェーン統合は存在せず、対話セッションからの読み取りやプロンプト表示は行いません。

## セキュリティ上の考慮事項 {#security-considerations}

1. プロセスリストへの露出: `'stdin'` / `'echo'` はパイプ実行中にリモートのプロセステーブルを読み取れるものに対して一時的にパスワードを露出しますが、`'secure'` は露出しません。
2. シェル履歴: いずれの方式もコマンド引数として入力するのではなくパイプまたはスクリプトから読み取るため、リモートシェルの履歴ファイルにパスワードが書き込まれることはありません。
3. クリーンアップ: `'secure'` はラップされたコマンドが失敗した場合を含め、一時スクリプトを無条件に削除します。
4. 完全に自動化されたシナリオでは、sudo パスワードを渡すこと自体よりも、SSH 鍵と `NOPASSWD` sudoers エントリの組み合わせを優先してください。

## トラブルシューティング {#troubleshooting}

- **"sudo: no askpass program specified"** — リモートアカウントがプライベートな一時 askpass スクリプトを作成して実行できることを確認してください。
- **コマンドは成功したように見えるが何も起きない** — コマンド自体が `sudo` で始まっていないか確認してください。すでに `sudo` が付いたコマンドをラップすると `sudo sh -c 'sudo …'` が実行され、通常は動作するものの意図した挙動ではなく、パスワードプロンプト経路が二重になります。
- **対話的な `ssh` では動作するが Xec 経由では失敗する** — ここでの sudo コマンドは非対話型の exec チャネル経由で実行されます。TTY に依存するもの（対話的なパスワードプロンプトや TTY を要求する `sudo` ポリシー）には、平文のパスワードではなく `passwordMethod: 'secure'` または `NOPASSWD` エントリが必要です。

## 関連項目 {#see-also}

- [SSH の概要](./overview.md) - コンテキストにおける `sudo` フィールド
- [認証](./authentication.md) - 接続レベルの認証情報（sudo パスワードとは別の関心事）
- [接続設定](./connection-config.md) - `configure()` を通じたアダプター全体の設定
