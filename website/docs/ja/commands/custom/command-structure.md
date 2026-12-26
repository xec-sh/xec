---
title: "コマンド構造"
description: "組み込み CLI コマンドの構成とディスパッチの仕組み"
slug: "/ja/docs/commands/custom/command-structure"
locale: "ja"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# コマンド構造 {#command-structure}

CLI の組み込みコマンドがどのように構成され、呼び出しがどのように各コマンドへ到達するかを説明します。これは内部仕様に関するドキュメントであり、独自のコマンドを作成する際にここにある知識は不要です。独自コマンドの作成については、[コマンドの作成](./creating-commands.md) を参照してください。

## ソースレイアウト {#source-layout}

- `apps/xec/src/main.ts` — プログラムのセットアップと呼び出しのルーティング
- `apps/xec/src/utils/command-manifest.ts` — 組み込みコマンドの名前、説明、エイリアス
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`、`SubcommandBase`、オプション配線
- `apps/xec/src/commands/*.ts` — 組み込みコマンドごとのモジュール
- `apps/xec/src/utils/cli-command-manager.ts` — `.xec/commands/` からの動的コマンドの検出と読み込み

## コマンドマニフェスト {#the-command-manifest}

`xec --help` に必要なのはコマンドごとの名前と 1 行の説明であり、実装そのものではありません。マニフェストは、すべての実装とその依存関係を先行してインポートすることなく、ヘルプ表示に必要なメタデータを保持します。コマンドのモジュールは、そのコマンドが実際に呼び出されたときにのみインポートされます。

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

マニフェストと実際のモジュールとの差異は `apps/xec/test/command-manifest.test.ts` によって検出されます。このテストはすべてのモジュールを読み込み、両者が一致しない場合に失敗します。

起動時に `registerBuiltInCommands()`（`main.ts` 内）は、解決されたコマンドワードが指す 1 つのモジュールのみをインポートします（`findCommand()` が名前とエイリアスを解決し、たとえば `xec cfg` であれば `config` モジュールを読み込みます）。それ以外のコマンドはすべて、マニフェストの名前、説明、エイリアスのみを持つスタブとして登録されます。ルートパーサーはオプション値とコマンドワードを区別するため、`xec --cwd /x config get` では `/x` ではなく `config` が選択されます。記述されたスタブが呼び出されると、そのアクションが実際のネイティブスキーマを登録し、呼び出しを解析します。

動的コマンドも同様に扱われます。名前、説明、およびリテラルの `.alias()` 文字列はファイルをインポートせずにソーステキストから読み取られ、モジュールは呼び出し時にのみインポートされます。そのため、ファイルを実行することなく、動的コマンドの説明とエイリアスが `--help` に表示されます。

## BaseCommand {#basecommand}

すべての組み込みコマンドは `BaseCommand`（`apps/xec/src/utils/command-base.ts`）を継承するクラスです。コンストラクターは宣言的な設定を受け取り、`create()` がそれを Commander の `Command` に変換します。

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` は宣言された引数、エイリアス、カスタムオプションに加えて、すべてのコマンドに 3 つのオプション（`-o, --output <format>` (`text|json|yaml|csv`)、`-c, --config <path>`、`--dry-run`）を追加します。短縮形の `-v` と `-q` はルートに属し、ロングオプションの `--verbose` と `--quiet` もコマンドに登録されます。フラグが宣言されていても、すべてのコマンドがすべての出力形式やプレビューをサポートしているわけではありません。実際の処理を行う前に、所有アクションがそれらの組み合わせを検証します。宣言された例は `--help` 出力の末尾に追加されます。

### argv から execute() まで {#from-argv-to-execute}

`create()` が設定するアクションハンドラーは Commander の `(...positionals, options, command)` 呼び出し形式を展開し、コマンドオプションをルートプログラムの `verbose`/`quiet` とマージし、Commander のオプション由来情報（provenance）を保持したまま、宣言されていれば `validateOptions` フックを実行し、出力フォーマッターを設定して、最終的に次を呼び出します。

`this.execute([...positionalArgs, this.options])`。これは内部の呼び出し形式であり、スタンドアロンスクリプトではありません。

そのため `execute()` の内部では、マージされたオプションオブジェクトが **最後** の要素となり、位置引数はその前に並びます。これはすべてのコマンドが従うパターンです。

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

`execute()` からスローされた例外はすべてアクションハンドラーによって捕捉され、`@xec-sh/ops` の `handleError()` に渡されます。`handleError()` は拡張エラーを出力し、`getExitCode()` マッピングに基づく終了コードで終了します。対応表は [CLI リファレンス](../cli-reference.md#exit-codes) にあります。

### 登録 {#registration}

コマンドモジュールは、自身を登録する関数をデフォルトエクスポートします。

組み込みの登録関数はコマンドクラスをインスタンス化し、`cmd.create()` を `program.addCommand(...)` に渡します。プロジェクトコマンドでは [コマンドの作成](./creating-commands.md) で示されている公開の `command(program)` 登録を使用し、内部の `RunCommand` や `BaseCommand` はインポートしません。

### 設定対応ヘルパー {#configuration-aware-helpers}

`BaseCommand` にはプロジェクト設定を扱うためにコマンドが必要とする仕組みが備わっており、それらはすべて `initializeConfig()` によってオンデマンドで初期化されます。

- `initializeConfig(options)` — `ConfigurationManager`（`--config` とプロファイルを反映）、`TargetResolver`、`TaskManager` を構築します。
- `getCommandDefaults()` — 設定の `commands.<name>` セクションからそのコマンド固有のデフォルト値を取得します。`applyDefaults()` は実際のネイティブスキーマで検証した後にのみマージを行います。明示的に指定された値が設定値より優先され、設定値はパーサーのデフォルトを上書きします。設定デフォルトのサポートを宣言したコマンドのみが対象となります。
- `resolveTarget(spec)` / `findTargets(pattern)` — 設定済みターゲットの検索（`hosts.web-1`、`containers.*`）を行います。
- `createTargetEngine(target)` — 解決されたターゲットを実行エンジンにマッピングします。`local` はグローバルの `$` を返し、`ssh`/`docker`/`kubernetes` はターゲットの設定（SSH ホストキーポリシーやターゲットごとの `env` を含む）から構築された `$.ssh(...)`、`$.docker(...)`、`$.k8s(...)` を返します。

### 出力および対話ヘルパー {#output-and-interaction-helpers}

統一された UX は各コマンドではなく基底クラスから提供されます。`output()`/`table()` は `OutputFormatter` を経由して `-o text|json|yaml|csv` に従い、`startSpinner()`/`stopSpinner()` と `log()` は quiet 指定を認識します。対話型アクションは `@xec-sh/kit` を使用し、キャンセルを明示的に処理する必要があります。`isDryRun()`/`isVerbose()`/`isQuiet()` はマージされたオプションを参照します。

### SubcommandBase {#subcommandbase}

サブコマンドのグループとなるコマンド（`docker` など）は `SubcommandBase` を継承し、`setupSubcommands(command)` を実装します。また、サブコマンドが指定されなかった場合にヘルプを表示する `execute()` を継承します。

`ConfigAwareCommand` は `BaseCommand` の後方互換用エイリアスであり、一部のモジュールではまだこの名前でインポートされています。

## 呼び出しルーティング {#invocation-routing}

`main.ts` の `run()` は現在のソースを次の順序でルーティングします。明示的なローカル argv の境界と修正されたオプションスコープは、npm 0.12.0 よりも新しい仕様です。

1. 単独の `--version`/`-V` はバージョンを出力して終了します。コマンドの読み込みや設定の読み取りは行われません。
2. ルートオプションを解決し、`--cwd` を適用します。明示的な `-- <executable> [args]` は、プロジェクトコマンド、設定、ターゲットを読み込まずにローカル argv を実行します。
3. 選択されたネイティブコマンドを検出します。ルートの `-e` / `--eval` および `--repl` は run コマンド経由でルーティングされます。コマンドワードの後ろにある同じスペルの指定は、そのコマンドまたはスクリプトに属します。
4. スクリプトパスであるコマンドワードは、スクリプトランタイム経由で実行されます。
5. コマンドが所有していない設定済みタスク名は、`xec run <task>` と同じ名前付きパラメーター文法で TaskManager を通じて実行されます。
6. その他の実行可能ファイル名はリテラルの argv でローカル実行されます。ターゲット接頭辞付きの直接形式は存在せず、`on`、`in`、およびタスク定義がターゲット選択を所有します。PATH 上に存在しない組み込みコマンドの打ち間違いとみられる場合は、候補を提示して `127` で終了します。
7. ネイティブの Commander ディスパッチが、名前またはエイリアスによって組み込みコマンドおよびプロジェクトコマンドを処理します。引数なしの場合はヘルプを表示し、無効なオプションや引数はパーサーエラーとなります。

## 関連トピック {#related-topics}

- [コマンドの作成](./creating-commands.md) — `.xec/commands/` での動的コマンドの作成
- [コマンドのテスト](./command-testing.md) — テスト戦略
- [CLI リファレンス](../cli-reference.md) — フラグ、環境変数、終了コード
