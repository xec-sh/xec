---
title: "コアコンセプト"
description: "コマンド、ターゲット、結果、およびオーケストレーションの境界を理解する"
slug: "/ja/docs/introduction/core-concepts"
locale: "ja"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# コアコンセプト {#core-concepts}

Xec の各レイヤーを結びつけるのは 4 つの概念です。実行コンテキストがターゲットを選択し、コマンドが作業を記述し、結果がその観測されたアウトカムを表し、ワークフローが次に何を行うかを決定します。

## 実行コンテキストとコマンド {#execution-engine}

`@xec-sh/core` の `$` がデフォルトの実行コンテキストです。タグ付きテンプレートとして呼び出すと `ProcessPromise` を返し、それを await するとコマンドが実行されて実行結果が生成されます。

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

補間された値は、選択されたシェル向けにエスケープされます。リテラルコマンド自体は信頼できる状態に保ってください。エスケープによって操作が認可されたり、パスが検証されたり、値がターゲットプログラムのオプションとして解釈されるのを防いだりすることはできません。必要に応じてプログラムの `--` 区切り文字を使用してください。

`.cd()`、`.env()`、`.timeout()` などのメソッドは実行を構成しますが、ツールをインストールしたりリモートマシンへファイルをコピーしたりすることはありません。

## ターゲットとアダプター {#targets}

アダプターは 1 つの環境向けの実行を実装します。

| ターゲット | コマンドが実行される場所 | 前提条件 |
| --- | --- | --- |
| Local | CLI / アプリケーションホスト | 実行可能ファイルと適切なローカル権限 |
| SSH | リモートホスト | 接続、認証情報、およびホストキー検証 |
| Docker | 既存または明示的に要求されたエフェメラルコンテナ内 | Docker デーモン / CLI およびコンテナまたはイメージ |
| Kubernetes | Pod 内 | `kubectl`、クラスターコンテキスト、および Pod 権限 |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

プログラマティック API の SSH では `username` を使用しますが、YAML のホスト定義では `user` を使用します。Docker コンテナ名は Docker ホストではなく、Kubernetes Pod 名はクラスターコンテキストではありません。コマンドとファイルシステムパスは、選択されたターゲットに属します。

## プロジェクト設定 {#configuration-system}

設定により、ターゲットとタスクに安定したプロジェクト名を付与できます。

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

`xec run runtime-version` を実行するか、POSIX シェルで `XEC_PROFILE=staging xec run runtime-version` のようにプロファイルを選択します。プロファイルは設定をマージするものであり、独立した権限スコープではありません。

実行デフォルトはトップレベルの `defaults` キーではなく `targets.defaults` 配下に置きます。優先順位については [設定リファレンス](../configuration/config-file.md) を、公開されているエグゼキューターの制限事項については [タスクリファレンス](../configuration/tasks/overview.md) を参照してください。

## 結果とエラー {#error-handling}

成功したコマンドは `stdout`、`stderr`、`exitCode`、`ok` を提供します。通常、コマンドは失敗時に reject されます。想定された 0 以外のコマンド終了を検査するには次のようにします。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` は前後の空白をトリムした stdout を返し、`.json()` は stdout を JSON としてパースします。空白の保持や独立した stderr が重要な場合は、完全な結果オブジェクトを使用してください。

ローカルのタイムアウトやネットワーク接続のクローズは、リモートの作用が完了したかどうかを確定するものではありません。その不確実性は、既知のコマンド失敗とは分けて扱ってください。読み取り専用の観測をリトライする場合と、データベースマイグレーションをリトライする場合とではポリシーが異なります。

タスク API も明示的な成功値を報告します。

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

ここで `check` はプロジェクトで定義されている必要があります。`tasks.run()` を await するだけでは成功をアサートしたことになりません。実行失敗は結果オブジェクト内に返される場合があります。

## シーケンス、ストリーム、並行処理 {#parallel-execution}

個別の `await` 式によって順序が確立されます。

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

パイプはあるコマンドの出力を別のコマンドの入力に接続するものであり、無関係なビルドコマンド間の依存エッジではありません。独立した作業には、上限付きの並行処理を使用してください。

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

ストリーミング、出力制限、およびバックプレッシャーについては、[実行エンジンガイド](../core/execution-engine/overview.md) を参照してください。出力のストリーミングは、すべてのバッファリング制限が無効になることを意味するわけではありません。

## リソースの所有権 {#connection-pooling}

設定済みのエンジンは、それが所有する操作の間は再利用し、操作が終了したら `finally` でその接続とリソースをクローズしてください。無関係な呼び出し元がまだ使用している間に、ヘルパーから共有エンジンを破棄してはいけません。

キャンセル時には、その操作自身のクリーンアップを適切に巻き戻す必要があります。クリーンアップを確認できない場合は、失敗または不明な結果（unknown outcome）を保持してください。ローカルクライアントがキャンセルされたことは、リモートコマンドが停止した証明にはなりません。

## ワークフローレイヤーの選択 {#architecture-overview}

- **Core** は既存のアプリケーションにコマンド実行を組み込みます。
- **Scripts** は TypeScript を使ってデータフロー、検証、クリーンアップを表現します。
- **YAML tasks** は簡潔なプロジェクトコマンドおよび順次・並列ステップに名前を付けます。
- **Dynamic commands** は引数、オプション、ヘルプを備えたプロジェクト CLI を公開します。
- **Ops pipelines/workflows/releases** はそれぞれのオーケストレーション契約を所有します。
- **Kit** は共有ターミナルインターフェースを提供します。

CLI によって注入されるグローバル変数は `xec` で実行されるスクリプト向けの便宜機能であり、単に Core をインポートしただけのプログラムにおけるアンビエントグローバルではありません。また、YAML タスクの補間はタグ付きテンプレートの引数エスケープとは異なります。

## 関連項目 {#see-also}

- [アーキテクチャ](./architecture.md): 実装とパッケージの責務
- [Xec を使うべき場面](./when-to-use.md): エントリーポイントの選択
- [ポータブルスクリプト](./portable-scripts.md): ランタイムとシェルの境界
- [タスク](../configuration/tasks/overview.md): 0.13.0 でサポートされている動作
