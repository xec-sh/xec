---
title: "色彩與主題設定"
description: "prism 色彩建構器與可一次重新設定所有元件樣式的主題系統"
slug: "/zh-tw/docs/kit/theming"
locale: "zh-tw"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# 色彩與主題設定 {#colors--theming}

分為兩層：`prism` 用於建構帶有 ANSI 色彩的字串；主題（theme）則決定套件自身元件所使用的色彩。

## prism {#prism}

具備自動能力偵測的可鏈式呼叫色彩建構器 — 支援全彩（truecolor）、256 色、16 色或無色彩，並會依據終端機的支援程度自動降級取樣：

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

### 樣式與色彩 {#styles-and-colors}

- 修飾符：`bold`、`dim`、`italic`、`underline`、`overline`、`inverse`、`hidden`、`strikethrough`、`visible`、`reset`
- 具名色彩：`black`、`red`、`green`、`yellow`、`blue`、`magenta`、`cyan`、`white`、`gray`，以及 `*Bright` 變體
- 背景色：`bgRed`、`bgCyanBright`、`bgHex('#222')` 等
- 色彩模型：`hex`、`rgb`、`hsl`、`hsv`、`css` — 每一種皆有對應的 `bg` 背景色版本

### 色彩運算 {#color-math}

轉換會套用至呼叫鏈當前的色彩上：

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

支援方法：`mix(color, ratio)`、`lighten`、`darken`、`saturate`、`desaturate`、`rotate(degrees)`、`invert()`、`grayscale()`。

### 偵測與控制 {#detection-and-control}

色彩支援度會依輸出串流個別偵測；`NO_COLOR` 與 `FORCE_COLOR=0` 會完全停用色彩。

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

## 主題系統 {#the-theme}

元件從不直接指定色彩名稱 — 它們指定的是角色（roles），而主題會將角色對應至實際色彩。以下七個角色涵蓋整個套件：

| 角色 | 用途 |
|------|----------|
| `accent` | 焦點與選取狀態：目前步驟、反白顯示的選項 |
| `activity` | 動態效果：旋轉指示器影格、進度條填充 |
| `success` | 已完成的步驟、通過狀態 |
| `warning` | 需要注意，尚未失敗 |
| `error` | 失敗、已取消、無效狀態 |
| `info` | 中性資訊 |
| `muted` | 結構元素：邊欄、外框、提示文字、停用項目 |

預設主題在常見的綠／黃／紅狀態三色之外，將 `accent` 對應至青色（cyan），並將 `activity` 對應至洋紅色（magenta）。

### 重新設定樣式 {#restyling}

`updateSettings` 會依角色逐一合併 — 只指定單一角色不會重設其他角色：

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

每個角色可以是任何 `(text: string) => string` 函式，因此可直接套用品牌色彩：

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` 匯出原始的色彩對應；目前的設定則位於 `settings.theme`。

## 全域設定 {#global-settings}

`updateSettings` 除了主題之外，也能控制提示元件（prompt）的行為：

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

支援的操作動作包含 `up`、`down`、`left`、`right`、`space`、`enter` 與 `cancel`。

`isAccessible(accessible?)` 的解析順序為：單次呼叫覆寫值、其次 `settings.accessible`、最後 `ACCESSIBLE`。提示元件與指示器算繪會共用此判斷邏輯。明確傳入 `false` 將會覆寫已啟用的環境變數值。有關輸入需求，請參閱[提示無障礙支援](./prompts.md#accessible-output)。

## 另請參閱 {#see-also}

- [提示元件](./prompts.md)
- [元件](./components.md)
- [表格](./table.md)
