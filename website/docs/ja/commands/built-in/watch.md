---
title: "watch"
description: "指定したディレクトリを監視し、コマンド、タスク、またはスクリプトを実行する"
slug: "/ja/docs/commands/built-in/watch"
locale: "ja"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

ローカル、SSH、Docker、または Kubernetes ターゲット上のファイルを監視し、変更が検知されたときにアクションを実行します。生成されたファイルや依存関係が対象外である場合は、チェックアウト全体ではなく小さなソースディレクトリを指定してください。

## 書式 {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## 引数 {#arguments}

- `<target>`: `local`、`hosts.name`、`containers.name`、または `pods.name`。
- `[paths...]`: 監視するディレクトリ。省略時はカレントディレクトリになります。

## オプション {#options}

| オプション | 意味 |
| --- | --- |
| `--command <command>` | 選択したターゲット上でシェルコマンドを実行します。 |
| `--task <task>` | 構成された Xec タスクを実行します。 |
| `--script <script>` | Xec を通じて JavaScript または TypeScript スクリプトを実行します。 |
| `--pattern <pattern>` | ベースネームのパターンを含めます。複数回指定できます。 |
| `--exclude <pattern>` | パスを除外します。セマンティクスは後述のターゲットに依存します。 |
| `-d, --debounce <ms>` | 連続した変更後にアクションを遅延させます。デフォルトは `300` です。 |
| `--initial` | ウォッチャーの準備が整った後に 1 回実行します。 |
| `--poll` | **ローカル** ターゲットでファイルシステムポーリングを使用します。 |
| `--interval <ms>` | ローカルのポーリング間隔またはリモートのフォールバック間隔。デフォルトは `1000` です。 |
| `-p, --profile <profile>` | 構成プロファイルを選択します。 |
| `-i, --interactive` | ターゲット、パス、およびアクションを対話的に指定します。 |
| `-c, --config <path>` | 構成ファイルを選択します。 |
| `--dry-run` | アクションを開始せずに、選択されたターゲット、パス、およびアクションを出力します。 |
| `--quiet`, `--verbose` | 診断出力を制御します。 |

アクションは `--command`、`--task`、または `--script` のいずれか 1 つを指定してください。

## 使用例 {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## パターン構文 {#pattern-syntax}

`--pattern` は完全な相対パスではなく、**ベースネーム** に一致します。`*.ts` や `config?.json` のようなシンプルな `*` および `?` パターンを使用してください。複数のファイルタイプを指定する場合はオプションを繰り返し指定します。ブレース展開や再帰的なパスグロブはサポートされているマッチャー仕様ではありません。

現在のソースでは、ファイル名のパターンに含まれる記号のうち、`*` と `?` 以外はすべてその文字自体に一致します。たとえば、`*.ts` は `report.ts` に一致しますが、`reports` には一致しません。

`src/**/*.ts` のようなローカルの位置引数パスを指定すると、`src` を監視ルートとして選択し、最後のベースネームセグメントに再帰的に一致させます。スキャン範囲を明確にするためにも、明示的なルートと `--pattern '*.ts'` を指定することを推奨します。

## 除外パターン {#exclude-patterns}

ローカル監視の場合、除外指定はリテラルのパス断片になります。`node_modules`、`.git`、`dist`、または `.test.` などを使用してください。`**/*.test.*` はローカル除外グロブとしては機能しません。

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

リモートターゲットでは、除外指定は `inotifywait --exclude` に渡され、マッチャーは正規表現として扱われます。`stat` ベースのリモートフォールバックでは、ファイル単位の除外イベントは提供されません。

## アクションの種類 {#action-types}

コマンドは選択したターゲット上で実行されます。スクリプトは Xec のスクリプトローダーを使用し、選択したターゲットと実行エンジンをコンテキストに含めて実行されます。タスクはプロジェクトで構成されたタスク定義を使用します。アクションが失敗してもエラーが報告されるだけで、監視は継続されます。

## デバウンス処理 {#debouncing}

指定した静止間隔内の変更は、1 つのスケジュールされたアクションにまとめられます。間隔を長くすると、複数のファイルを保存する際の作業負荷を軽減できます。

```bash
xec watch local src --task build --debounce 1000
```

デバウンスはビルドスケジューラーではありません。前のアクションがまだ実行中であっても、後続の変更によって新しいアクションが開始されることがあります。ビルドを直列化または調整する必要があるワークフローでは、[Ops ワークフロー API](../../ops/workflow.md) を通じてそのポリシーを管理してください。

## ポーリングとネイティブウォッチャー {#polling-vs-native-watchers}

ローカルのネイティブ監視は Node の `fs.watch` を使用しており、オペレーティングシステムの通知に依存します。それらの通知が信頼できないファイルシステムでは `--poll` を選択してください。ポーリングは指定間隔ごとに選択されたルートをスキャンし、ファイルの ID、サイズ、および更新メタデータを監視します。書き込み側が更新時刻を保持するようなアトミック置換であっても検知できます。

ポーリングは選択されたファイル数に比例したファイルシステム負荷がかかります。2 回のスキャンの間に作成されて削除された変更は検知されません。どちらのモードも永続的なイベントジャーナルではありません。

## リモート監視の実装 {#remote-watching-implementation}

SSH、Docker、および Kubernetes ターゲットは、ターゲットのコマンド実行を通じて `inotifywait` を実行します。このツールが利用できない場合、リモートシェルはファイルの最大更新時刻を比較する方式にフォールバックします。`--interval` は秒単位の整数に丸められ、最小値は 1 秒です。GNU および BSD の `stat` がサポートされています。

このフォールバックはディレクトリレベルの変更を報告するものであり、ファイルの追加と削除を損失なく記録するシーケンスではありません。最大更新時刻が変わらない変更は検知されない場合があります。`--poll` はローカルの FileWatcher バックエンドを選択するものであり、別のリモートトランスポートを強制するものではありません。リモート監視プロセスや接続が失敗した場合の自動再接続は保証されません。

## エラーハンドリング {#error-handling}

ローカルウォッチャーは、すべての監視ルートが受け入れられたときにのみ準備完了となります。存在しないルートや読み取り不能なルートがある場合、準備完了メッセージや初回アクションの前に失敗します。その後のウォッチャーエラーや予期しない終了はフォアグラウンドコマンドを失敗させ、監視リソースを解放します。アクションの失敗はこれとは別であり、ウォッチャーが監視を継続する間にログに記録されます。

## シグナル処理 {#signal-handling}

最初の `SIGINT` または `SIGTERM` はコマンドをキャンセルし、管理下のアクションとウォッチャーのクリーンアップを待機します。Xec はクリーンアップの経過時間を報告します。2 回目の終了シグナルは明示的に強制終了を行い、クリーンアップが不完全なまま残る可能性があります。`SIGUSR1` による構成リロードハンドラーはありません。

## 終了コード {#exit-codes}

終了ステータスは `SIGINT` 後が `130`、`SIGTERM` 後が `143` です。ドライランが成功すると `0` を返します。ウォッチャーのセットアップエラーやランタイムエラーには、パスが存在しない場合の `10` や権限拒否の `11` を含む共通の [CLI 終了コード](../cli-reference.md#exit-codes) が使用されます。

## 構成 {#configuration}

コマンドのデフォルト設定は `.xec/config.yaml` の `commands.watch` 配下に記述します。

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## プログラムからの監視 {#programmatic-watching}

共通のウォッチャーは `@xec-sh/loader/watch` から利用できます。デフォルト設定は CLI とは異なり、デバウンスは `200` ms、対象はスクリプト拡張子のみ、除外対象は `node_modules`、`.git`、`dist`、`coverage`、および `.turbo` となっています。すべてのファイルタイプを監視するには `extensions: []` を設定してください。`ignore` にはリテラルのパス断片を指定します。

現在のソースでは、ネイティブ監視とポーリングのどちらでも、指定した監視ルートごとに、そのルートからの相対パスと各断片を照合します。たとえば、`dist/src` を監視ルートに明示的に指定すると、デフォルトのフィルターでは `dist/src/index.ts` が監視対象に含まれ、`dist/src/dist/generated.ts` は引き続き除外されます。

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

`start()` を呼び出す前にリスナーをアタッチしてください。`ready` は選択されたすべてのルートが監視状態になったことを意味し、`error` はウォッチャーを閉じ、`close` はそのライフサイクルの終了境界を通知します。イベントには絶対パスの `path` と監視ルートからの相対パス `relativePath` が含まれます。`persistent` のデフォルトは `true` であり、プロセスを生かし続けないバックグラウンドウォッチャーにする場合のみ `false` を指定します。`close()` はべき等です。すでに開始されているウォッチャーを再度開始しても重複したサブスクリプションは作成されず、一度閉じられたウォッチャーは再開できません。

初回のビルドは呼び出し側が管理します。ウォッチャーは初回のファイル変更を擬似生成したり、非同期イベントハンドラーを直列化したりはしません。

## 関連コマンド {#related-commands}

- [run](run.md): スクリプトおよびタスクを実行します。
- [on](on.md): SSH ホスト上でコマンドを実行します。
- [in](in.md): コンテナまたは Pod 内でコマンドを実行します。
- [logs](logs.md): ターゲットのログを確認します。
