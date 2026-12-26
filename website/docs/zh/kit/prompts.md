---
title: "交互式提示"
description: "支持校验与取消的文本、选择、确认及日期提示"
slug: "/zh/docs/kit/prompts"
locale: "zh"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# 交互式提示 {#prompts}

每个提示都会返回一个 Promise。按下 Ctrl-C、Escape 或传入已中止的 `signal` 时，都会以 `CANCEL_SYMBOL` 解析（resolve）。使用返回值前请先通过 `isCancel` 进行检查。渲染、回调函数或流（streams）产生的错误会在终端清理完成后拒绝（reject）该 Promise。

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

单行文本输入。

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

选项：`message`（必填）、`placeholder`、`initialValue`、`defaultValue`、`validate`。

## multiline {#multiline}

多行输入。按 `Enter` 插入换行符；在输入末尾连续按两次 `Enter` 提交。

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

当 `showSubmit: true` 时，编辑器下方会渲染一个 `[ submit ]` 按钮：按 `Tab` 聚焦该按钮，在按钮上按 `Enter` 提交，而在编辑器内按 `Enter` 始终只插入换行符。

选项：包含 `text` 支持的所有选项，外加 `showSubmit`（默认 `false`）。

## confirm {#confirm}

是/否切换，支持方向键或 `y`/`n`。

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

掩码输入。

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

从列表中单选。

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

选项支持只读数组，并保留字面量值类型。字符串、数字或布尔值可以直接将其值用作标签；对象则需要显式提供 `label`。泛型辅助函数始终可以传入 `{ value, label }`。禁用的选项会从提交与光标移动中排除。`maxItems` 用于限制可见窗口的条数。`initialValue` 可预选一个已启用的选项。`showInstructions: false` 会隐藏底部的按键提示栏。

## multiselect {#multiselect}

多选；按 `Space` 切换选中状态，按 `Enter` 提交。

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

带有分组标题的多选；选中标题即可全选该分组。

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

在固定选项列表上输入字符以筛选并选择。

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` 提供同样的搜索体验并支持多选。`autocomplete({ completeOnTab: true, ... })` 会在按下 Tab 时将当前聚焦的选项复制到搜索框中。公开的 `path` 提示默认启用此补全行为。零值、false 以及空字符串依然是有效的选项值。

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

输入路径以缩小可选项范围，使用 Tab 补全当前聚焦的条目，按 Enter 提交。

## selectKey {#selectkey}

单键响应——选项的 `value` 即对应按键。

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

日期选择器；方向键可在日、月、年之间移动。

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

选项：`format`、`initialValue`、`defaultValue`、`minDate`、`maxDate`、`validate`。月份名称与范围提示信息可通过 `updateSettings({ date: { ... } })` 进行本地化配置。

## group {#group}

按顺序运行多个提示，并将答案收集到一个对象中。每个条目都会接收前面已经得到的 `results`。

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

取消操作会在后续提示开始前中止整组提示。`onCancel` 会收到部分已完成的 `results` 以及作为 `reason` 的精确取消符号。该组会等待异步回调完成，然后返回 `CANCEL_SYMBOL`。调用方自行负责任何进程终止操作。

## 校验 {#validation}

`text`、`multiline`、`password` 和 `date` 均接受 `validate` 选项：它可以是一个返回错误 `string`/`Error`（或返回 `undefined` 表示通过）的函数，也可以是一个 [Standard Schema](https://standardschema.dev) 校验器（例如 Zod、Valibot 或 ArkType）。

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

校验在提交时运行，支持异步回调与 Schema。在等待结果期间，提示会显示 `settings.messages.validating`。此时仍可触发取消操作，且延迟返回的结果无法重新打开已完成的提示。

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

## 取消 {#cancellation}

当用户取消时，每个提示都会以导出的 `CANCEL_SYMBOL` 解析。`isCancel` 是对应的类型守卫：

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

提示通过 `signal` 接受 `AbortSignal`，也支持自定义 `input`/`output` 流。在每条完成路径上都会恢复终端模式、光标可见性及已注册的自有监听器。如果在调用前传入的信号就已经处于中止状态，则会直接返回取消结果而不会接管终端所有权。

## 无障碍输出 {#accessible-output}

`accessible: true` 会以仅追加（append-only）的方式渲染提示更新。它会移除终端控制序列并保留普通文本，便于屏幕阅读器和文本记录工具读取。提示、状态指示器、日志和流共用同一套解析器。

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

单次调用的选项优先级高于全局设置，其次是 `ACCESSIBLE` 环境变量。显式传入 `false` 会禁用该偏好。空的环境变量以及 `0`、`false` 均视为禁用。交互式提示仍然需要输入；在 CI 和管道场景中，命令行应用应显式选择非交互式执行路径。

## 键盘操作 {#keyboard}

方向键用于导航；`h`/`j`/`k`/`l` 在各处均可作为 Vim 别名使用，`Escape` 用于取消。可通过 `updateSettings({ aliases: { w: 'up' } })` 注册额外按键别名——参阅[颜色与主题](./theming.md#global-settings)。

## 另请参阅 {#see-also}

- [组件](./components.md) - 加载指示器、进度条、提示框
- [表格](./table.md) - 静态表格与交互式表格
- [颜色与主题](./theming.md) - 一键调整所有提示的样式
