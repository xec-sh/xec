---
sidebar_position: 1
title: "イントロダクション"
description: "ワークフローに合わせて Xec CLI、TypeScript 実行 API、タスク、またはオーケストレーションを選択する"
slug: "/ja/docs/introduction"
locale: "ja"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec は運用コマンドを再利用可能な TypeScript ワークフローへと変換します。ローカルでのチェックの実行、複数の SSH ホストの検査、コンテナー内でのコマンド実行、あるいはプロジェクト独自の CLI の構築が可能です。単一の実行 API がこれらすべてのターゲット間で出力、終了ステータス、およびエラーを一貫して伝達しますが、ターゲット側のシェル、権限、インストール済みツールは依然として重要です。

## エントリーポイントの選択 {#choose-an-entry-point}

| 目的のタスク | 使用する機能 | 理由 |
| --- | --- | --- |
| ホスト、コンテナー、または Pod 上でコマンドを実行する | [組み込み CLI コマンド](../commands/overview.md) | プログラムを書かずにターゲットを選択して実行できます。 |
| パース、条件分岐、クリーンアップとコマンドを組み合わせる | [TypeScript スクリプト](./quick-start.md) | 通常の制御フローと型付きの実行結果を利用できます。 |
| 既存のアプリケーション内部からコマンドを実行する | [`@xec-sh/core`](../core/execution-engine/overview.md) | CLI を導入せずにライブラリだけをインポートして使用できます。 |
| リポジトリに名前付きの反復可能なアクションを持たせる | [YAML タスク](../configuration/tasks/overview.md) | コマンドとそのパラメーターをプロジェクト設定内に保持できます。 |
| オプション、ヘルプ、洗練されたオペレーター向けインターフェースを提供する | [動的プロジェクトコマンド](../commands/custom/creating-commands.md) | `.xec/commands/` にコマンドを登録できます。 |
| 依存関係グラフ、マトリックス、またはリリースを調整する | [Ops](./ecosystem.md) | 所有するオーケストレーション API を通じて実行エンジンを構成できます。 |
| ターミナルアプリケーションを構築する | [Kit](../kit/index.md) | プロンプト、プログレス表示、フォーマット、キーボード操作を再利用できます。 |

これらは組み合わせ可能なレイヤーです。プロジェクトコマンドから Ops パイプラインを呼び出し、そのステップで Core を使用できます。また、タスクから既存のパッケージビルドツールを呼び出すこともできます。ターミナル、CI、AI エージェント向けにそれぞれ別の実装を用意する必要はありません。

## 観測可能な操作から始める {#your-first-script}

`@xec-sh/core` がインストールされたプロジェクトでは、この ESM スクリプトが現在の Git リビジョンと未コミットの変更を報告します。

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

`xec run inspect.ts` で TypeScript ファイルを実行するか、既存の TypeScript アプリケーションで Core をインポートします。[クイックスタート](./quick-start.md)では、インストールからファイル作成、コマンド実行までの一連の手順を確認できます。

## コマンドを実行する場所を選択する {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Docker 実行はコンテナー内部で行われ、Kubernetes 実行は Pod 内部で行われます。`kubectl rollout` のようなコマンドは、通常アプリケーション Pod 内ではなく、クラスター認証情報を持つオペレーターのマシン上で実行します。これらの境界については[ターゲット](../configuration/targets/overview.md)を参照してください。

## Xec が所有するもの {#-architecture}

Xec が所有するのは、コマンドの構築、ターゲットアダプター、および利用者が選択したワークフロー機構です。シェルコマンドからアプリケーションのデプロイポリシーを推論することはありません。コマンドが成功したとしても、それだけでサービスが準備完了であること、バックアップが復元可能であること、あるいはロールアウトが取り消し可能であることが証明されるわけではありません。

責務は適切なコンポーネントに委ねてください。

- パッケージの依存関係グラフとビルドキャッシュは、Turbo などのビルドツールが所有できます。
- 長時間稼働するアプリケーションのライフサイクルは、Omnitron やサービスマネージャーが所有できます。
- インフラストラクチャのあるべき状態は、プロビジョニングシステムが所有できます。
- Xec はこれらのツールをオーケストレーションし、その成果を単一のプロジェクトインターフェースを通じて可視化できます。

重要な変更を行う場合は、ワークフロー内でターゲット、期待される事前状態、受け入れチェック、およびリカバリー動作を定義してください。不確実なリモート結果が発生した場合は、同じ効果を繰り返す前に状態を照合してください。TypeScript の型とエスケープされた引数は助けになりますが、認可や状態検証の代わりにはなりません。

## 目的別にドキュメントを読む {#-next-steps}

- [インストール](./installation.md) と [クイックスタート](./quick-start.md): 最初のプロジェクトを実行します。
- [コアコンセプト](./core-concepts.md): 実行、ターゲット、および結果の仕組みを理解します。
- [Xec を使用するタイミング](./when-to-use.md): 適切なレイヤーと境界を選択します。
- [プロジェクトワークフローの設計](../guides/automation/workflow-design.md): スクリプトからプロジェクトインターフェースへと発展させます。
- [パッケージエコシステム](./ecosystem.md): アプリケーションに必要な API を選択します。
