---
title: "互動式提示"
description: "支援驗證與取消機制的文字、選取、確認與日期提示元件"
slug: "/zh-tw/docs/kit/prompts"
locale: "zh-tw"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# 互動式提示 {#prompts}

每個提示（prompt）都會回傳一個 Promise。按下 Ctrl-C、Escape 或傳入已中止的 `signal` 時，會解析為 `CANCEL_SYMBOL`。使用回傳值前，請先以 `isCancel` 進行檢查。算繪、回呼或串流所產生的錯誤，會在終端機完成清理後使 Promise 拒絕（reject）。

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

單行輸入。

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

選項：`message`（必填）、`placeholder`、`initialValue`、`defaultValue`、`validate`。

## multiline {#multiline}

多行輸入。按下 `Enter` 會插入換行符號；在輸入結尾連按兩次 `Enter` 即可送出。

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

若設定 `showSubmit: true`，編輯器下方會算繪 `[ submit ]` 按鈕：按 `Tab` 可將焦點移至該按鈕，在按鈕上按 `Enter` 送出，而在編輯器內按 `Enter` 則一律插入換行符號。

選項：包含 `text` 的所有選項，另加 `showSubmit`（預設為 `false`）。

## confirm {#confirm}

是／否切換，可使用方向鍵或 `y`/`n`。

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

遮罩隱藏輸入。

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

從清單中進行單選。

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

選項支援唯讀陣列（readonly arrays）並保留字面值型別。字串、數字或布林值可直接使用其值作為標籤；物件則需要明確提供 `label`。泛型輔助函式可一律傳入 `{ value, label }`。已停用的選項會排除於送出與游標移動之外。`maxItems` 可限制可見視窗的項目數。`initialValue` 可預先選取一個已啟用的選項。`showInstructions: false` 可隱藏底部的鍵盤操作提示列。

## multiselect {#multiselect}

多選；按 `Space` 切換選取狀態，按 `Enter` 送出。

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

依群組標題分組的多選元件；選取群組標題即可選取整個群組。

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

在固定選項清單中透過輸入文字即時篩選的選取元件。

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` 提供相同的搜尋功能並支援多選。`autocomplete({ completeOnTab: true, ... })` 會在按下 Tab 時將焦點所在選項複製到搜尋欄位。公開的 `path` 提示元件預設啟用自動補全。數字零、false 與空字串選項皆為有效的選項值。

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

輸入路徑以縮小選項範圍，按 Tab 補全目前焦點項目，並按 Enter 送出。

## selectKey {#selectkey}

透過單一按鍵作答——選項的 `value` 即為對應按鍵。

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

日期選擇器；使用方向鍵在日、月與年之間移動。

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

選項：`format`、`initialValue`、`defaultValue`、`minDate`、`maxDate`、`validate`。月份名稱與範圍提示訊息可透過 `updateSettings({ date: { ... } })` 進行在地化設定。

## group {#group}

依序執行多個提示，並將答案彙整至單一物件中。每個項目都能接收先前的 `results`。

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

取消操作會在後續提示執行前中止整個群組。`onCancel` 會收到部分已完成的 `results` 以及確切的取消符號作為 `reason`。群組會等待非同步回呼完成後再回傳 `CANCEL_SYMBOL`。任何處理程序終止動作均由呼叫端負責。

## 驗證 {#validation}

`text`、`multiline`、`password` 與 `date` 支援 `validate` 選項：可為回傳錯誤 `string`/`Error`（或回傳 `undefined` 表示通過）的函式，或是遵循 [Standard Schema](https://standardschema.dev) 的驗證器，例如 Zod、Valibot 或 ArkType。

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

驗證會在送出時執行，並支援非同步回呼與結構描述（schemas）。在等待驗證結果期間，提示會顯示 `settings.messages.validating`。等待期間仍可隨時取消，且延遲抵達的驗證結果無法重新開啟已完成的提示。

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

## 取消機制 {#cancellation}

當使用者取消時，每個提示都會解析為匯出的 `CANCEL_SYMBOL`。`isCancel` 為對應的型別守衛（type guard）：

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

提示可透過 `signal` 接收 `AbortSignal`，亦可傳入自訂的 `input`/`output` 串流。無論透過何種路徑結束，終端機模式、游標顯示狀態與註冊的監聽器都會完整還原。若傳入的訊號在呼叫前即已中止，提示會直接回傳取消狀態，而不取得終端機控制權。

## 無障礙輸出 {#accessible-output}

`accessible: true` 會以僅附加（append-only）模式算繪提示更新，移除終端機控制序列並保留純文字，以利螢幕閱讀器與文字紀錄檔使用。此解析機制同樣適用於提示、指示器（indicators）、日誌與串流元件。

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

單次呼叫選項的優先權高於全域設定，其次為 `ACCESSIBLE` 環境變數。明確設定 `false` 可停用該偏好設定。空值、`0` 與 `false` 等環境變數值皆視為停用。互動式提示仍需等待輸入；命令列應用程式在 CI 與管線環境中應明確選擇非互動式執行路徑。

## 鍵盤操作 {#keyboard}

方向鍵用於導覽；所有元件皆支援 `h`/`j`/`k`/`l` 作為 vim 別名，按 `Escape` 取消。可透過 `updateSettings({ aliases: { w: 'up' } })` 註冊額外別名——請參閱[色彩與佈景主題](./theming.md#global-settings)。

## 延伸閱讀 {#see-also}

- [元件](./components.md) - 旋轉指示器、進度條、提示筆記
- [表格](./table.md) - 靜態與互動式表格
- [色彩與佈景主題](./theming.md) - 一次調整所有提示的樣式
