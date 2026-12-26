---
title: "プロンプト"
description: "バリデーションとキャンセル機能を備えたテキスト、選択、確認、日付プロンプト"
slug: "/ja/docs/kit/prompts"
locale: "ja"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# プロンプト {#prompts}

すべてのプロンプトは Promise を返します。Ctrl-C、Escape、および中断された `signal` は `CANCEL_SYMBOL` で解決されます。値を使用する前に `isCancel` で確認してください。レンダリング、コールバック、またはストリームからのエラーは、ターミナルのクリーンアップ後に Promise を拒否（reject）します。

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

単一行入力。

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

オプション: `message`（必須）、`placeholder`、`initialValue`、`defaultValue`、`validate`。

## multiline {#multiline}

複数行入力。`Enter` で改行を挿入し、入力の末尾で `Enter` を 2 回押すと確定します。

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

`showSubmit: true` を指定すると、エディタの下に `[ submit ]` ボタンが表示されます。`Tab` でボタンにフォーカスし、ボタン上で `Enter` を押すと確定します。エディタ内での `Enter` は常に改行を挿入します。

オプション: `text` が受け取るすべてのオプションに加え、`showSubmit`（デフォルト `false`）。

## confirm {#confirm}

はい／いいえのトグル。矢印キーまたは `y`/`n` で選択します。

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

マスク入力。

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

リストからの単一選択。

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

オプションは readonly 配列を受け取り、リテラル値の型を保持します。文字列、数値、または真偽値はその値をラベルとして使用できます。オブジェクトには明示的な `label` が必要です。汎用ヘルパーでは常に `{ value, label }` を指定できます。無効化された選択肢は確定対象やカーソル移動から除外されます。`maxItems` は表示ウィンドウの上限を設定します。`initialValue` は有効なオプションを事前選択します。`showInstructions: false` はキーボード操作ヒントのフッターを非表示にします。

## multiselect {#multiselect}

複数選択。`Space` で切り替え、`Enter` で確定します。

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

グループ見出しの下にオプションを配置した複数選択。見出しを選択するとそのグループ全体が選択されます。

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

固定のオプションリストに対して入力で絞り込む選択プロンプト。

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` は同じ検索機能を備えた複数選択を提供します。`autocomplete({ completeOnTab: true, ... })` は Tab キー押下時にフォーカス中の選択肢を検索フィールドにコピーします。公開されている `path` プロンプトではデフォルトで補完が有効です。`0`、`false`、空文字列の選択肢も有効なオプション値として扱われます。

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

パスを入力して選択肢を絞り込み、Tab でフォーカス中のエントリを補完し、Enter で確定します。

## selectKey {#selectkey}

単一のキー押下で回答します。オプションの `value` がキーになります。

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

日付ピッカー。矢印キーで日、月、年の間を移動します。

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

オプション: `format`、`initialValue`、`defaultValue`、`minDate`、`maxDate`、`validate`。月名や範囲エラーメッセージは `updateSettings({ date: { ... } })` を通じてローカライズできます。

## group {#group}

複数のプロンプトを順番に実行し、回答を 1 つのオブジェクトにまとめます。各エントリにはそれ以前の `results` が渡されます。

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

キャンセルされると後続のプロンプトを実行する前にグループが停止します。`onCancel` は部分的に完了した `results` と、厳密なキャンセルシンボルを `reason` として受け取ります。グループは非同期コールバックを await した後、`CANCEL_SYMBOL` を返します。プロセスの終了処理は呼び出し元が管理します。

## バリデーション {#validation}

`text`、`multiline`、`password`、`date` は `validate` オプションを受け取ります。これにはエラーの `string`/`Error`（または受け入れる場合は `undefined`）を返す関数、あるいは Zod、Valibot、ArkType などの [Standard Schema](https://standardschema.dev) バリデータを指定できます。

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

バリデーションは確定時に実行され、非同期コールバックおよびスキーマを受け付けます。結果を待機している間、プロンプトは `settings.messages.validating` を表示します。待機中もキャンセルは可能であり、遅延して返ってきた結果によって完了済みのプロンプトが再び開かれることはありません。

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## キャンセル {#cancellation}

ユーザーがキャンセルすると、すべてのプロンプトはエクスポートされた `CANCEL_SYMBOL` で解決されます。`isCancel` が型ガードになります。

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

プロンプトは `signal` を通じた `AbortSignal` およびカスタムの `input`/`output` ストリームを受け付けます。ターミナルモード、カーソル可視性、および所有するリスナーは、どの完了パスでも復元されます。呼び出し前にすでに中断されているシグナルは、ターミナルの所有権を取得せずにキャンセルを返します。

## アクセシブルな出力 {#accessible-output}

`accessible: true` は追記専用のプロンプト更新をレンダリングします。ターミナル制御シーケンスを除去し、スクリーンリーダーやトランスクリプト向けに通常のテキストを保持します。同じリゾルバがプロンプト、インジケータ、ログ、およびストリームで使用されます。

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

呼び出し単位のオプションはグローバル設定より優先され、次に `ACCESSIBLE` 環境変数が続きます。明示的な `false` はその優先設定を無効にします。空文字列、`0`、`false` の環境変数値は無効として扱われます。対話型プロンプトには引き続き入力が必要です。コマンドラインアプリケーションでは、CI やパイプ向けに明示的な非対話型パスを選択するようにしてください。

## キーボード {#keyboard}

矢印キーで移動し、`h`/`j`/`k`/`l` はどこでも vim エイリアスとして機能します。`Escape` でキャンセルします。追加のエイリアスは `updateSettings({ aliases: { w: 'up' } })` で登録できます。[カラーとテーマ設定](./theming.md#global-settings)を参照してください。

## 関連項目 {#see-also}

- [コンポーネント](./components.md) - スピナー、プログレス、ノート
- [テーブル](./table.md) - 静的テーブルと対話型テーブル
- [カラーとテーマ設定](./theming.md) - すべてのプロンプトのスタイルを一括変更
