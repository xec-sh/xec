---
title: "コンポーネント"
description: "ログ出力、ノート、ボックス、スピナー、プログレスバー、およびタスクランナー"
slug: "/ja/docs/kit/components"
locale: "ja"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# コンポーネント {#components}

出力コンポーネントはプロンプトのデザインと統一されており、左側のガイドバー、テーマ設定されたシンボル、および ASCII フォールバック付きの Unicode を使用します。

## log {#log}

レベル付きの 1 行出力です。

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

各レベルはテーマ（`info`、`success`、`warning`、`error` ロール）からシンボルを描画します。

## intro / outro / cancel {#intro--outro--cancel}

プロンプトフローの開始と終了を表します。

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

枠付きのメッセージブロックです。どちらも `(message, title?, opts?)` を受け取ります。

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

戻り値オブジェクトには `start(msg)`、`stop(msg)`、`error(msg)`、`cancel(msg)`、実行中にテキストを更新する `message(msg)`、`clear()`、および `isCancelled` があります。

オプションは以下の通りです。

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` は、インジケーターのメソッドを保持したまま、レンダリング、タイマー、入力およびプロセスリスナーを無効にします。Quiet モードや機械向け出力のコマンドで使用してください。

カスタムアニメーションでは `frames: string[]` と `delay: number` を直接渡します。パイプや CI 出力では、定期的なハートビート付きの追記専用プログレスが使用されます。`accessible: true` もターミナル向けにプレーンな追記専用テキストを選択します。`input`、`output`、および `signal` を渡して、インジケーターをその所有操作に接続してください。`stop` は成功を報告し、`error` は失敗を報告し、`cancel` はキャンセルを報告します。各完了処理はターミナルを復元し、リスナーを削除します。

## progress {#progress}

スピナーのライフサイクルに加えて `advance` を備えたプログレスバーです。

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

関数のリストを、それぞれ独自のスピナー付きで実行します。

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

タイトル配下のライブログブロックで、実行中は出力が表示され、完了すると折りたたまれてサマリーだけが残ります。

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

CI、パイプ、またはアクセシブルモードでは、各メッセージは即座に出力され、完了時に結果が 1 回追加されます。`limit` はライブターミナルのビューポート行数を制限します。`retainLog` は最終的なターミナルレポートのために古いビューポート行を保持します。

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

生のフラグメントはそのグループ内で結合されます。タイトルおよびデータ内のターミナル制御コマンドは削除されますが、表示スタイルは保持されます。アクセシブル出力ではスタイルも除去されます。

## stream {#stream}

非同期イテラブルをプロンプトスタイルの出力としてターミナルに書き込みます。プロセスの出力を Kit の見た目に揃えてパイプする場合に便利です。

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`、`info`、`success`、`step`、`warn`/`warning`、および `error` は、`log` と同じ出力、ガイド、間隔、およびアクセシビリティのオプションを受け付けます。各チャンクはテキストであるため、改行を意図する箇所には改行文字を含めてください。また、出力はチャンクをまたいで分割された Unicode グラフェムやスタイルを保持したまま、出力先の幅に合わせて折り返されます。

返される Promise は出力先への書き込み完了を待機し、ソースまたは出力先のエラーで reject されます。早期終了時はソースイテレーターを閉じます。キャンセルは入力チャンク間でチェックされるため、I/O 待機を行う可能性のあるプロデューサーには同じ `AbortSignal` を渡してください。制御文字列のペイロードは、制限されたメモリを使用して段階的に破棄されます。

## 関連項目 {#see-also}

- [プロンプト](./prompts.md)
- [テーブル](./table.md)
- [カラーとテーマ設定](./theming.md)
