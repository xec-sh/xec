---
title: "カスタムコマンドの作成"
description: ".xec/commands 配下にプロジェクト固有のコマンドを追加する"
slug: "/ja/docs/commands/custom/creating-commands"
locale: "ja"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# カスタムコマンドの作成 {#creating-custom-commands}

独自の引数、バリデーション、ヘルプが必要な操作にはプロジェクトコマンドを使用します。コマンドは `.xec/commands/` に配置し、`xec <name>` として呼び出します。設定済みの処理シーケンスにはタスクを、再利用可能なプログラムには TypeScript スクリプトを使用してください。カスタムコマンドでは別の CLI ランナーを用意する必要はありません。

## コマンド構造 {#command-structure}

コマンドファイルは、CLI の [Commander](https://github.com/tj/commander.js) プログラムを受け取って自身を登録する関数をエクスポートします。

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

エクスポートは名前付きエクスポートの `command`、`setup`、またはデフォルトエクスポートのいずれでも構いません。ローダーは 3 つすべてを受け入れます。登録するコマンド名は、検出されたファイル名（またはネストされた名前）と一致している必要があります。TypeScript はオンデマンドでトランスフォームされるため、コマンドのインポート時にはスキーマの登録のみを行うようにしてください。ヘルプ表示やコマンド検出を安全に保つため、実際の副作用はアクション内に記述します。これらの例で使用している `Command` 型を利用するには、開発依存関係として `commander` をインストールしてください。

0.13.0 のローダーは、アクションによって後から実行されるインポートを含め、ネストされた TypeScript インポートに対して元のディレクトリを保持します。これには Node の同期モジュールフック（その API を備えた Node 22.15 以降。CLI 自体は Node 22.18 以上が必要）が必要です。一方、npm 0.12.0 ではトランスフォームされたエントリが `.xec/.tmp/` に再配置されるため、相対インポートや `import.meta.url` が誤った場所を参照する場合があります。この修正は 0.13.0 で利用可能です。

## コマンドで利用できる機能 {#what-a-command-can-use}

### スクリプトグローバル — インポート不要 {#script-globals--no-imports}

`xec run` スクリプトで利用できるすべてのグローバル変数（`$`、`kit`、`log`、`prism`、`glob`、`fs`、`retry`、`sleep`、`within`、`yaml` など）は、コマンド内でも利用できます。完全な一覧については、[実行コンテキスト](../../scripting/basics/execution-context.md)を参照してください。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### 型付きインポート — 最小構成のプロジェクトでも利用可能 {#typed-imports--even-in-a-bare-project}

IntelliSense のサポートや明示的な依存関係管理のために、パッケージを静的にインポートできます。サポート対象の Node CLI 環境では、`@xec-sh/core`、`@xec-sh/ops`、`@xec-sh/kit`、および `@xec-sh/loader` が同梱依存関係となっており、プロジェクト側にインストールされていない場合でもコマンドに供給されます。バージョンを固定するためにプロジェクト側でいずれかのパッケージを*インストール済み*の場合は、プロジェクト自身のコピーが使用されます（通常のモジュール解決が常に優先されます）。エディターでの型補完やランタイムバージョンの固定が必要な場合は、プロジェクトにパッケージをインストールしてください。その他のサードパーティ製インポートは、プロジェクト側で宣言してインストールする必要があります。

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### ターゲット {#targets}

リモート実行とそのトランスポートポリシーはエンジンが所有します。エンジンの作成やコマンドの実行を行う前にプレビューを実行してください。フラグがあるだけではアクションが安全にプレビュー可能であるとは限りません。以下の読み取り専用サンプルでは、独立して検証されたホスト鍵フィンガープリントと SSH エージェントが必要です。

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

さらにデプロイには、アプリケーションの成果物、所有権、およびリカバリー契約が必要です。ディレクトリをアップロードしてプロセスを再起動するだけでは、トランザクション的なデプロイにはなりません。CLI アクション内に独自のリリースプロトコルを埋め込むのではなく、それを所有するデプロイ API を再利用してください。

### プロジェクト設定 {#project-configuration}

CLI の他の部分で使用している設定は、インポート 1 つで参照できます。

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## コマンドの検出 {#discovery}

Xec は以下の場所からコマンドファイルを検索します。

1. カレントディレクトリの `.xec/commands/` および `.xec/cli/`
2. 親ディレクトリの `.xec/commands/`（最大 3 階層上まで）
3. `XEC_COMMANDS_PATH` に指定されたディレクトリ（プラットフォームのパス区切り文字で区切ります。現在のソースでは Unix が `:`、Windows が `;` です。npm 0.12.0 では `:` で分割されます）

`.js`、`.mjs`、`.ts`、`.tsx` の拡張子を持つファイルが登録されます。`.test.*`、`.spec.*`、およびドットファイルはスキップされます。組み込みコマンドと同じ名前の動的コマンドがある場合は、組み込みコマンドが置き換えられます。

### ネストされたコマンド {#nested-commands}

サブディレクトリはコロン区切りのコマンド名になります。

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate として実行
  - `backup.ts` — xec db:backup として実行
- `cache/`
  - `clear.ts` — xec cache:clear として実行
:::
## 実行せずに説明とエイリアスを取得する {#descriptions-and-aliases-without-execution}

`xec --help` は、すべてのコマンドファイルを実行することなくコマンドごとに 1 行の説明を表示する必要があります。1 文を表示するためだけに全ファイルをロードすると、すべてのファイルで TypeScript トランスフォームとインポートが実行されてしまうためです。そのため、検出処理はファイルを*読み込み*、次の順で情報を取得します。

1. 最初のリテラルな `.description('...')` 引数、またはリテラルな `description: '...'` プロパティ
2. 上記がない場合、ファイル先頭の `/** ... */` コメントの最初の行
3. 上記もない場合、`// Description: ...` 行コメント

エイリアスも同様に機能します。リテラルな `.alias('...')` および `.aliases([...])` 文字列はファイルがロードされる前に認識されるため、`xec dep` で `deploy` コマンドを見つけることができます。実行時に*動的に計算*される説明やエイリアスは、実際にコマンドが呼び出されるまで認識されないため、リテラルで記述してください。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

実際に呼び出されたコマンドは常に完全にロードされるため、そのコマンド独自のオプションや `--help` は実際の定義どおりに動作します。

## エラーと終了コード {#errors-and-exit-codes}

アクション内で例外をスローするとエラーが報告され、0 以外の終了コードで終了します（CI ではこれが観測可能な結果となります）。失敗したコマンドはすでに対象へ変更を適用している可能性があるため、原因を保持し、再試行する前に送信先の状態を確認してください。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## コマンドのテスト {#testing-commands}

コマンドファイルは 1 つのモジュールであるため、通常のモジュールと同様にテストできます。

Vitest スイートで実際のコマンドファイルからエクスポートされた `command` 関数をインポートし、新しい Commander `Command` インスタンスに登録します。登録されたコマンド名、オプション、説明をアサートし、観測可能な実行動作については実際の CLI を呼び出して確認してください。インストール済み CLI に対する完全なテスト例は、[コマンドテストガイド](./command-testing.md#output-capture)に掲載しています。

E2E（エンドツーエンド）テストでは、CLI 自体がテストハーネスになります。

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## トラブルシューティング {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

0.13.0 のローダーでは、再配置された TypeScript ソースファイルは書き出されません。`import.meta.url` はプライベートなグラフクエリ付きの元ファイル URL を保持するため、パスを取得するには `fileURLToPath(import.meta.url)` を、相対データには `new URL('./asset', import.meta.url)` を使用してください。各ロードは独立したローカル ESM 状態を持ちますが、ベアパッケージや CommonJS は通常の Node キャッシュを保持します。CLI はアクションとクリーンアップが完了するまでグラフを保持し、その後フックを登録解除します。これは信頼されたローカルコード向けの仕組みであり、サンドボックスではありません。

ライブラリ開発者は、0.13.0 の `@xec-sh/loader` から `ModuleGraph` を使用できます。遅延コールバックが完了するまで保持し、完了後に破棄（dispose）してください。破棄しても副作用の取り消しや Node の ESM レジストリからの削除は行われないため、回数無制限の watch/リロードサイクルには新しいプロセスを使用してください。npm 0.12.0 では引き続き一時エントリが書き出され、`XEC_DEBUG` が有効な場合は保持されます。

## コマンドの共有 {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` を指定すると、検索対象ディレクトリを追加できます。
- 親ディレクトリの `.xec/commands/` はその配下のすべてのプロジェクトに適用されるため、モノレポのルートは共有コマンドを配置する自然な場所になります。
