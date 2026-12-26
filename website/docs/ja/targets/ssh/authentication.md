---
sidebar_position: 2
title: "SSH 認証"
description: "共通の Xec SSH 接続コントラクトを通じて鍵、エージェント、パスワード、および厳格なホスト信頼を設定します。"
slug: "/ja/docs/targets/ssh/authentication"
locale: "ja"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH 認証 {#ssh-authentication}

## 概要 {#overview}

Xec の公開版 0.13.0 API は、`@xec-sh/ssh` の単一の `SSHConnectionConfig` を使用します。Core は `$.ssh(...)` でその接続ポリシーを受け入れます。認証には、秘密鍵の内容またはパス、パスワード、エージェント、またはキーボード対話型ハンドラーを使用できます。ホスト認証は別個の要件であり、デフォルトでは厳格な既知ホスト検証（strict known-host verification）が有効になっています。

## 秘密鍵認証 {#private-key-authentication}

`privateKey` には鍵そのものを指定し、`privateKeyPath` にはファイルパスを指定します。どちらか一方のみを指定し、両方は指定しないでください。ファイルシステム API は `~` を展開しないため、ホームからの絶対パスを構築してください：

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH コンテナおよび暗号化されていない PEM 鍵は、検証と認証に同じデコーダーを使用します。暗号化された PEM/PKCS8 はネイティブパースの前に拒否されるため、代わりに境界設定された暗号化済み OpenSSH 鍵または SSH エージェントを使用してください。サポートされているアルゴリズムとサイズ/処理制限については、[信頼と暗号技術](../../ssh/security.md#keys-and-signing) に記載されています。PuTTY PPK およびレガシーな DSA 鍵は拒否されます。

### 使用前の鍵の検証 {#validating-a-key-before-use}

設定フォームやプロビジョニングツールで接続前にチェックが必要な場合は、SSH パッケージを使用してください。検証によってホストが認証されたり、鍵の使用が認可されたりするわけではありません。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` と `validatePublicKey` は非同期であり、実際の鍵データをデコードします。`validateSSHOptions` は接続入力と明示的な認証方法の有無をチェックします。認証では鍵を 1 回だけパースします。プールがトランスポートに渡す前に再度個別にパースすることはありません。

パーミッションチェックは暗号学的検証とは独立しています。POSIX チェックはグループ/その他のアクセスを拒否し、所有者が読み取り可能な通常ファイルであることを要求します。Windows ACL 保護にはプラットフォームに適したチェックが必要であり、POSIX ヘルパーによって非サポートとして報告されます。

## パスワード認証 {#password-authentication}

ターゲットを構築する前に認証情報を要求し、コマンド引数や診断出力に含めないようにしてください：

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

エージェントの場合は、そのソケットパスまたは型付きの `SSHAgent` 実装を指定してください。エージェントのフォワーディングはリモート側にその署名機能へのアクセスを許可するため、意図したターゲットに対してのみ `agentForward` を有効にしてください。`authHandler` は明示的な認証シーケンスを制御し、`tryKeyboard` と `onKeyboardInteractive` は対話型のチャレンジを処理します。

## ホスト鍵の検証 {#host-key-verification}

| 設定 | 効果 |
| --- | --- |
| `hostKeyChecking: 'strict'` | デフォルト：未知、変更済み、または失効した鍵を拒否する |
| `hostKeyChecking: 'accept-new'` | 未知の鍵を明示的に記録し、変更や失効は拒否する |
| `hostKeyChecking: 'off'` | ホスト認証を明示的に無効化する |
| `expectedHostFingerprint` | 独立して検証された SHA256 フィンガープリントを要求する |
| `hostVerifier` | アプリケーション提供の生の鍵に対する boolean/Promise ベリファイアを適用する |

明示的な信頼ファイルを使用する場合は `knownHostsPath` を設定してください。設定しない場合、クライアントは `~/.ssh/known_hosts` を使用します。ピン留め（`expectedHostFingerprint`）とカスタムベリファイアを組み合わせないでください。レガシーな `hostHash` オプションは拒否されます。アルゴリズム制約はサポートされていますが、ランタイムやパッケージポリシーがサポートしていないアルゴリズムを有効にすることはできません。

認証またはホスト鍵の拒否は自動的にリトライされません。`probeHostKey` を通じて観測された新しい鍵は、独立して検証されるまで信頼されません。初回使用時の書き込みリカバリーおよび失効時の動作については、[ホストの信頼](../../ssh/security.md#host-trust) を参照してください。

## セキュリティのベストプラクティス {#security-best-practices}

本番接続の前にホストの信頼をプロビジョニングしてください。秘密鍵とパスワードは適切な認証情報プロバイダーに保管してください。最小限の必要な権限を持つエージェントまたは鍵を優先してください。リモート操作で専用の認証情報を使用できる場合は、エージェントのフォワーディングを避けてください。

鍵のローテーションはプールの認証アイデンティティを変更します。ホストの信頼はキャッシュされた接続が再度貸し出される前に再チェックされますが、アクティブなセッションはファイル編集によってリモートで取り消されることはありません。アプリケーションの認可ポリシーに従ってそれらのセッションを終了してください。

SSH ログインと sudo は別個の境界です。sudo 認証情報の受け渡しについては [sudo セキュリティ](./sudo-security.md) で説明しています。

## 関連ドキュメント {#related-documentation}

- [SSH ライブラリ](../../ssh/overview.md)
- [接続設定](./connection-config.md)
- [対話型シェルとホストピン](./interactive-shell.md)
- [信頼と暗号技術](../../ssh/security.md)
