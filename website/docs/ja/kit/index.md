---
title: "Kit ライブラリ"
description: "コマンドラインアプリケーション向けのターミナルプロンプト、スピナー、テーブル、カラー"
slug: "/ja/docs/kit"
locale: "ja"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit ライブラリ {#kit-library}

`@xec-sh/kit` は Xec CLI 向けのターミナル UI を提供し、プロンプト、スピナー、プログレスバー、テーブル、カラーのためのスタンドアロンライブラリとしても動作します。Node.js 20+ および Bun 1.2+ をサポートしています。Kit 0.13 にはランタイム依存関係がありません。ターミナル制御とカラーは Kit 独自の ANSI モジュールを共有します。

npm 向けに [プロジェクトレジストリ](../introduction/installation.md#project-installation) を設定してください。

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

プロンプトのコア部分は [Clack](https://github.com/bombshell-dev/clack) (MIT) をベースに改変されています。

## 完全なプロンプトフロー {#a-complete-prompt-flow}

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

## 構成一覧 {#what-is-where}

| 領域 | エクスポート | ページ |
|------|---------|------|
| 入力プロンプト | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [プロンプト](./prompts.md) |
| 出力コンポーネント | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [コンポーネント](./components.md) |
| テーブル | `table`, `interactiveTable`, `exportToCSV` およびその他のエクスポーター | [テーブル](./table.md) |
| カラーとテーマ | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [カラーとテーマ設定](./theming.md) |

## 設計ルール {#design-rules}

- **すべてのプロンプトはキャンセル可能です。** Ctrl-C、Escape、およびアボートされたシグナルは `CANCEL_SYMBOL` を返します。使用前に `isCancel` で型を絞り込んでください。グループがキャンセルされると残りのプロンプトは停止します。
- **1 つのテーマ、7 つのロール。** コンポーネントはカラーをハードコードせず、テーマ（`accent`、`activity`、`success`、`warning`、`error`、`info`、`muted`）から参照するため、1 回の `updateSettings` 呼び出しでスタイルを一括変更できます。[カラーとテーマ設定](./theming.md) を参照してください。
- **ASCII フォールバック付き Unicode。** シンボル、スピナーフレーム、罫線は、Unicode に対応していないターミナルでは自動的にフォールバックします。
- **アクセシブル出力の共有。** 呼び出しごとのオプション、グローバル設定、および `ACCESSIBLE` により、プロンプトとインジケータで追記型（append-only）レンダリングを選択できます。
- **プラガブルなバリデーション。** プロンプトはプレーンな関数、または同期・非同期結果を返す任意の [Standard Schema](https://standardschema.dev) バリデータを受け付けます。[プロンプト](./prompts.md#validation) を参照してください。

## Xec スクリプトでの使用 {#use-in-xec-scripts}

Xec スクリプトではインストールなしで Kit を利用できます。`kit` グローバルおよびカラー用の `prism` として利用可能です。

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## コンポーネントギャラリーの実行 {#run-the-component-gallery}

すべての Kit サンプルは、パッケージをビルドすることなくリポジトリルートから Bun で実行できます。

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[21 個のサンプルギャラリー](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) では、プロンプト、バリデーション、補完、テーブル、ストリーミング、テーマ、キャンセル処理を網羅しています。ワークスペースのサンプルはパブリックソースエントリをインポートし、インストール済みアプリケーションは `@xec-sh/kit` をインポートします。サンプルはメモリ内に状態を保持し合成値を使用するため、インフラのデプロイは行いません。

Kit のターミナルカラーヘルパーは `prism` という名前です。これはこのドキュメントサイトのレンダリングに使用されている Omnitron Prism React デザインシステムとは別個のものです。

## 関連項目 {#see-also}

- [プロンプト](./prompts.md)
- [コンポーネント](./components.md)
- [テーブル](./table.md)
- [カラーとテーマ設定](./theming.md)
