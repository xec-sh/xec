---
title: "カラーとテーマ設定"
description: "prism カラービルダーと、すべてのコンポーネントのスタイルを一括変更するテーマ機能"
slug: "/ja/docs/kit/theming"
locale: "ja"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# カラーとテーマ設定 {#colors--theming}

2 つのレイヤーがあります。`prism` は ANSI カラー文字列を構築し、テーマ（theme）は kit 自身のコンポーネントが使用する色を決定します。

## prism {#prism}

自動機能検出を備えたチェーン可能なカラービルダーです — truecolor、256 色、16 色、またはカラーなしを、ターミナルがサポートする形式にダウンサンプリングします:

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

### スタイルとカラー {#styles-and-colors}

- 修飾子: `bold`、`dim`、`italic`、`underline`、`overline`、`inverse`、`hidden`、`strikethrough`、`visible`、`reset`
- 名前付きカラー: `black`、`red`、`green`、`yellow`、`blue`、`magenta`、`cyan`、`white`、`gray`、および `*Bright` バリアント
- 背景色: `bgRed`、`bgCyanBright`、`bgHex('#222')` など
- カラーモデル: `hex`、`rgb`、`hsl`、`hsv`、`css` — それぞれに `bg` 版があります

### カラー演算 {#color-math}

変換はチェーン内の現在のカラーに適用されます:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

利用可能な関数: `mix(color, ratio)`、`lighten`、`darken`、`saturate`、`desaturate`、`rotate(degrees)`、`invert()`、`grayscale()`。

### 検出と制御 {#detection-and-control}

カラーサポートはストリームごとに検出されます。`NO_COLOR` および `FORCE_COLOR=0` はカラーを完全に無効化します。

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

## テーマ {#the-theme}

コンポーネントは色を直接指定せず、ロール（役割）を指定します。そしてテーマがロールを色にマッピングします。kit 全体で 7 つのロールが用意されています:

| ロール | 用途 |
|------|------|
| `accent` | フォーカスと選択: アクティブなステップ、ハイライトされたオプション |
| `activity` | 動きの表現: スピナーのフレーム、プログレスの塗りつぶし |
| `success` | 完了したステップ、合格した状態 |
| `warning` | 注意が必要だが失敗ではない状態 |
| `error` | 失敗、キャンセル、無効な状態 |
| `info` | 中立的な情報 |
| `muted` | 構造要素: バー、フレーム、ヒント、無効化された項目 |

デフォルトでは、標準的な green / yellow / red のステータス 3 色に加えて、`accent` にシアン（cyan）、`activity` にマゼンタ（magenta）がマッピングされています。

### スタイルの再定義 {#restyling}

`updateSettings` はロール単位でマージします — 1 つのロールを指定しても他のロールはリセットされません:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

ロールは任意の `(text: string) => string` 関数であるため、ブランドカラーをそのまま使用できます:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` は元のマッピングをエクスポートし、現在の設定は `settings.theme` に保持されます。

## グローバル設定 {#global-settings}

`updateSettings` はテーマ以外のプロンプトの動作も制御します:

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

サポートされているアクションは `up`、`down`、`left`、`right`、`space`、`enter`、および `cancel` です。

`isAccessible(accessible?)` は、呼び出しごとのオーバーライド、次に `settings.accessible`、最後に `ACCESSIBLE` の順で解決します。プロンプトとインジケータのレンダリングはこの判定を共有します。明示的な `false` は有効化された環境変数の値を上書きします。入力要件については[プロンプトのアクセシビリティ](./prompts.md#accessible-output)で説明しています。

## 関連項目 {#see-also}

- [プロンプト](./prompts.md)
- [コンポーネント](./components.md)
- [テーブル](./table.md)
