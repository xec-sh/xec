---
title: "inspect"
description: "タスク、ターゲット、変数、スクリプト、コマンド、およびローカルランタイムを検査します"
slug: "/ja/docs/commands/built-in/inspect"
locale: "ja"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` は、通常の設定マネージャーおよびタスクマネージャーを通じてプロジェクト定義を読み取ります。選択されたリソース、解決された値、および実行計画を表示します。

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## リソースタイプ {#resource-types}

| タイプ | 内容 | オプションの名前 |
| --- | --- | --- |
| `tasks` | タスク定義とメタデータ | タスク名 |
| `targets` | 設定済みのホスト、コンテナ、Pod、およびローカルターゲット | 修飾付きまたは裸のターゲット名 |
| `vars` | 設定変数 | 変数名 |
| `scripts` | `.xec/scripts` 配下のファイル | スクリプト名 |
| `commands` | 組み込みコマンドおよび検出されたカスタムコマンド | コマンド名 |
| `system` | ローカルランタイムと環境の観測情報 | システムカテゴリ |
| `cache` | モジュールキャッシュの統計情報 | `stats` または `clear` |
| `all` | プロジェクトリソースとシステム観測情報 | リソース名フィルター |

引数を指定せずに `xec inspect` を実行すると、Kit メニューが開きます。これには対話型ターミナルが必要です。キャンセルすると現在の検査が終了します。パイプや CI では、リソースタイプを明示的に指定してください。

## タスクと実行計画 {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` は、指定されたタスクの実行計画をタスクマネージャーに問い合わせ、結果のメタデータに含めます。`--resolve` は、元の定義とともに展開後の値または解決エラーを含めます。

## ターゲット {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

修飾付きの識別子はその設定スコープを選択します。裸の名前を指定すると、複数のターゲットグループからエントリが表示される場合があります。名前を指定したターゲットに対して `--validate` を指定すると、その定義が解決され、解決エラーがあれば報告されます。リモートの接続性を測定するには、実行コマンドまたはヘルスコマンドを使用してください。

## 変数 {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

変数の結果には、格納されている値、その型、および補間が含まれているかどうかが含まれます。`--resolve` は、解決された値またはそのエラーをメタデータに追加します。

## スクリプトとコマンド {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

スクリプトの検査では、`.xec/scripts` からのパスとメタデータが報告されます。コマンドの検査では、CLI のコマンド検出機能が使用され、検出エラーを含めて組み込みおよびカスタム定義の両方が報告されます。

## ローカルシステム {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

システムカテゴリには、`runtime`、`os`、`hardware`、`environment`、`network`、`tools`、および `project` があります。ツールのバージョンは、ローカルの実際のバージョン確認コマンドから取得されます。不足しているツールは利用不可として報告されます。開発、テスト、および本番の各環境設定下で同じ検査パスが実行されます。

`--explain` は、テキストモードで詳細なシステム情報をレンダリングします。機械向け出力では構造化された結果が保持されます。

## モジュールキャッシュ {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` は、メモリエントリ、ファイルシステムエントリ、サイズ、およびキャッシュディレクトリを報告します。`clear` は、モジュールローダーを通じてキャッシュされたモジュールを明示的に削除します。

## フィルタリングと出力 {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` は、大文字・小文字を区別しない JavaScript 正規表現を各リソース名とそのデータに適用します。`--format` は `table`、`tree`、`json`、または `yaml` を選択します。共通の `--output` フラグは、自動化向けに `text`、`json`、`yaml`、または `csv` を選択します。JSON および YAML 出力には、メタデータを含む完全なリソースレコードが含まれます。

| オプション | 効果 |
| --- | --- |
| `-c, --config <path>` | 指定された設定ファイルを読み込む |
| `-p, --profile <name>` | 設定プロファイルを選択する |
| `-f, --filter <pattern>` | 名前とデータをフィルタリングする |
| `-r, --resolve` | 補間の結果を含める |
| `-e, --explain` | 指定されたタスク計画または詳細なシステムビューを含める |
| `--validate` | 指定されたターゲット定義を検証する |
| `-v, --verbose` | 追加のテキスト診断情報を含める |

## 関連ガイド {#related-guides}

- [Config](./config.md)
- [タスク設定](../../configuration/tasks/overview.md)
- [カスタムコマンド](../custom/creating-commands.md)
