---
title: "Kit 函式庫"
description: "命令列應用程式的終端機提示、載入動畫、表格與色彩工具"
slug: "/zh-tw/docs/kit"
locale: "zh-tw"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit 函式庫 {#kit-library}

`@xec-sh/kit` 為 Xec 的 CLI 提供終端機 UI，同時也能作為獨立函式庫，用於建立互動提示、載入動畫（spinners）、進度條、表格與色彩樣式。它支援 Node.js 20+ 與 Bun 1.2+。Kit 0.13 沒有任何執行時期相依套件。終端機控制與色彩共用 Kit 自帶的 ANSI 模組。

請為 npm 設定[專案登錄檔](../introduction/installation.md#project-installation)。

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

提示核心改編自 [Clack](https://github.com/bombshell-dev/clack)（MIT）。

## 完整的提示流程 {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## 功能一覽 {#what-is-where}

| 領域 | 匯出項目 | 頁面 |
|------|---------|------|
| 輸入提示 | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [互動提示](./prompts.md) |
| 輸出元件 | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [輸出元件](./components.md) |
| 表格 | `table`, `interactiveTable`, `exportToCSV` 與其他匯出器 | [表格](./table.md) |
| 色彩與佈景主題 | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [色彩與佈景主題](./theming.md) |

## 設計原則 {#design-rules}

- **每個提示皆可取消。** 按下 Ctrl-C、Escape 或觸發已中止的訊號會回傳 `CANCEL_SYMBOL`。在使用結果前先透過 `isCancel` 進行型別縮窄（narrow）。已取消的群組會停止執行剩餘的提示。
- **單一佈景主題，七種語意角色。** 元件絕不寫死色彩——而是從佈景主題（`accent`、`activity`、`success`、`warning`、`error`、`info`、`muted`）取值，只需呼叫一次 `updateSettings` 即可重新設定整體樣式。請參閱[色彩與佈景主題](./theming.md)。
- **Unicode 與 ASCII 自動降級。** 在不支援 Unicode 的終端機上，符號、載入動畫影格與邊框會自動降級為 ASCII 字元。
- **共用的無障礙輸出。** 單次呼叫選項、全域設定以及 `ACCESSIBLE` 環境變數可讓提示與指示器採用純附加（append-only）的呈現模式。
- **可插拔的驗證機制。** 提示元件可接受一般函式，或任何支援同步或非同步結果的 [Standard Schema](https://standardschema.dev) 驗證器。請參閱[互動提示驗證](./prompts.md#validation)。

## 在 Xec 指令碼中使用 {#use-in-xec-scripts}

Xec 指令碼無需額外安裝即可使用 kit——它已透過全域變數 `kit` 以及用於色彩的 `prism` 直接提供：

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## 執行元件範例庫 {#run-the-component-gallery}

每個 Kit 範例都能直接從儲存庫根目錄使用 Bun 執行，無需先建置套件：

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[21 個範例的元件展示庫](https://github.com/xec-sh/xec/tree/main/packages/kit/examples)涵蓋了提示、驗證、自動補全、表格、串流、佈景主題與取消處理。工作區範例會匯入公開的原始碼進入點；已安裝的應用程式則匯入 `@xec-sh/kit`。這些範例僅將狀態保存在記憶體中並使用合成數值；它們不會部署任何基礎設施。

Kit 的終端機色彩輔助工具名為 `prism`。它與用來算繪此文件網站的 Omnitron Prism React 設計系統無關。

## 另請參閱 {#see-also}

- [互動提示](./prompts.md)
- [輸出元件](./components.md)
- [表格](./table.md)
- [色彩與佈景主題](./theming.md)
