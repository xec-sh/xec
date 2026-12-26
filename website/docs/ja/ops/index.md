---
sidebar_position: 1
sidebar_label: "概要"
title: "@xec-sh/ops — DevOps オペレーションライブラリ"
description: "デプロイ、パイプライン、ワークフロー、ヘルスチェック、検出をすべてライブラリとして提供"
slug: "/ja/docs/ops"
locale: "ja"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Ops は Node.js プログラムから直接使用することも、[Xec プロジェクトコマンド](../guides/automation/workflow-design.md) 内で同じ関数をインポートして使用することもできます。プロジェクトの入力を呼び出し側に置き、リポジトリ間で実装を共有してください。

## インストール {#installation}

pnpm 12 向けに [プロジェクトレジストリ](../introduction/installation.md#project-installation) を設定します。

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## モジュール {#modules}

| モジュール | 目的 | エントリポイント |
|--------|---------|-----------|
| [Deploy](./deploy) | 戦略とロールバックを備えたデプロイメント | `Deployer` |
| [Pipeline](./pipeline) | マトリックスビルドを備えた CI/CD パイプライン | `Pipeline` |
| [Workflow](./workflow) | DAG ベースのタスクオーケストレーション | `Workflow` |
| [Health](./health) | HTTP/TCP/コマンドのヘルスチェック | `HealthChecker` |
| [Discovery](./discovery) | Docker/K8s/SSH インフラストラクチャの検出 | `Discovery` |
| [Release](./release) | イミュータブルパッケージの準備と公開の調整 | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | ビルド済みサイトをルート契約に対してチェック | `@xec-sh/ops/site` |
| [依存関係監査](#design-principles) | すべての pnpm ロックファイルドキュメントを OSV に対してチェック | `@xec-sh/ops/audit` |
| [Retry](./retry) | バックオフ付きリトライポリシー | `RetryPolicy` |
| [Config](./config) | 構成管理 | `ConfigurationManager` |
| [Secrets](./secrets) | 暗号化シークレットストレージ | `SecretManager` |

## クイックサンプル {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

リモート操作では、SSH、Docker、または Kubernetes エグゼキューターを明示的にバインドしてください。デプロイメントターゲット名はラベルに過ぎず、ローカルエグゼキューターをリモート接続に変えるものではありません。[デプロイメントターゲットのバインディング](./deploy.md) を参照してください。

## プロジェクト操作の再利用 {#design-principles}

固定されたシーケンスには [タスク](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) を使用してください。複数のリポジトリで同じ検証が必要な場合は、プロジェクトコマンドからその公開 API を呼び出します。たとえば、次のオンラインチェックは作業ディレクトリからコミット済みの pnpm ロックファイルを読み取ります。

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

この監査には、現在のマシンにインストールされていない場合でも、パッケージマネージャーとプラットフォームパッケージが含まれます。パッケージ名とバージョンが OSV に送信されるため、プライベートパッケージ名での送信が許可されていることを確認してください。検出事項、不完全なレスポンス、またはネットワークエラーがあると操作は reject されます。Xec のチェックアウトでは、`pnpm exec xec verify --audit` がこのチェックを実行します。

[サイトの例](../guides/automation/workflow-design.md) は生成された HTML をオフラインでチェックします。pnpm ワークスペースのリリースでは、`@xec-sh/cli/release` の [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) を使用してワークフローとアーカイブポリシーを 1 度宣言してください。その実装は同じ Ops リリース API を使用しています。

## 共有ローカルビルドキャッシュ {#shared-local-build-caches}

`withKernelFileLock` は同じローカルロックファイルを使用してプロセスを直列化します。macOS の `lockf` と Linux の `flock` をサポートしています。その他のプラットフォームでは明示的なエラーが返されます。

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

親ディレクトリは現在のユーザーが所有し、プライベートなパーミッションを持っている必要があります。シンボリックリンク、ハードリンクされたロックファイル、および他のユーザーが書き込み可能なファイルは拒否されます。取得タイムアウトは秒単位で指定し、0 は即時試行を要求します。

開かれたファイル記述子はコールバックが完了するまでロックを保持します。プロセスが終了するとカーネルによって解放されます。すべての参加者が同じ inode を取得できるよう、操作の間もロックファイルはその場に保持してください。コールバックの結果および失敗は呼び出し元に伝播されます。

## スクリプトユーティリティ {#script-utilities}

Xec スクリプトは `@xec-sh/ops` によって公開されるものと同じユーティリティを受け取ります。

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

0.12.0 以降、`which` は非同期になりました。共通の実行エンジンを使用し、存在しないことが確定した場合にのみ `null` を返します。実行およびトランスポートの失敗は呼び出し元に伝播されます。`ps` もコマンドおよびパースの失敗を呼び出し元に報告します。

`parseArgs` は位置引数を `_` に保持し、`=` を含む値、負の数値、および `--` 以降の引数を保持します。その辞書にはオブジェクトプロトタイプがありません。`_` オプション名は位置引数用に予約されています。宣言されたオプションスキーマと短縮オプショングループを使用する場合は、Node の `util.parseArgs` を使用してください。
