---
title: "ホットリロード開発ワークフロー"
description: "Xec を使用してホットリロードとライブ開発ワークフローを実装する"
slug: "/ja/docs/recipes/development/hot-reload"
locale: "ja"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# ホットリロード開発ワークフロー {#hot-reload-development-workflows}

## 課題 {#problem}

複数のサービスや環境にまたがって、自動再ビルド、HMR（Hot Module Replacement）、および同期されたブラウザリロードを伴う効率的な開発ワークフローを構築したい。

## 解決策 {#solution}

Xec は統合されたファイル監視機能とコマンド実行機能を提供し、HMR とバックエンドの再起動は選択した開発サーバー側で管理します。別のウォッチャーやリロードプロトコルを新たに導入するのではなく、追加のビルドステップには共有の Xec ウォッチャーを使用してください。

## クイック例 {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## ホットリロードの完全なレシピ {#complete-hot-reload-recipes}

### 設定 {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### フルスタック開発サーバー {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### モバイル開発のホットリロード {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## 使用例 {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## ベストプラクティス {#best-practices}

1. 適切な無視パターンを指定して**ファイル監視を効率的に行う**
2. 過剰な再ビルドを防ぐため、**連続した変更をデバウンスする**
3. すべてのプロセスに**グレースフルシャットダウンを実装する**
4. 可能な場合は **Hot Module Replacement を使用する**
5. **ビルドプロセスと配信プロセスを分離する**
6. 長時間の開発セッション中は**メモリ使用量を監視する**
7. 再ビルドを高速化するため**依存関係をキャッシュする**

## トラブルシューティング {#troubleshooting}

### ポートがすでに使用中である {#port-already-in-use}

リスナーと設定されたサーバーポートを確認してください。自分が所有する開発プロセスのみを停止するか、そのサーバーの設定から別のポートを選択してください。

```bash
lsof -i :3000
```

### ホットリロードが動作しない {#hot-reload-not-working}

まず開発サーバーの出力を確認してください。監視対象のパス、除外ディレクトリ、およびそのツールがフルリスタートを想定しているか HMR をサポートしているかを確認します。Xec のウォッチャーはフレームワークの監視グラフ外のファイルに対して使用し、2 つのツールが同じ出力ディレクトリを再ビルドしないようにしてください。

## 関連トピック {#related-topics}

- [データベースセットアップ](database-setup.md)
- [API モッキング](api-mocking.md)
- [テストデータ生成](test-data.md)
- [Docker 開発](../deployment/docker-deploy.md)
