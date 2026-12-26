---
sidebar_position: 3
title: "セキュリティベストプラクティス"
description: "Xec の認証情報、コマンド境界、および検証済みリモートターゲットの適切な運用"
slug: "/ja/docs/guides/advanced/security"
locale: "ja"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# セキュリティベストプラクティス {#security-best-practices}

## 課題 {#problem}

自動化処理は、それを実行するアカウントの権限を引き継ぎます。各コマンドを意図したターゲットに結び付け、アプリケーションの入力を検証し、認証情報を必要とする操作のみに限定する必要があります。

## 前提条件 {#prerequisites}

- Xec CLI およびそのパブリックパッケージ
- 操作に必要な権限を持つアカウント
- リモートターゲット用の独立して検証された SSH ホストアイデンティティ
- 環境に設定された認証情報プロバイダー

## 解決策 {#solution}

### コマンド診断情報 {#command-diagnostics}

Xec はコマンドエラー、キャプチャされた出力、およびイベントに含まれる認識済みの認証情報形式をマスクします。コマンドやその出力に現れる前に、ランタイムシークレットを登録してください。既存のシークレットマネージャーを使用して値を取得します。

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

デフォルトの環境プロバイダーは、このキーに対して `SECRET_SERVICE_PASSWORD` を読み取ります。診断情報のマスキングは登録された値を対象とします。プロセスメモリ、環境変数、外部プログラムへのアクセスは別途制限してください。

### ステップ 1: 安全な認証情報管理 {#step-1-secure-credential-management}

`SecretManager` は共通のプロバイダー契約を提供します。実装されているプロバイダー種別は `env`、`local`、`git` です。1 つを明示的に設定し、認証情報が欠落している場合は操作開始前に失敗させてください。環境プロバイダーは現在のプロセスの値を保持します。そのソースには、CI のシークレットストアや運用者が承認した認証情報環境を使用できます。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

ここではトークンは標準入力経由で Docker に渡されます。レジストリアカウントの権限は、必要なリポジトリと操作のみに制限してください。ローカルおよび Git プロバイダーのストレージには独自のキーおよびアクセス要件があります。[シークレットプロバイダー設定](../../ops/secrets.md)

### ステップ 2: 入力の検証とサニタイズ {#step-2-input-validation-and-sanitization}

コマンドはアプリケーション側で管理された操作から選択してください。入力は引数として渡し、サポートされている場合は実行可能ファイルのオプション終端記号（`--`）を使用してください。`shell: false` はローカルの引数ベクタをそのまま保持します。

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

シェルコマンドの場合、タグ付きテンプレート補間によってターゲットシェル向けに値がエスケープされます。シェル構文と実行可能ファイル名はスクリプト側が管理します。

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

ディレクトリに境界を限定したファイルアクセスでは、実パスを解決して包含関係を検証してください。以下の読み取りでは、チェック後に別のアクターがパスを差し替えられないよう、対象ディレクトリとその親ディレクトリが信頼されたアカウントによって所有されている必要があります。

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

コマンドタイムアウトと出力制限はリソース使用量に上限を設けます。これらはプロセスの権限範囲内で動作します。信頼できないプログラムを実行する場合は、OS サンドボックス、コンテナポリシー、または専用アカウントを使用してください。

### ステップ 3: 安全な SSH とリモート接続 {#step-3-secure-ssh-and-remote-connections}

独立して検証されたアイデンティティを登録した known-hosts ファイルを使用してください。Xec の厳格モードは未知の鍵や変更された鍵を拒否します。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

ホスト鍵の変更には、サーバーの信頼できる管理チャネルを通じた検証が必要です。`ssh-keyscan` は候補の鍵を収集できますが、独立した検証なしにその出力を受け入れると、テスト対象となっているネットワーク経路自体を信頼することになってしまいます。専用のデプロイ鍵を使用し、リモートアカウントの権限を制限してください。

### ステップ 4: 安全なファイル操作 {#step-4-secure-file-operations}

一時的な認証情報はプライベートディレクトリ内に作成し、排他作成を使用してクリーンアップを `await` してください。この例では、独自の新規ディレクトリにのみ合成の認証情報を書き込みます。

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

示されたパーミッションは POSIX ファイルシステムに適用されます。Windows では同等の ACL を設定してください。ファイルを削除するとディレクトリエントリが解放されます。スナップショット、バックアップ、ストレージデバイスに保持されたコピーを保護するには、保存時暗号化（encryption at rest）と鍵ライフサイクルポリシーが必要です。

### ステップ 5: 監査ロギングと監視 {#step-5-audit-logging-and-monitoring}

エンジンイベントを購読し、小さく明示的なスキーマを記録してください。Core はコマンドイベントをマスクします。アプリケーション側で追加するコンテキストには、認証情報や環境変数全体ではなく、識別子と結果のみを含めてください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

これらのレコードを環境のロギングサービスに転送し、保持期間、アクセス制御、配信監視を設定してください。

## ベストプラクティス {#best-practices}

- リモートターゲット、ホストアイデンティティ、デプロイ成果物を固定（ピン留め）してください。
- シークレット値は共有プロバイダーとマスキングフロー内に留めてください。
- 自動化処理には必要なスコープのみを持つ専用の認証情報を付与してください。
- 対象プログラムがサポートしている場合は、認証情報の受け渡しに標準入力を使用してください。
- コマンドが状態を変更する前に、パスと操作名を検証してください。
- プロセスの終了を `await` し、アプリケーションの結果状態を確認してください。

## よくある落とし穴 {#common-pitfalls}

コマンドのブロックリスト方式では、代替の構文や実行可能ファイルが利用可能なまま残ります。許可された操作を定義し、その引数を検証してください。任意のコードを実行する場合は、OS またはコンテナの境界で分離を強制してください。

トランスポートのタイムアウトにより、リモート変更の結果が不明になることがあります。リトライを決定する前に、アプリケーションの永続状態を確認してください。[エラーハンドリング](./error-handling.md)

## トラブルシューティング {#troubleshooting}

### 問題: Permission Denied エラー {#issue-permission-denied-errors}

パーミッションを変更する前に、意図したアカウントとファイルパーミッションを確認してください。

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

所有された POSIX デプロイ鍵の通常のパーミッションは、`.ssh` が `0700`、秘密鍵が `0600` です。対象ファイルのみを調整してください。

### 問題: SSH 鍵認証の失敗 {#issue-ssh-key-authentication-failing}

鍵のパス、リモートユーザー名、検証済みホストエントリを確認してください。サーバーのアクセスポリシーでも同じアカウントと鍵を使用してください。

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### 問題: シークレットが見つからない {#issue-secret-not-found}

値を出力せずに存在有無を確認してください。

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

このプロバイダーは `SECRET_REGISTRY_TOKEN` を使用します。認証情報が別のプレフィックスやプロバイダーの下に保存されている場合は、プロバイダー設定を確認してください。

### 問題: 監査ログの肥大化 {#issue-audit-log-growing-too-large}

ログコレクターでローテーションと保持期間を設定してください。ローカルレコードを退避・削除する前に配信を確認し、デプロイのリカバリに必要なレコードは保持してください。

## 関連ガイド {#related-guides}

- [シークレットプロバイダー](../../ops/secrets.md)
- [エラーハンドリング](./error-handling.md)
- [サーバー管理](../infrastructure/server-management.md)
