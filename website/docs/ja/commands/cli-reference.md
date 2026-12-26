---
title: "CLI リファレンス"
description: "インストールされたコマンド構文、オプションスコープ、環境変数、および失敗時の規約"
slug: "/ja/docs/commands/cli-reference"
locale: "ja"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI リファレンス {#cli-reference}

`pnpm exec xec` など、プロジェクトに固定された CLI を使用してください。以下の例はそのインストール環境を前提としています。組み込みコマンド名とエイリアスは `apps/xec/src/utils/command-manifest.ts` で宣言されており、各コマンドが独自のネイティブオプションスキーマを所有しています。

## 書式 {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

タスクの短縮形（`xec check`）は、その名前を持つ登録済みコマンドが存在しない場合にのみ利用できます。`deploy`、`build`、および `test` はプロジェクト定義であり、組み込みワークフローではありません。使用する前に、プロジェクト内のヘルプまたはタスク定義を確認してください。

## グローバルオプション {#global-options}

| オプション | 意味 |
| --- | --- |
| `-h, --help` | ルートまたは選択したコマンドのヘルプを表示します |
| `-V, --version` | インストールされている CLI のバージョンを表示します |
| `--cwd <path>` | 検出および実行の前に作業ディレクトリを設定します |
| `-v, --verbose` | 詳細な診断出力を有効にします |
| `-q, --quiet` | Xec による不要な表示出力を抑制します |
| `--no-color` | カラー表示を無効にします |
| `-e, --eval <code>` | Xec のスクリプトランタイムでコードを評価します |
| `--repl` | 対話型スクリプトランタイムを開きます |

### オプションのスコープ {#output-control}

ルートオプションはコマンドワードの前に配置してください。短縮フラグはコマンド内で異なる意味を持つ場合があります。たとえばルートの `-v` は verbose（詳細出力）を意味しますが、`logs -v` はフィルターの反転を意味します。Quiet モードでは、プロジェクトコードが出力する任意の出力を抑制することはできません。

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

明示的なローカル実行として `xec -- <executable> [arguments]` を使用すると、各引数がデータとしてそのまま保持されます。スペース、引用符、ドル記号、およびシェル演算子は再解釈されません。シェル操作を意図する場合は、POSIX 上での `xec -- sh -c 'printf "%s\\n" hello | wc -l'` のように、明示的にシェルを指定してください。現在のソースではこの形式に対してプロジェクトコマンドや構成の検出をバイパスし、ホスト、コンテナ、または Pod を推測することはありません。リモート実行には `on` または `in` を使用してください。これらの argv および検出の修正は npm 0.12.0 より新しいものです。

## コマンドオプション {#command-options}

インストールされているスキーマを確認するには `xec <command> --help` およびサブコマンドのヘルプを使用してください。`--config`、`--profile`、`--dry-run`、および `--output` はルートフラグではありません。これらのサポート状況とスコープは選択された操作に属します。

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 同時実行性 {#parallel-execution}

`copy` はちょうど 2 つのエンドポイントを受け取り、`--timeout` オプションはありません。`on` は `--parallel` が指定されない限り順次実行され、デフォルトの同時実行数の上限は 10 です。`copy` で並列コピーが要求された場合の上限は 4 です。この上限は同時作業数を表すものであり、線形な高速化を保証するものではありません。

### スクリプト {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### タスクパラメーター {#3-task-execution}

タスクの例を実行するには、`message` パラメーターを持つ `hello` タスクが宣言されている必要があります。不明なスクリプト引数はそのまま転送されますが、タスクパラメーターは名前付きである必要があり、タスク定義に対して検証されます。`profile` という名前のタスクパラメーターはプロファイルセレクターではありません。タスクの構成を選択するには `XEC_PROFILE` を使用してください。

`.ts`、`.js`、または `.mjs` ファイルは直接呼び出すこともできます。スクリプトは `args`、`argv`、`$`、およびドキュメント化されたスクリプトユーティリティを使用してローカルで実行されます。シェルコマンドがどこで実行されるかは、その実行エンジンによって選択されます。TypeScript の変換には Xec のローダーが使用されるため、別途 `tsx` や `ts-node` でブートストラップする必要はありません。

### 動的コマンド {#5-dynamic-commands}

プロジェクトは `.xec/commands/` 内にコマンドを所有します。エクスポートされた登録関数はネイティブの Commander プログラムを受け取ります。そのスキーマに検証とヘルプを記述し、アクション内で公開の Core/Ops API を呼び出してください。動的コマンドは信頼されたプログラムコードであり、モジュールの読み込み中であっても副作用を持つ可能性があります。`--help` やカスタムの `--dry-run` フラグは汎用的なサンドボックスではありません。

## 構成の優先順位 {#configuration-precedence}

構成のレイヤーは、低い順から組み込みベースライン、グローバルファイル、プロジェクトファイル、追加の `XEC_CONFIG` ファイル、`XEC_*` 値、アクティブプロファイルとなります。その後、担当する CLI コマンドによって明示的なコマンドオプションが適用されます。タスクパラメーターは別の呼び出し名前空間です。

### CLI とコマンドのデフォルト値 {#1-command-line-options}

現在のソースでは、コマンドのデフォルト値はそのコマンドの実際のスキーマから解決されます。つまり、明示的な CLI 値が構成に優先し、構成がパーサーのデフォルト値に優先します。明示的な `false`、`0`、および空文字列を保持し、不明なキーを拒否します。これらの修正は npm 0.12.0 には含まれていないため、そのリリースでは重要な値を明示的に渡してください。[構成フィールド](../configuration/config-file.md#commands-section) を参照してください。

## 環境変数 {#environment-variables}

| 変数 | 意味 |
| --- | --- |
| `XEC_HOME_DIR` | `~/.xec` の代わりに使用するグローバル構成ディレクトリ |
| `XEC_CONFIG` | プロジェクトファイルよりも優先される追加の構成ファイル |
| `XEC_PROFILE` | アクティブな構成プロファイル |
| `XEC_COMMANDS_PATH` | 追加の動的コマンドディレクトリ |
| `XEC_DEBUG` | 該当サブシステムでの追加診断出力 |
| `XEC_NO_INTERACTIVE` | スキャフォールドプロンプトの無効化（非ターミナル実行でもプロンプトは不可） |
| `NO_COLOR`, `FORCE_COLOR=0` | 標準のカラー制御 |

パスオーバーライドではすべて小文字に変換され、すべてのアンダースコアがドットに置換されます。たとえば `XEC_VARS_APP_NAME=web` は `vars.app.name = 'web'` を意味します。値は文字列のままです。`XEC_TIMEOUT`、`XEC_PARALLEL`、`XEC_SHELL`、または `XEC_VERBOSE` といった汎用的な実行制御変数はありません。コマンドの実際のオプションやターゲット/タスクの設定を使用してください。

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

これらの代入は POSIX シェル構文を使用しています。Windows では呼び出し元のシェルの構文を使用してプロセス環境変数を設定してください。Xec がホストシェルを書き換えることはありません。

## プレビューと機械向け出力 {#preview-and-machine-output}

サポートされているドライランでは、副作用を実行せずにわかっている内容を特定する必要があります。現在のソースでは、ドライラン中の構成コマンド置換を拒否します。script/eval のプレビューはプログラムを評価しないため、その効果を列挙することはできません。`new` は `--dry-run` フラグの背後でファイルを書き込むのではなく、サポートされていないプレビューを明示的に拒否します。これらの保護機能は npm 0.12.0 より新しいものです。

構造化出力は、コマンドが構造化された結果を定義している場合にのみ使用してください。`xec config --output json validate` は `valid`、`errors`、および `warnings` を返します。色付きテキストをデプロイメントの証跡としてパースしたり、汎用的な出力フラグがプロジェクトスクリプトの出力するすべてをシリアライズすると想定したりしないでください。

### ワークスペースのリリース {#workspace-release}

[別のワークスペースでコマンドを登録](../ops/release.md#use-the-library-in-another-workspace) した後、`pnpm exec xec release --help` を実行します。1 回の呼び出しにつき 1 つの操作を選択してください。

| 操作 | 確認後の効果 |
| --- | --- |
| `--list-packages` | 公開パッケージ一覧を依存関係順に出力します。バージョンや確認は不要です。 |
| `--prepare` | バージョンをコミットし、ビルド、アーカイブの検証、およびローカルタグの作成を行います。キャッシュ済み依存関係を使用するには `--offline` を追加します。 |
| `--push` | 構成されたブランチと正確なタグをアトミックにプッシュします。 |
| `--ship` または `--resume` | 構成されたプッシュ CI を要求し、レジストリへのアップロードを調整して GitHub を検証します。Omnitron 公開の場合のみ `--managed-registry` を追加します。 |
| `--github-only` | 既存のすべてのアップロードを検証し、GitHub を復旧します。この操作のみ `--workspace <path>` を受け付けます。 |

先頭の `v` を付けずに正確なバージョンを指定してください。ローカルプランの確認には `--dry-run` を、選択した操作の実行には `--yes` を使用します。プランではリモートサービスへのクエリは行われません。公開および復旧の試行全体を通じて同じ [ノートのベースライン](../ops/release.md#changelog-and-release-notes) を維持してください。

## 終了コード {#exit-codes}

共通エラーハンドラーは認識されたエラーを次のようにマッピングします。ネイティブパーサーのエラー、通常の throw されたエラー、および明示的なプロジェクト終了コードは別の由来を持つ場合があり、コード `1` だけではリモート操作の結果を分類できません。

| コード | 意味 |
| --- | --- |
| 0 | コマンドが正常に完了 |
| 1 | 汎用または未分類の失敗 |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | `SIGINT` / `SIGTERM` によるキャンセル |

完了した子コマンドは、Quiet モードを含め、ゼロ以外の終了コードを保持します。成功した直接コマンドの場合、stdout と stderr はストリームと空白文字を保持し、Quiet モードではキャプチャされた両方のストリームが抑制されます。失敗したコマンドでは診断に stderr が使用されます。現在のソースには、16 KiB に制限され、切り詰められた場合は明示的にマークされた、キャプチャ済みストリームのマスク処理済みプレビューが含まれます。JSON/YAML エラーは、利用可能な場合に `exitCode`、`signal`、`stdout`、`stderr`、および `outputTruncated` を保持します。デバッグモードであってもそのドキュメントの前後にテキストを追加することはありません。ネストされたコマンドの原因も同じプレビューを使用します。これにより npm 0.12.0 での出力およびステータスの欠落が修正されています。この制限は診断表示に適用されるものであり、Core の結果キャプチャ規約に対するものではありません。

### キャンセル処理 {#cancellation}

現在のソースは、最初の終了シグナルで所有する実行スコープを中止し、そのクリーンアップを待機します。操作自身のデッドラインは引き続き適用されます。2 回目のシグナルは強制終了を行い、不完全なクリーンアップを報告します。この協調キャンセルパスは公開済みの 0.12.0 より新しいものです。

awaited なクリーンアップをバイパスする `process.exit()` よりも、スクリプトから return または throw することを推奨します。ローカルでのキャンセルやトランスポートの切断は、リモートの変更がロールバックされたことを証明するものではありません。再試行する前にターゲットの状態を調整してください。

## トラブルシューティング {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

`<command>` を診断対象のコマンドに置き換えてください。インストールされたバージョンとそのヘルプをプロジェクトのロックファイルと比較してください。コマンドのパースを診断する目的だけで共有キャッシュを削除したりサービスを再起動したりしないでください。

### パフォーマンスの測定 {#performance-profiling}

レイテンシーを報告する場合は、コマンド、インストール済みバージョン、ランタイム、プラットフォーム、コールド/ウォームキャッシュの状態、および複数回の計測結果を記録してください。SSH ハンドシェイク、モジュールコンパイル、またはプロジェクト検出に対する普遍的なミリ秒単位やメモリ使用量の保証はありません。

## 関連項目 {#see-also}

- [コマンドインターフェースの選択](./overview.md)
- [構成ファイル](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [カスタムコマンド](./custom/creating-commands.md)
- [ポータブルスクリプト](../introduction/portable-scripts.md)
