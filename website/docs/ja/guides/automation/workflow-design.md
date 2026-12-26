---
title: "プロジェクトワークフローの設計"
description: "タスクやコマンドを選択し、Ops で生成サイトを検証し、ワークスペースのビルドグラフを再利用します。"
slug: "/ja/docs/guides/automation/workflow-design"
locale: "ja"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# プロジェクトワークフローの設計 {#design-a-project-workflow}

まず開発者が必要とする結果から始めます。[カタログチェック](./first-automation.md) では、1 つのテストと 1 つのタスクで十分です。ストアがワークスペースへと成長したら、`xec run check` をエントリーポイントとして維持し、どのパッケージをテストするかの判断はワークスペースツールに任せます。

## エントリーポイントの選択 {#choose-an-entry-point}

| プロジェクトに必要なもの | 適切な配置場所 |
| --- | --- |
| 期限付きの命名されたコマンド | [`.xec/config.yaml`](../../configuration/overview.md) 内のタスク |
| 既存のアプリケーションやテスト内の子プロセス | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| 結果から次のアクションを計算する TypeScript コード | [`xec run`](../../commands/built-in/run.md) で実行するスクリプト |
| プロジェクト固有のオプションとヘルプ | `.xec/commands/` 内の[カスタムコマンド](../../commands/custom/creating-commands.md) |
| 明示的な依存関係を持つ複数の操作 | [パイプライン](../../ops/pipeline.md) または[ワークフロー](../../ops/workflow.md) |
| ターミナル入力と進捗表示 | [`@xec-sh/kit`](../../kit/index.md) |
| パッケージの公開とリカバリ | [リリースワークフロー](../../ops/release.md) |

各ジョブに対して 1 つのエントリーポイントを選択してください。タスクからツールを直接呼び出せるのであれば、引数を転送するためだけのスクリプトを追加すると保守箇所が増えるだけです。

## 既存の操作にプロジェクトコマンドを与える {#give-an-existing-operation-a-project-command}

ストアが製品ガイドを公開しているとします。編集者はローカルビルドをプレビューし、CI は別の出力ディレクトリを検証します。プロジェクトはドメイン、必須ファイル、およびドキュメント化されたセクションを提供します。共有の [Ops サイトベリファイア](../../ops/index.md#modules) は、HTML のパースとローカルリンクの追跡方法をすでに備えています。

[プロジェクトレジストリ](../../introduction/installation.md#project-installation) を設定した上で、`@xec-sh/ops@0.13.10` を正確なバージョンの開発依存関係として追加します。`@xec-sh/cli` も同じバージョンに保ってください。プロジェクトコマンドを型チェックする場合は、型インポート用に `commander` を宣言します。以下を `.xec/commands/check-site.ts` として保存してください。

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

小規模なリハーサルとして、空の `preview/guide.css` を作成し、以下を `preview/index.html` として保存します。

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

出力は `{"pages":1,"anchors":1,"links":2}` になるはずです。リンクだけを `#missing` に変更してみてください。コマンドは失敗し、その参照を特定して報告する必要があります。リンクを元に戻し、`--output` に実際のビルド先を指定します。ベースラインでは保持されたセクション数をカウントします。リンクチェックは新規ページを含むレンダリングされたすべてのページを対象とします。異なるオリジンへの絶対 URL はスキップされます。CI でも同じポリシーが適用されるよう、オリジンと必須ルートはコマンド内に保持してください。

コマンドの登録時には、インターフェースの宣言以外の副作用を持たせないようにしてください。入力の読み取りやチェックの実行はアクションの内部で行います。そうすることで、新しいチェックアウト直後でも `--help` が動作します。ジョブで複数の固定チェックが必要な場合は、ビルドステップの後に `command: xec check-site --output build` を使って 1 つの[タスク](./ci-cd-pipelines.md#simple-build-pipeline) からコマンドを呼び出してください。

## 実行場所と宛先の分離 {#separate-execution-from-destination}

CLI は TypeScript スクリプトをローカルで実行します。ターゲットは Xec コマンドを実行する場所を選択します。ローカルファイルの読み取りは引き続き CLI ホストのファイルシステムを使用します。

| 宛先 | 実行前に確認すべき項目 |
| --- | --- |
| Local | 作業ディレクトリ、権限、利用可能な実行可能ファイル |
| SSH | ホスト ID、認証情報、リモート入力ファイルへのパス |
| Docker | デーモンへのアクセス、イメージの内容、マウントされたファイル |
| Kubernetes | コンテキスト、ネームスペース、Pod、コンテナ、権限 |

たとえば、コンテナ内でのテストには、ローカルチェックで使用するものと同じカタログのコピーまたはマウントが必要です。テスト結果の違いを調査する前に、入力のリビジョンを比較してください。

## ビルドグラフを本来あるべき場所に保つ {#keep-the-build-graph-where-it-belongs}

ストアですでに Turbo を使用しているとします。`turbo.json` には `build` と `test`（どのテストがコンパイル済み依存関係を必要とするかを含む）が定義されています。`.xec/config.yaml` 内の単一プロジェクト用タスクを、このワークスペースタスクに置き換えてください。

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

まずロックファイルからインストールを行います。その後、開発者と CI は `pnpm exec xec run check` を実行します。Turbo は宣言された入力に基づいてパッケージ作業をスケジュールし、出力を再利用します。`test` などのパッケージスクリプトは個々のパッケージに焦点を当てたままにしてください。パッケージのテストからルートのチェックを呼び出すと、グラフが再度開始されてしまいます。

## マトリックスとキャッシュの役割の違い {#matrices-and-caches-have-different-jobs}

マトリックスはテストする組み合わせを指定します。`node: 24` とラベル付けされた行には、実際に Node 24 を提供するランナーまたはイメージが必要です。CI に各ランタイムを選択させ、結果とあわせて `node --version` を記録してください。

ビルドキャッシュは成果物を復元します。コンパイラのバージョンなど、出力を変化させる入力を含めてください。キャッシュされたプロセス結果だけでは、失われた `dist/` ディレクトリを復元することはできません。

## デプロイ前に失敗ケースを設計する {#design-failure-before-deployment}

1. テストを失敗させ、デプロイが開始されないことを検証する。
2. 同時実行作業には上限を設ける。共有ディレクトリをクリーンアップする前に、開始されたジョブが完了または停止するのを待つ。
3. リモートコマンドがタイムアウトした場合は、宛先を検査する。接続が閉じた後に操作が完了している可能性がある。
4. リトライやロールバックを行う前に、デプロイされた成果物をレビュー済みのリビジョンと照合する。どのリビジョンが稼働中か特定できない場合は停止し、不確かな結果として報告する。
