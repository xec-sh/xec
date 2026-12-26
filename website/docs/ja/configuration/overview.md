---
title: "設定の概要"
description: "設定ファイル、スクリプト、ネイティブプロジェクトコマンドのそれぞれに何を含めるべきかを選択します"
slug: "/ja/docs/configuration/overview"
locale: "ja"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# 設定の概要 {#configuration-overview}

`.xec/config.yaml` を使用して、実行ターゲットの命名、反復可能なタスクの構成、および環境固有の値の選択を行います。分岐を伴うアプリケーションロジックは TypeScript スクリプトに記述してください。検証済みオプション、自動生成ヘルプ、および明確なオペレーターインターフェースが必要な操作には、専用のネイティブプロジェクトコマンドを用意してください。

設定ファイルは実行するコマンドを記述するものです。インフラストラクチャを継続的に調整（reconcile）したり、ロールバック手順を自動的に見つけ出したり、リモートデプロイが完了したことを証明したりするものではありません。デプロイワークフロー側でそれらの操作を定義し、結果を検証する必要があります。Omnitron によって管理されるアプリケーションのライフサイクルは、Omnitron が所有します。

## 1 つの実行可能なタスクから始める {#quick-start-example}

[ピン留めされた CLI](../introduction/installation.md) を含むプロジェクトに `.xec/config.yaml` を作成します:

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

最初の 2 つのタスクは独立した操作です。`check` はそれらを順番に構成します。タスクで別のポリシーが明示的に宣言されていない限り、失敗するとシーケンスは停止します。メッセージはプロセスデータであり、シェルプログラムのテキスト断片ではありません。

## 各関心事の所有者を選択する {#key-concepts}

| 関心事 | 設定または API |
| --- | --- |
| コマンドを実行する場所 | `targets` およびタスクの `target` |
| 反復コマンドまたは順序付きステップ | `tasks` |
| タスク間で共有される値 | `vars` |
| 名前付き環境オーバーライド | `profiles` |
| 認証情報 | 実装済みシークレットプロバイダーおよびシークレット参照 |
| 既存 CLI コマンドのデフォルト値 | `commands.<canonical-name>` |
| 分岐、型付きデータ、カスタムリカバリ | `.xec/scripts/*.ts` および Core/Ops API |
| プロジェクト固有のオペレーターインターフェース | `.xec/commands/*.ts` または `.js` |

スクリプトはローカルで実行され、その `$` 呼び出しがローカルまたはリモートの実行エンジンを選択します。スクリプトを読み込むことは、その JavaScript ランタイム全体をターゲットへアップロードすることと同義ではありません。Xec は Turbo を呼び出して既存のパッケージ依存関係グラフとビルドキャッシュを利用できます。YAML タスクは Turbo のパッケージグラフを置き換えるものではありません。

## 設定の階層 {#configuration-hierarchy}

マネージャーは次のソースを優先度の低い順から高い順へマージします:

1. 共有の組み込みベースライン。
2. グローバル `~/.xec/config.yaml`、または `$XEC_HOME_DIR/config.yaml`。
3. 探索されたプロジェクトファイル、またはサポートされている `--config` オプションで明示的に選択されたファイル。
4. `XEC_CONFIG` で指定された追加ファイル。
5. パスベースの `XEC_*` 環境変数による上書き。
6. 選択されたプロファイル（継承された値を含む）。

オブジェクトは再帰的にマージされ、配列は置換されます。タスクパラメーターは 1 回の呼び出しごとに提供され、独自の `${params.name}` 名前空間を持ちます。これらは第 7 の設定レイヤーではありません。

環境変数による上書きでは、アンダースコアごとにパスセグメントが区切られます: `XEC_VARS_APP_NAME=service` は `vars.app_name` ではなく `vars.app.name` を設定します。このソースからの値は文字列です。プロファイルはこの環境変数レイヤーよりも優先度が高いため、値を再度置き換えることができます。

## プロジェクトを整理する {#file-structure}

:::filetree{title="プロジェクトの自動化"}
- `.xec/`
  - `config.yaml` — ターゲット、タスク、および再利用可能な値
  - `profiles/`
    - `staging.yaml` — オプションの個別プロファイル
  - `scripts/`
    - `check.ts` — 型付きオーケストレーション
  - `commands/`
    - `deploy.ts` — ネイティブコマンドの登録と実装
- `package.json` — ピン留めされた Xec 依存関係と馴染みのあるタスクエイリアス
- `pnpm-lock.yaml` — 正確な依存関係の解決結果
:::

設定ファイルとロックファイルはコミットしてください。認証情報は、サンプルやタスク引数、ソース管理ではなく、シークレットプロバイダーまたはプロセス環境に保持してください。

## 実行前に検証する {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

検証では設定およびタスク定義のエラーを検出します。宣言されたすべてのホストへの接続、リモート権限の確認、すべてのスクリプトの実行は行いません。スキーマチェックの成功は準備の証跡であり、デプロイの完了証跡ではありません。

`${cmd:...}` は設定の読み込み中にコードを実行するため、レビュー済みの正確なファイルに対する信頼が必要です。観測処理が遅かったり、失敗したり、副作用を伴ったりする可能性がある場合は、リテラル設定と明示的なタスクの組み合わせを優先してください。

:::note バージョンの対象範囲
これらのガイドは Xec 0.13.0 を対象としています。コマンドのデフォルト値は登録済みの CLI スキーマを使用し、`doctor` は提案された変更を検証し、スキャフォールディングはサポート対象のタスクとプロファイルを生成します。残っているローダーの制限事項および明示的な厳格チェックについては、[設定の検証](./advanced/validation.md)を参照してください。
:::

## 関連項目 {#see-also}

- [設定ファイルリファレンス](./config-file.md)
- [ターゲット](./targets/overview.md)
- [タスク](./tasks/simple-tasks.md)
- [プロファイル](./profiles/overview.md)
- [ネイティブプロジェクトコマンド](../commands/custom/creating-commands.md)
