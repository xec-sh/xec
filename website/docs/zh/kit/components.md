---
title: "组件"
description: "日志输出、提示框、边框盒、加载指示器、进度条以及任务运行器"
slug: "/zh/docs/kit/components"
locale: "zh"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# 组件 {#components}

输出组件沿用与交互提示一致的视觉风格：左侧引导线、主题化符号，以及带 ASCII 回退的 Unicode 字符集。

## log {#log}

分级单行输出。

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

每个级别都会从主题中获取对应符号（`info`、`success`、`warning`、`error` 角色）。

## intro / outro / cancel {#intro--outro--cancel}

开启和结束一个交互提示流程：

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

带边框的消息块。两者均接收 `(message, title?, opts?)` 参数：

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

返回的对象包含：`start(msg)`、`stop(msg)`、`error(msg)`、`cancel(msg)`、用于在运行途中更新文本的 `message(msg)`、`clear()` 以及 `isCancelled`。

选项：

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

`enabled: false` 会禁用渲染、定时器、输入以及进程监听器，同时保留指示器方法。请将其用于静默模式和机器输出模式命令。

自定义动画可直接传入 `frames: string[]` 和 `delay: number`。管道和 CI 输出会使用带周期性心跳的仅追加（append-only）进度输出。`accessible: true` 同样会为终端选择纯文本仅追加输出。传入 `input`、`output` 和 `signal` 可将指示器绑定到所属操作。`stop` 报告成功、`error` 报告失败、`cancel` 报告取消。每次结束状态都会恢复终端状态并移除其监听器。

## progress {#progress}

在 spinner 生命周期基础上增加 `advance` 方法的进度条：

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

按顺序运行一组函数，每个函数各自对应一个 spinner：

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

位于标题下方的实时日志块，在任务完成时自动折叠——运行时展示输出，完成后保留摘要：

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

在 CI、管道或无障碍模式下，每条消息都会立即输出，任务完成时仅追加一次结果。`limit` 用于限制实时终端视口行数。`retainLog` 会在最终终端报告中保留较早的视口行。

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

原始片段会在其分组内拼接。标题和数据中的终端控制命令会被移除，同时保留显示样式。无障碍输出还会剥离样式序列。

## stream {#stream}

将异步可迭代对象（async iterable）以交互提示风格写入终端——适合将进程输出通过 Kit 样式管道展示：

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`、`info`、`success`、`step`、`warn`/`warning` 和 `error` 接受与 `log` 相同的输出流、引导线、间距和无障碍选项。每个分块都是纯文本，因此如需换行请包含换行符。输出还会按目标宽度自动折行，同时保留跨分块拆分的 Unicode 字素簇（grapheme）与样式。

返回的 Promise 会等待目标流写入完成，并在源或目标发生错误时 reject。提前退出会关闭源迭代器。系统会在输入分块之间检查取消状态，因此对于可能阻塞在 I/O 上的生产者，请传入相同的 `AbortSignal`。控制字符串载荷会使用有界内存进行增量丢弃。

## 另请参阅 {#see-also}

- [交互提示](./prompts.md)
- [表格](./table.md)
- [颜色与主题](./theming.md)
