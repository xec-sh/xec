---
title: "コマンドシステムの概要"
description: "組み込みコマンド、スクリプト、タスク、またはネイティブプロジェクトコマンドの選択方法"
slug: "/ja/docs/commands/overview"
locale: "ja"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# コマンドシステムの概要 {#command-system-overview}

Xec は、ローカル実行およびリモート実行のための単一のオペレーターインターフェースをプロジェクトに提供します。単一の操作には組み込みコマンドから始めましょう。再利用可能なオーケストレーションは TypeScript または設定ファイルに記述し、独自の引数・オプション・ヘルプが必要な場合はネイティブコマンドとして公開します。

## インターフェースの選択 {#command-types}

| 用途 | インターフェース | 例 |
| --- | --- | --- |
| 設定済みの SSH ホストを確認する | 組み込みコマンド | `xec on hosts.staging node --version` |
| 名前付きシーケンスを再利用する | 設定タスク | `xec run check` |
| 型付きの結果による分岐やリカバリを実装する | TypeScript スクリプト | `xec run .xec/scripts/check.ts` |
| 検証済みのプロジェクト操作を提供する | ネイティブプロジェクトコマンド | 定義後の `xec deploy --help` |
| 別のアプリケーションに実行機能を組み込む | Core / Ops ライブラリ | そのアプリケーション内で API をインポートする |

プロジェクトでは `deploy`、`build`、`test`、`release` を定義します。ネイティブのオプションやリカバリを備えた pnpm リリースには、[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace) を再利用してください。既存のビルドツールでは、そのパッケージグラフとキャッシュをそのまま維持できます。

## 組み込みコマンド {#1-built-in-commands}

| コマンド | 目的 |
| --- | --- |
| [run](built-in/run.md) | スクリプト、タスク、インラインプログラム、または REPL を実行する |
| [on](built-in/on.md) | SSH ホスト上で実行する |
| [in](built-in/in.md) | コンテナまたは Kubernetes Pod 内で実行する |
| [copy](built-in/copy.md) | 転送元パスと転送先パスの間でファイルを転送する |
| [forward](built-in/forward.md) | ポートをフォワードする |
| [logs](built-in/logs.md) | ターゲットのログを読み取る、または追跡する |
| [watch](built-in/watch.md) | ファイル変更後に宣言されたアクションを実行する |
| `docker` | 共有 Docker API を通じて Docker リソースを操作する |
| [config](built-in/config.md) | 設定を確認・編集する |
| [inspect](built-in/inspect.md) | ターゲット、タスク、およびプロジェクトメタデータを確認する |
| [secrets](built-in/secrets.md) | シークレットプロバイダーを通じて値を管理する |
| [new](built-in/new.md) | プロジェクト、スクリプト、コマンド、タスク、またはプロファイルの雛形を作成する |
| [doctor](built-in/doctor.md) | ローカル実行環境を確認する |
| [completion](built-in/completion.md) | シェル補完スクリプトを生成する |

ローカルターミナル、CI、および AI エージェントが同じバージョンを使用できるよう、たとえば `pnpm exec xec` のようにピン留めされたインストールを使用してください。インストールされたコマンドの `--help` が、そのバージョンのオプションリファレンスとなります。

## コマンド構造 {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

ルートフラグはコマンドの前に配置します。`--config`、`--profile`、および `--dry-run` はコマンド固有のフラグであり、すべてのコマンド共通のルート制御ではありません。`--` はスクリプト自身の引数を Xec のオプションから分離します。

### コマンドの解決 {#command-resolution}

登録済みコマンドがその名前を所有していない場合、タスクはその名前（`xec check`）で直接呼び出すこともできます。`xec run check` と記述すると、タスクを実行する意図が明確になります。組み込みコマンドおよび動的コマンドは、タスクの短縮形より優先されます。ローカルの実行ファイルを曖昧さなく実行するには、`xec -- <executable> [arguments]` を使用してください。現在のソースコードでは、この形式に対してリテラルの argv を保持し、プロジェクト検出をバイパスします。リモート実行には明示的な `on`、`in`、またはタスクターゲットが必要です。

## ネイティブプロジェクトコマンド {#command-development}

JavaScript または TypeScript ファイルを `.xec/commands/` 配下に配置します。`command(program)`、`setup(program)`、またはデフォルトの登録関数をエクスポートし、渡された Commander プログラムに引数、オプション、サブコマンド、アクションを登録します。そのスキーマがパースとヘルプ生成を担います。転送用のコマンドとその背後にある第 2 のパーサーを追加しないでください。

プロジェクトコードでは、Xec スクリプト用グローバル変数およびパブリックな Core / Ops API を使用できます。Xec のプライベートな CLI 基底クラスはインポートしないでください。登録と検出の詳細については、[カスタムコマンド](custom/creating-commands.md) を参照してください。

## ターゲットと並列実行 {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 並列実行 {#parallel-execution}

`on` はデフォルトで順次実行されます。独立した操作には、上限付きの並列実行を指定してください。呼び出し元のシェルによって展開されないよう、ターゲットパターンはクォートで囲みます。`hosts.staging`、`containers.worker`、`pods.api` のような修飾名を使用すると曖昧さを避けられます。`copy` コマンドは 2 つのエンドポイントを受け取り、転送元・ターゲット・転送先という 3 つの個別引数を受け取るわけではありません。

## プラン、出力、および失敗 {#error-handling}

### プレビュー {#dry-run-mode}

副作用を伴う操作の前に有用な場合は、コマンドがサポートしている `--dry-run` を使用してください。これはそのコマンドが所有するプレビュー契約であり、任意のコードに対するサンドボックスではありません。現在のソースコードでは、サポートされているドライラン中のロード時コマンド評価を拒否しますが、公開済みの 0.12.0 にはこれらの保護のすべてが含まれているわけではありません。

### 出力と終了ステータス {#exit-codes}

機械可読な出力もコマンド固有です。たとえば、`xec config --output json validate` は 1 つの検証ドキュメントを返します。汎用的な出力フラグによって、スクリプトの任意の標準出力を構造化されたレシートに変換することはできません。

SSH 応答の欠落やローカルのタイムアウトは、リモート側の副作用がまったく発生しなかったことを証明するものではありません。リトライする前に、同じ操作とそのターゲットの状態を確認してください。処理済みの失敗およびキャンセルについては、[終了コード](cli-reference.md#exit-codes) を参照してください。

## 関連項目 {#see-also}

- [CLI リファレンス](./cli-reference.md)
- [設定](../configuration/overview.md)
- [カスタムコマンドの作成](./custom/creating-commands.md)
- [ポータブルスクリプト](../introduction/portable-scripts.md)
