---
sidebar_position: 1
title: "SSH ターゲットの概要"
description: "コネクションプーリング、sudo、トンネリングを備えた SSH 経由のリモートコマンド実行"
slug: "/ja/docs/targets/ssh/overview"
locale: "ja"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH ターゲットの概要 {#ssh-target-overview}

## 概要 {#overview}

SSH ターゲットは、Xec のコネクションプール、ホスト検証、コマンドライフサイクル、SFTP、およびポートフォワーディング API を通じてリモートホスト上でコマンドを実行します。公開された 0.13.0 アダプターは、接続とプロトコルのライフタイムを [SSH ライブラリ](../../ssh/overview.md) に委譲します。ディスパッチ前の接続失敗はリトライできますが、失われたコマンド応答を安全にリプレイすることはできません。[SSH の信頼性と所有権](./reliability.md) を参照してください。

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## ターゲット設定 {#target-configuration}

`.xec/config.yaml` に定義されたターゲットは、CLI（`xec on`、`xec in`、スクリプト内の `$target`）によって厳密に以下のフィールドへと解決されます — ターゲットの YAML 内のそれ以外の設定は接続に転送されません。

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

コネクションプーリング、sudo、および SFTP の同時実行数はターゲットごとの YAML 設定ではなく、プロセス全体のアダプター設定です。[接続設定](./connection-config.md) を参照してください。

## コマンド実行 {#command-execution}

`$.ssh(target)` は呼び出し可能なコンテキストを返します。テンプレートリテラルで呼び出すと SSH 経由で実行され、呼び出し前にメソッドをチェーンすることでコマンドを設定できます。

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

これらの各メソッドは新しいコンテキストを返すため、`$.ssh(target).cd('/app').timeout('30s')` のように組み合わせることができます。タイムアウトにはミリ秒または期間文字列を指定します。

ターゲットコンテキストはタグ付きコマンド実行と流暢な（fluent）コマンド設定を共有します。ステップがコマンドを実行するだけでよい場合は、コマンド関数を受け入れるようにしてください。

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

その上で、SSH コンテキストは SSH だけが提供できる `.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()`、`.downloadDirectory()` を追加します。これらは `.with()` の後も維持されるため、ターゲットを設定してもそれを選んだ理由である機能が失われることはありません。

### ストリーミング {#streaming}

コンテキストを呼び出して返されるオブジェクトは通常の `ProcessPromise` です。

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## ファイル転送 {#file-transfer}

SFTP 操作は独立したクライアントではなく、SSH コンテキストのメソッドとして提供されます。

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

ディレクトリ転送は、`validate` コールバックで除外しない限り、空のディレクトリを保持し隠しファイルを含みます。シンボリックリンクと特殊ファイルは走査およびコピーされません。SFTP はアダプター全体で無効化できます（`sftp: { enabled: false }`）。[接続設定](./connection-config.md) を参照してください。

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

`sudo.enabled` を設定すると、コマンド全体が `sudo`（または `sudo -u <user>`）でラップされます — 記述するコマンド自体を `sudo` で始めるべきではありません。パスワードの指定方法とそれらの実際のセキュリティ特性については、[安全な Sudo パスワード処理](./sudo-security.md) を参照してください。

## ポートフォワーディング {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

ダイナミック（SOCKS）フォワーディングやジャンプホストの多段チェーンはありません — サポートされている 2 種類のトンネルが実際に何を行うかについては、[トンネリング](./tunneling.md) を参照してください。

## エラーハンドリング {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

アダプターによってスローされるすべてのエラーは `ExecutionError` を継承しており、安定した `.kind`（`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`）および `.recoverable` ゲッターを持ちます — バージョン間で変化する `.message` ではなく、`.kind` で分岐してください。`error.code` は `'CONNECTION_FAILED'` のような固定文字列であり、OS の errno ではありません。`ConnectionError` の場合、errno（`ECONNREFUSED` など）は `error.originalError` に格納されます。

完了を確認できないコマンドは `kind: 'outcome-unknown'` および `recoverable: false` で失敗します。Xec は `.retry()` を通じた場合を含め、それをリプレイしません。明示的なリトライを行う前に、リモートへの影響を確認してください。キャンセルやチャネルのクローズは、デタッチされたリモートプロセスの終了を証明するものではありません。

## イベント {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

その他の実際のイベント：`ssh:disconnect`、`ssh:execute`、`ssh:key-validated`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed`、さらにアダプターに依存しない `connection:open` / `connection:close`。

## インタラクティブターミナル {#interactive-terminals}

[インタラクティブ PTY シェル](./interactive-shell.md)、独立して検証されたホストピン、キャンセル可能なセットアップ、および制限付きのシェルリクエストには、`@xec-sh/ssh` の既存の `SSHClient` クラスを使用してください。

## 関連ドキュメント {#related-documentation}

- [認証](./authentication.md) - パスワードおよび秘密鍵認証、ホスト鍵検証
- [接続設定](./connection-config.md) - プーリング、タイムアウト、アダプター全体の設定
- [トンネリング](./tunneling.md) - ローカルおよびリバースポートフォワーディング
- [バッチ操作](./batch-operations.md) - 複数ホスト間でのコマンド実行
- [安全な Sudo パスワード処理](./sudo-security.md) - sudo パスワードの受け渡し方法
- [SSH アダプター API](../../core/execution-engine/adapters/ssh-adapter.md) - API リファレンス
