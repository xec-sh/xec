---
title: "Webpack ビルドスクリプトからの移行"
description: "Webpack ビルドの自動化を Xec に移行するためのガイド"
slug: "/ja/docs/migration/from-webpack"
locale: "ja"
canonicalId: "migration/from-webpack"
canonicalSha256: "e14aa77a0619aba5"
source_files:
  - apps/xec/src/commands/watch.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Webpack ビルドスクリプトから Xec への移行 {#migrating-from-webpack-build-scripts-to-xec}

## 概要 {#overview}

このガイドでは、Webpack ベースのビルド自動化を Xec へ移行する方法を解説します。Webpack はバンドル処理に優れていますが、チームではデプロイ、環境管理、マルチステージビルドのために複雑な Node.js スクリプトでラップすることがよくあります。Xec は Webpack 本来の強みをそのまま活かしながら、このオーケストレーションを簡素化します。

## なぜ Webpack と Xec を組み合わせるのか？ {#why-use-xec-with-webpack}

### 従来の Webpack セットアップ {#traditional-webpack-setup}

<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// scripts/build.js - Complex build orchestration
const webpack = require('webpack');
const WebpackDevServer = require('webpack-dev-server');
const { merge } = require('webpack-merge');
const fs = require('fs-extra');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');

const execAsync = util.promisify(exec);

async function clean() {
  console.log('Cleaning build directory...');
  await fs.remove('dist');
}

async function buildApp(env) {
  const configBase = require('../webpack.config.base');
  const configEnv = require(`../webpack.config.${env}`);
  const config = merge(configBase, configEnv);

  return new Promise((resolve, reject) => {
    webpack(config, (err, stats) => {
      if (err) return reject(err);

      if (stats.hasErrors()) {
        console.error(stats.toString('errors-only'));
        return reject(new Error('Build failed'));
      }

      console.log(stats.toString({
        colors: true,
        modules: false,
        children: false
      }));

      resolve(stats);
    });
  });
}

async function optimizeAssets() {
  console.log('Optimizing assets...');
  await execAsync('imagemin dist/images/* --out-dir=dist/images');
  await execAsync('terser dist/js/*.js -o dist/js/');
}

async function deployToServer(env) {
  const servers = {
    staging: ['staging.example.com'],
    production: ['prod1.example.com', 'prod2.example.com']
  };

  for (const server of servers[env]) {
    console.log(`Deploying to ${server}...`);
    await execAsync(`rsync -avz dist/ ${server}:/var/www/`);
    await execAsync(`ssh ${server} "systemctl restart nginx"`);
  }
}

// Main build pipeline
async function build() {
  const env = args[0] || 'development';

  try {
    await clean();
    await buildApp(env);

    if (env === 'production') {
      await optimizeAssets();
    }

    if (env !== 'development') {
      await deployToServer(env);
    }

    console.log('Build complete!');
  } catch (error) {
    console.error('Build failed:', error);
    process.exit(1);
  }
}

build();
```

**問題点:**
- 複雑なオーケストレーションコード
- 貧弱なエラーハンドリング
- 並列化の欠如
- プラットフォーム固有のコマンド
- テストの難しさ
- 低い再利用性

### Xec + Webpack ソリューション {#xec--webpack-solution}

```typescript
// scripts/build.ts - Clean orchestration with Xec
import { $ } from '@xec-sh/core';
import { rm } from 'fs/promises';

const env = args[0] || 'development';

// Clean build directory
await rm('dist', { recursive: true, force: true });

// Run webpack with appropriate config
await $`webpack --mode ${env} --config webpack.config.${env}.js`;

// Production optimizations in parallel
if (env === 'production') {
  await Promise.all([
    $`imagemin dist/images/* --out-dir=dist/images`,
    $`terser dist/js/*.js -o dist/js/`,
    $`postcss dist/css/*.css --use cssnano -d dist/css/`
  ]);
}

// Deploy to appropriate servers
if (env !== 'development') {
  const servers = env === 'production'
    ? ['prod1', 'prod2']
    : ['staging'];

  await Promise.all(
    servers.map(server =>
      $.ssh(server)`mkdir -p /var/www && systemctl restart nginx`
    )
  );

  await Promise.all(
    servers.map(server => $`xec copy dist/ ${server}:/var/www/`)
  );
}

console.log('✅ Build complete!');
```

**メリット:**
- よりクリーンなオーケストレーションコード
- 組み込みの並列化
- クロスプラットフォーム互換性
- より優れたエラーハンドリング
- マルチ環境サポート
- TypeScript による型安全性

## コア統合パターン {#core-integration-patterns}

### 1. オーケストレーターではなくツールとしての Webpack {#1-webpack-as-a-tool-not-the-orchestrator}

**移行前:** Webpack プラグインがすべてを処理
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// webpack.config.js
const CopyPlugin = require('copy-webpack-plugin');
const HtmlPlugin = require('html-webpack-plugin');
const CleanPlugin = require('clean-webpack-plugin');
const S3Plugin = require('webpack-s3-plugin');

module.exports = {
  plugins: [
    new CleanPlugin(),
    new CopyPlugin({ patterns: [...] }),
    new HtmlPlugin({ template: '...' }),
    new S3Plugin({ s3Options: {...} })
  ]
};
```

**移行後:** Webpack はバンドルに専念し、Xec がオーケストレーションを担当
```yaml
# .xec/config.yaml
tasks:
  build:
    steps:
      - name: Clean
        command: rm -rf dist
      - name: Bundle
        command: webpack --mode production
      - name: Copy assets
        command: xec copy public/ dist/
      - name: Generate HTML
        script: scripts/generate-html.ts
      - name: Deploy to S3
        command: aws s3 sync dist/ s3://my-bucket/
```

### 2. 環境管理 {#2-environment-management}

**従来の Webpack アプローチ:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// Multiple config files
// webpack.config.dev.js
// webpack.config.staging.js
// webpack.config.prod.js

const config = require(`./webpack.config.${process.env.NODE_ENV}`);
```

**Xec アプローチ:**
```typescript
// scripts/build.ts
import { $ } from '@xec-sh/core';

interface BuildConfig {
  mode: 'development' | 'production';
  sourceMaps: boolean;
  minify: boolean;
  apiUrl: string;
  cdnUrl?: string;
}

const configs: Record<string, BuildConfig> = {
  development: {
    mode: 'development',
    sourceMaps: true,
    minify: false,
    apiUrl: 'http://localhost:3000'
  },
  staging: {
    mode: 'production',
    sourceMaps: true,
    minify: true,
    apiUrl: 'https://api-staging.example.com',
    cdnUrl: 'https://cdn-staging.example.com'
  },
  production: {
    mode: 'production',
    sourceMaps: false,
    minify: true,
    apiUrl: 'https://api.example.com',
    cdnUrl: 'https://cdn.example.com'
  }
};

const env = args[0] || 'development';
const config = configs[env];

// Set environment variables for webpack
process.env.NODE_ENV = config.mode;
process.env.API_URL = config.apiUrl;
if (config.cdnUrl) process.env.CDN_URL = config.cdnUrl;

// Run webpack with dynamic configuration
await $`webpack \
  --mode ${config.mode} \
  ${config.sourceMaps ? '--devtool source-map' : ''} \
  ${config.minify ? '--optimization-minimize' : ''}`;
```

## 一般的な Webpack タスクの移行 {#common-webpack-tasks-migration}

### 1. 開発サーバー {#1-development-server}

**Webpack Dev Server:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// scripts/dev-server.js
const webpack = require('webpack');
const WebpackDevServer = require('webpack-dev-server');
const config = require('../webpack.config.dev');

const compiler = webpack(config);
const server = new WebpackDevServer({
  hot: true,
  open: true,
  proxy: {
    '/api': 'http://localhost:3000'
  }
}, compiler);

server.start(8080);
```

**Xec と Webpack の組み合わせ:**
```typescript
// scripts/dev.ts
import { $ } from '@xec-sh/core';

// Start backend and frontend in parallel
await Promise.all([
  // Backend API server
  $`nodemon server.js`,

  // Webpack dev server
  $`webpack serve --config webpack.config.dev.js --port 8080`,

  // Additional watchers, driven by the CLI's file watcher
  $`xec watch local "src/styles/**/*.scss" --command "sass src/styles:dist/css"`,
  $`xec watch local "docs/**/*.md" --command "markdown-pdf docs/*.md"`
]);
```

### 2. マルチコンフィグレーションビルド {#2-multi-configuration-builds}

**複雑な Webpack セットアップ:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// build-all.js
const configs = [
  require('./webpack.config.app'),
  require('./webpack.config.vendor'),
  require('./webpack.config.workers')
];

async function buildAll() {
  for (const config of configs) {
    await new Promise((resolve, reject) => {
      webpack(config, (err, stats) => {
        if (err || stats.hasErrors()) reject(err);
        else resolve(stats);
      });
    });
  }
}
```

**Xec アプローチ:**
```typescript
// scripts/build-all.ts
import { $ } from '@xec-sh/core';

const builds = [
  { name: 'app', entry: 'src/index.js', output: 'dist/app.js' },
  { name: 'vendor', entry: 'src/vendor.js', output: 'dist/vendor.js' },
  { name: 'workers', entry: 'src/workers/', output: 'dist/workers/' }
];

// Build in parallel with progress tracking
const results = await Promise.all(
  builds.map(async ({ name, entry, output }) => {
    console.log(`📦 Building ${name}...`);

    const result = await $`webpack \
      --entry ${entry} \
      --output-path ${output} \
      --mode production`.nothrow();

    if (result.ok) {
      console.log(`✅ ${name} built successfully`);
    } else {
      console.error(`❌ ${name} build failed`);
    }

    return result;
  })
);

// Check if any builds failed
const failed = results.filter(r => !r.ok);
if (failed.length > 0) {
  throw new Error(`${failed.length} builds failed`);
}
```

### 3. アセットの最適化 {#3-asset-optimization}

**Webpack プラグインアプローチ:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// webpack.config.js
const ImageMinimizerPlugin = require('image-minimizer-webpack-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');

module.exports = {
  optimization: {
    minimizer: [
      new TerserPlugin(),
      new CssMinimizerPlugin(),
      new ImageMinimizerPlugin({
        minimizer: {
          implementation: ImageMinimizerPlugin.imageminMinify,
          options: { plugins: [...] }
        }
      })
    ]
  }
};
```

**Xec による後処理:**
```typescript
// scripts/optimize.ts
import { $, glob } from '@xec-sh/core';
import path from 'path';

// Run webpack first
await $`webpack --mode production`;

// Post-process assets in parallel
console.log('🎨 Optimizing assets...');

const [images, styles, scripts] = await Promise.all([
  // Optimize images
  glob('dist/**/*.{jpg,png,gif,svg}').then(files =>
    Promise.all(files.map(file =>
      $`imagemin ${file} --out-dir=${path.dirname(file)}`
    ))
  ),

  // Optimize CSS
  glob('dist/**/*.css').then(files =>
    Promise.all(files.map(file =>
      $`postcss ${file} --use cssnano -o ${file}`
    ))
  ),

  // Optimize JS (if not done by webpack)
  glob('dist/**/*.js').then(files =>
    Promise.all(files.map(file =>
      $`terser ${file} -o ${file} --compress --mangle`
    ))
  )
]);

console.log(`✅ Optimized ${images.length} images, ${styles.length} styles, ${scripts.length} scripts`);
```

### 4. バンドル解析 {#4-bundle-analysis}

**従来のアプローチ:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// analyze.js
const webpack = require('webpack');
const BundleAnalyzerPlugin = require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const config = require('./webpack.config');

config.plugins.push(new BundleAnalyzerPlugin());
webpack(config);
```

**Xec アプローチ:**
```typescript
// scripts/analyze.ts
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs/promises';

// Build with stats
await $`webpack --mode production --json > stats.json`;

// Analyze bundle size
const stats: unknown = JSON.parse(await fs.readFile('stats.json', 'utf-8'));
if (!stats || typeof stats !== 'object' || !('assets' in stats) || !Array.isArray(stats.assets)) {
  throw new Error('Webpack stats contain no assets');
}
const sizedAssets = stats.assets.map((asset: unknown) => {
  if (!asset || typeof asset !== 'object' || !('name' in asset) || typeof asset.name !== 'string' || !('size' in asset) || typeof asset.size !== 'number') throw new Error('Invalid Webpack asset');
  return { name: asset.name, size: asset.size };
});

// Custom analysis
const assets = sizedAssets.sort((a, b) => b.size - a.size);

console.log('📊 Bundle Analysis:');
console.log('==================');

assets.slice(0, 10).forEach(asset => {
  const sizeKB = (asset.size / 1024).toFixed(2);
  console.log(`${asset.name.padEnd(40)} ${sizeKB} KB`);
});

// Generate visual report
await $`webpack-bundle-analyzer stats.json dist -m static -r report.html`;

// Check size limits
const totalSize = assets.reduce((sum, a) => sum + a.size, 0);
const maxSize = 500 * 1024; // 500KB

if (totalSize > maxSize) {
  console.error(`❌ Bundle too large: ${(totalSize / 1024).toFixed(2)}KB > ${maxSize / 1024}KB`);
  process.exit(1);
}
```

## 高度な Webpack + Xec パターン {#advanced-webpack--xec-patterns}

### 1. マイクロフロントエンドのビルド {#1-micro-frontend-builds}

```typescript
// scripts/build-microfrontends.ts
import { $, glob } from '@xec-sh/core';

interface MicroFrontend {
  name: string;
  path: string;
  port: number;
  publicPath: string;
}

const apps: MicroFrontend[] = [
  { name: 'shell', path: 'apps/shell', port: 3000, publicPath: '/' },
  { name: 'auth', path: 'apps/auth', port: 3001, publicPath: '/auth' },
  { name: 'dashboard', path: 'apps/dashboard', port: 3002, publicPath: '/dashboard' }
];

// Build all micro-frontends
async function buildAll(mode: string) {
  const builds = apps.map(async (app) => {
    console.log(`🏗️ Building ${app.name}...`);

    // $.cd() scopes the directory to this one build; unlike process.chdir()
    // it does not touch global state, so concurrent builds don't race
    await $.cd(app.path)`webpack \
      --mode ${mode} \
      --output-public-path ${app.publicPath} \
      --define process.env.PORT=${app.port}`;

    return app.name;
  });

  const completed = await Promise.all(builds);
  console.log(`✅ Built: ${completed.join(', ')}`);
}

// Development mode - start all dev servers
async function startDev() {
  const servers = apps.map(app =>
    $`cd ${app.path} && webpack serve --port ${app.port}`
  );

  await Promise.all(servers);
}

// Production build and deploy
async function deploy() {
  await buildAll('production');

  // Deploy each app to its CDN path
  await Promise.all(
    apps.map(app =>
      $`aws s3 sync ${app.path}/dist s3://cdn-bucket${app.publicPath}`
    )
  );
}

const command = args[0];

switch (command) {
  case 'dev':
    await startDev();
    break;
  case 'build':
    await buildAll('production');
    break;
  case 'deploy':
    await deploy();
    break;
}
```

### 2. 動的インポートのテスト {#2-dynamic-import-testing}

```typescript
// scripts/test-chunks.ts
import { $, glob } from '@xec-sh/core';
import * as fs from 'node:fs/promises';
import path from 'path';

// Build with code splitting
await $`webpack --mode production`;

// Analyze chunk loading
const chunks = await glob('dist/js/*.chunk.js');

console.log('🧩 Testing dynamic chunks...');

for (const chunk of chunks) {
  const size = (await fs.stat(chunk)).size;

  // Ensure chunks are reasonably sized
  if (size > 50 * 1024) { // 50KB
    console.warn(`⚠️ Large chunk: ${chunk} (${(size / 1024).toFixed(2)}KB)`);
  }

  // Test chunk loading in headless browser
  await $`npx playwright test --grep "${path.basename(chunk)}"`;
}
```

### 3. プログレッシブウェブアプリ（PWA）ビルド {#3-progressive-web-app-build}

```typescript
// scripts/build-pwa.ts
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs/promises';

// Build the app
await $`webpack --mode production`;

// Generate service worker
await $`workbox generateSW workbox-config.js`;

// Generate manifest
const manifest = {
  name: 'My PWA',
  short_name: 'PWA',
  icons: await generateIcons(),
  start_url: '/',
  display: 'standalone',
  theme_color: '#000000',
  background_color: '#ffffff'
};

await fs.writeFile('dist/manifest.json', JSON.stringify(manifest, null, 2));

// Test PWA compliance
const result = await $`lighthouse https://localhost:8080 \
  --only-categories=pwa \
  --output=json \
  --output-path=pwa-report.json`.nothrow();

if (result.ok) {
  const report = JSON.parse(await fs.readFile('pwa-report.json', 'utf-8'));
  const score = report.categories.pwa.score * 100;

  console.log(`📱 PWA Score: ${score}%`);

  if (score < 90) {
    console.error('❌ PWA score too low');
    process.exit(1);
  }
}

async function generateIcons() {
  const sizes = [192, 512];
  const icons = [];

  for (const size of sizes) {
    await $`sharp icon.png --resize ${size} --output dist/icon-${size}.png`;
    icons.push({
      src: `/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png'
    });
  }

  return icons;
}
```

## Webpack 設定の管理 {#webpack-configuration-management}

### Xec による動的な設定 {#dynamic-configuration-with-xec}

```typescript
// scripts/webpack-config.ts
import { $ } from '@xec-sh/core';
import { writeFile } from 'fs/promises';

interface WebpackEnv {
  mode: 'development' | 'production';
  target: 'web' | 'node' | 'electron';
  features: {
    pwa?: boolean;
    ssr?: boolean;
    splitChunks?: boolean;
    analyzer?: boolean;
  };
}

function generateWebpackConfig(env: WebpackEnv) {
  return {
    mode: env.mode,
    target: env.target,
    entry: './src/index.js',
    output: {
      path: '/dist',
      filename: env.mode === 'production' ? '[name].[chunkhash].js' : '[name].js'
    },
    optimization: {
      splitChunks: env.features.splitChunks ? {
        chunks: 'all',
        cacheGroups: {
          vendor: {
            test: /node_modules/,
            priority: 10
          }
        }
      } : false
    },
    plugins: [
      env.features.pwa && 'WorkboxWebpackPlugin',
      env.features.analyzer && 'BundleAnalyzerPlugin',
      env.features.ssr && 'SSRPlugin'
    ].filter(Boolean)
  };
}

// Generate config based on environment
const env = args[0] || 'development';
const config = generateWebpackConfig({
  mode: env as any,
  target: 'web',
  features: {
    pwa: env === 'production',
    splitChunks: true,
    analyzer: args.includes('--analyze')
  }
});

// Write config and build
await writeFile('webpack.config.generated.js',
  `module.exports = ${JSON.stringify(config, null, 2)}`
);

await $`webpack --config webpack.config.generated.js`;
```

## CI/CD 統合 {#cicd-integration}

### Webpack と Xec を使った GitHub Actions {#github-actions-with-webpack-and-xec}

以下の `ci` タスクとともに、[GitHub Actions レシピ](../recipes/integration/github-actions.md#complete-cicd-workflow) を使用してください。既存の Webpack 設定と Playwright プロジェクトはそのまま維持します。ローカルとランナー上で同じ実行可能ファイルが使えるように、CLI とビルドツールをロックされたプロジェクト依存関係としてインストールしてください。

### Xec タスク設定 {#xec-task-configuration}

このシーケンスを `.xec/config.yaml` に保存します。E2E テストスイートの実行中にビルド済み出力を配信するよう、Playwright の Web サーバーを設定してください。

```yaml
version: '1.0'
tasks:
  build:production:
    command: pnpm exec webpack --mode production
  test:e2e:
    command: pnpm exec playwright test
  ci:
    steps:
      - name: Build the application
        task: build:production
      - name: Test the generated output
        task: test:e2e
```

`pnpm exec xec run ci` を実行します。Webpack で失敗すると、ブラウザテストの前にシーケンスが停止します。検証済みビルドを一度アーカイブし、保護されたジョブからその同じバイト列をデプロイしてください。デプロイ用の認証情報はビルドの外部に保持してください。

## 移行戦略 {#migration-strategy}

### フェーズ 1: Webpack を維持し、Xec を追加する {#phase-1-keep-webpack-add-xec}
1. Webpack と並行して Xec をインストールする
2. ビルドオーケストレーションを Xec に移行する
3. `webpack.config.js` は変更せずに維持する
4. npm スクリプトを Xec タスクに置き換える

### フェーズ 2: Webpack 設定を簡素化する {#phase-2-simplify-webpack-config}
1. オーケストレーション用プラグインを削除する
2. 環境ロジックを Xec に移す
3. 単一の Webpack 設定に簡素化する
4. 環境ごとの差異の制御に Xec を使用する

### フェーズ 3: Xec の機能で強化する {#phase-3-enhance-with-xec-features}
1. マルチ環境デプロイを追加する
2. 並列ビルドを実装する
3. CI/CD 向けのリモート実行を追加する
4. モニタリングとレポーティングを統合する

## ベストプラクティス {#best-practices}

### 1. 関心の分離 {#1-separation-of-concerns}

```typescript
// Project scripts define optimization and reporting; deployment follows acceptance.
// webpack handles bundling
await $`webpack --mode production`;

// Xec handles everything else
await Promise.all([
  $`npm run optimize`,
  $`npm run report`
]);
```

### 2. Configuration as Code {#2-configuration-as-code}

```typescript
// Type-safe configuration
interface BuildPipeline {
  steps: Array<{
    name: string;
    command: string;
    when?: string;
  }>;
}

const pipeline: BuildPipeline = {
  steps: [
    { name: 'Lint', command: 'eslint src/' },
    { name: 'Test', command: 'jest' },
    { name: 'Build', command: 'webpack' },
    { name: 'Deploy', command: 'xec deploy', when: 'production' }
  ]
};
```

### 3. エラーリカバリ {#3-error-recovery}

本番ビルドの失敗結果はそのまま保持してください。開発ビルドは別の成果物であり、成功した本番ビルドのフォールバックとして代用してはなりません。

```typescript
import { $ } from '@xec-sh/core';

// A production build failure must stop delivery.
const result = await $`webpack --mode production`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
  result.throwIfFailed();
}
```

## まとめ {#summary}

Webpack と Xec を組み合わせることで、以下のメリットが得られます。
- ✅ よりクリーンなビルドオーケストレーション
- ✅ マルチ環境デプロイ
- ✅ 並列タスク実行
- ✅ TypeScript による型安全性
- ✅ クロスプラットフォーム互換性
- ✅ より優れたエラーハンドリング

バンドル処理には Webpack をそのまま使い、オーケストレーション、デプロイ、最適化、自動化などその他のすべてに Xec を活用しましょう。
