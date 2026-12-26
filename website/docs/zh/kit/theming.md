---
title: "颜色与主题"
description: "prism 颜色构建器以及可一次重设所有组件样式的主题系统"
slug: "/zh/docs/kit/theming"
locale: "zh"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# 颜色与主题 {#colors--theming}

分为两层：`prism` 负责构建带有 ANSI 颜色的字符串；主题（Theme）则决定 Kit 自身组件所使用的配色。

## prism {#prism}

一个支持自动终端能力检测的链式颜色构建器——自动适配真彩色（truecolor）、256 色、16 色或无颜色，并自动降级到终端支持的色彩空间：

```typescript
import { prism } from '@xec-sh/kit';

console.log(prism.red('Error'));
console.log(prism.bold.cyan('Heading'));
console.log(prism.bgYellow.black(' WARN '));

// Any color model; rendered at the terminal's best level
console.log(prism.hex('#ff0000')('exact red'));
console.log(prism.rgb(0, 255, 0)('green'));
console.log(prism.hsl(200, 100, 50)('blue'));
console.log(prism.css('rebeccapurple')('CSS named color'));
```

### 样式与颜色 {#styles-and-colors}

- 修饰符：`bold`、`dim`、`italic`、`underline`、`overline`、`inverse`、`hidden`、`strikethrough`、`visible`、`reset`
- 具名颜色：`black`、`red`、`green`、`yellow`、`blue`、`magenta`、`cyan`、`white`、`gray`，以及对应的 `*Bright` 变体
- 背景色：`bgRed`、`bgCyanBright`、`bgHex('#222')` 等
- 色彩模型：`hex`、`rgb`、`hsl`、`hsv`、`css` —— 每种均配有对应的 `bg` 背景版本

### 色彩运算 {#color-math}

色彩变换会作用于当前链上的颜色：

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

可用方法：`mix(color, ratio)`、`lighten`、`darken`、`saturate`、`desaturate`、`rotate(degrees)`、`invert()`、`grayscale()`。

### 检测与控制 {#detection-and-control}

颜色支持按输出流分别检测；`NO_COLOR` 和 `FORCE_COLOR=0` 会彻底禁用颜色。

```typescript
import { prism, ColorLevel } from '@xec-sh/kit';

const styled = prism.cyan('Connected');
prism.colorLevel();          // ColorLevel: None | Basic | Ansi256 | TrueColor
prism.supportsColor();       // boolean
prism.strip(styled);         // remove ANSI codes
prism.stringLength(styled);  // visible length
prism.stderr.red('to stderr');            // instance bound to stderr detection
const forced = prism.create({ level: ColorLevel.TrueColor });
```

## 主题 {#the-theme}

组件从不直接硬编码具体颜色——它们引用的是语义角色（role），而主题负责将角色映射到具体颜色。Kit 共包含七个语义角色：

| 角色 | 用途 |
|------|----------|
| `accent` | 焦点与选中状态：当前步骤、高亮选项 |
| `activity` | 动态指示：加载旋转帧、进度条填充 |
| `success` | 已完成的步骤、通过状态 |
| `warning` | 需要关注，但尚未失败 |
| `error` | 失败、已取消、无效 |
| `info` | 中性提示信息 |
| `muted` | 结构元素：分隔条、边框、提示语、禁用项 |

默认主题在常规的绿/黄/红状态三原色基础上，将 `accent` 映射为青色（cyan），将 `activity` 映射为洋红色（magenta）。

### 重设样式 {#restyling}

`updateSettings` 按角色粒度进行合并——只指定某一个角色不会重置其他角色：

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

每个角色都是一个 `(text: string) => string` 函数，因此可以直接使用品牌配色：

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` 导出了原始的默认映射；当前生效的主题保存在 `settings.theme` 中。

## 全局设置 {#global-settings}

除主题外，`updateSettings` 还可以控制交互提示（prompt）的行为：

```typescript
import { updateSettings } from '@xec-sh/kit';

updateSettings({
  // Extra key aliases for prompt actions (added, never overwritten).
  // Defaults already include vim keys (h/j/k/l) and Escape = cancel.
  aliases: { w: 'up', s: 'down' },

  // Shared lifecycle and validation messages
  messages: { cancel: 'Aborted', error: 'Failed', validating: 'Checking…' },

  // Append-only terminal output
  accessible: true,

  // The vertical guide bar on the left of prompts
  withGuide: false,

  // Date prompt localization
  date: {
    monthNames: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    messages: {
      invalidMonth: 'Es gibt nur 12 Monate',
    },
  },
});
```

支持的动作包括 `up`、`down`、`left`、`right`、`space`、`enter` 和 `cancel`。

`isAccessible(accessible?)` 按以下优先级解析无障碍模式：单次调用参数覆盖值 > `settings.accessible` > `ACCESSIBLE` 环境变量。提示词与指示器的渲染共用这一判断结果。显式传入 `false` 会覆盖已启用的环境变量值。输入要求详见[交互提示无障碍输出](./prompts.md#accessible-output)。

## 另请参阅 {#see-also}

- [交互提示](./prompts.md)
- [组件](./components.md)
- [表格](./table.md)
