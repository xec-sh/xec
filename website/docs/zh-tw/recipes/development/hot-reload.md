---
title: "熱重載開發工作流程"
description: "使用 Xec 實作熱重載與即時開發工作流程"
slug: "/zh-tw/docs/recipes/development/hot-reload"
locale: "zh-tw"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# 熱重載開發工作流程 {#hot-reload-development-workflows}

## 問題 {#problem}

在多個服務與環境之間，建立具備自動重新建置、熱模組替換（HMR）以及同步瀏覽器重載的高效開發工作流程。

## 解決方案 {#solution}

Xec 提供整合式的檔案監看與指令執行能力，而選用的開發伺服器則負責自身的 HMR 與後端重啟。針對額外的建置步驟，請使用共用的 Xec 監看器，而非引入第二個監看器或重載協定。

## 快速範例 {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## 完整熱重載食譜 {#complete-hot-reload-recipes}

### 組態設定 {#configuration}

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

### 全端開發伺服器 {#full-stack-development-server}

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

### 行動裝置開發熱重載 {#mobile-development-hot-reload}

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

## 使用範例 {#usage-examples}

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

## 最佳實務 {#best-practices}

1. **有效率地使用檔案監看**，搭配適當的忽略模式（ignore patterns）
2. **為快速連續變更設定防抖（debounce）**，避免過度重新建置
3. **為所有處理程序實作優雅關閉（graceful shutdown）**
4. **盡可能使用熱模組替換（HMR）**
5. **將建置與提供服務的處理程序分離**
6. **在長時間開發工作階段中監控記憶體使用量**
7. **快取相依套件**以加速重新建置

## 疑難排解 {#troubleshooting}

### 連接埠已被佔用 {#port-already-in-use}

請檢查正在監聽的處理程序與設定的伺服器連接埠。僅停止您自己擁有的開發處理程序，或透過該伺服器的組態選擇另一個連接埠。

```bash
lsof -i :3000
```

### 熱重載無法運作 {#hot-reload-not-working}

請先檢查開發伺服器的輸出訊息。確認監看的路徑、被忽略的目錄，以及該工具是預期完整重啟還是支援 HMR。針對該框架監看圖譜（watch graph）之外的檔案，請使用 Xec 的監看器；避免讓兩個工具同時重新建置同一個輸出目錄。

## 相關主題 {#related-topics}

- [資料庫設定](database-setup.md)
- [API 模擬](api-mocking.md)
- [測試資料產生](test-data.md)
- [Docker 開發](../deployment/docker-deploy.md)
