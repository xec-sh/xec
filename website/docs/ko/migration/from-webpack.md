---
title: "Webpack 빌드 스크립트에서 마이그레이션"
description: "Webpack 빌드 자동화를 Xec로 마이그레이션하기 위한 가이드"
slug: "/ko/docs/migration/from-webpack"
locale: "ko"
canonicalId: "migration/from-webpack"
canonicalSha256: "e14aa77a0619aba5"
source_files:
  - apps/xec/src/commands/watch.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Webpack 빌드 스크립트에서 Xec로 마이그레이션 {#migrating-from-webpack-build-scripts-to-xec}

## 개요 {#overview}

이 가이드는 Webpack 기반 빌드 자동화를 Xec로 마이그레이션하는 방법을 안내합니다. Webpack은 번들링에 뛰어나지만, 팀에서는 배포, 환경 관리, 다단계 빌드를 위해 복잡한 Node.js 스크립트로 이를 감싸는 경우가 많습니다. Xec는 Webpack이 가장 잘하는 번들링 역할을 그대로 유지하면서 이러한 오케스트레이션을 단순화합니다.

## 왜 Webpack과 함께 Xec를 사용할까요? {#why-use-xec-with-webpack}

### 기존 Webpack 구성 {#traditional-webpack-setup}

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

**문제점:**
- 복잡한 오케스트레이션 코드
- 미흡한 오류 처리
- 병렬화 부재
- 플랫폼 종속적인 명령어
- 어려운 테스트
- 제한된 재사용성

### Xec + Webpack 솔루션 {#xec--webpack-solution}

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

**이점:**
- 더 깔끔한 오케스트레이션 코드
- 내장된 병렬화
- 크로스 플랫폼 호환성
- 향상된 오류 처리
- 다중 환경 지원
- TypeScript 타입 안전성

## 핵심 통합 패턴 {#core-integration-patterns}

### 1. 오케스트레이터가 아닌 도구로서의 Webpack {#1-webpack-as-a-tool-not-the-orchestrator}

**이전:** Webpack 플러그인이 모든 것을 처리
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

**이후:** Webpack은 번들링에 집중하고, Xec가 오케스트레이션을 처리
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

### 2. 환경 관리 {#2-environment-management}

**기존 Webpack 방식:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// Multiple config files
// webpack.config.dev.js
// webpack.config.staging.js
// webpack.config.prod.js

const config = require(`./webpack.config.${process.env.NODE_ENV}`);
```

**Xec 방식:**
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

## 일반적인 Webpack 작업 마이그레이션 {#common-webpack-tasks-migration}

### 1. 개발 서버 {#1-development-server}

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

**Xec와 Webpack 함께 사용:**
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

### 2. 다중 구성 빌드 {#2-multi-configuration-builds}

**복잡한 Webpack 구성:**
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

**Xec 방식:**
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

### 3. 애셋 최적화 {#3-asset-optimization}

**Webpack 플러그인 방식:**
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

**Xec 후처리:**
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

### 4. 번들 분석 {#4-bundle-analysis}

**기존 방식:**
<!-- doc-check: skip — Webpack configuration comparison requires the application-specific plugins and config files -->
```javascript
// analyze.js
const webpack = require('webpack');
const BundleAnalyzerPlugin = require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const config = require('./webpack.config');

config.plugins.push(new BundleAnalyzerPlugin());
webpack(config);
```

**Xec 방식:**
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

## 고급 Webpack + Xec 패턴 {#advanced-webpack--xec-patterns}

### 1. 마이크로 프론트엔드 빌드 {#1-micro-frontend-builds}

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

### 2. 동적 임포트 테스트 {#2-dynamic-import-testing}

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

### 3. 프로그레시브 웹 앱 빌드 {#3-progressive-web-app-build}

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

## Webpack 구성 관리 {#webpack-configuration-management}

### Xec를 활용한 동적 구성 {#dynamic-configuration-with-xec}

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

## CI/CD 통합 {#cicd-integration}

### Webpack 및 Xec를 사용한 GitHub Actions {#github-actions-with-webpack-and-xec}

아래 `ci` 태스크와 함께 [GitHub Actions 레시피](../recipes/integration/github-actions.md#complete-cicd-workflow)를 사용하세요. 기존 Webpack 구성과 Playwright 프로젝트는 그대로 유지합니다. 로컬과 러너에서 동일한 실행 파일을 사용할 수 있도록 CLI와 빌드 도구를 잠긴(locked) 프로젝트 의존성으로 설치하세요.

### Xec 태스크 구성 {#xec-task-configuration}

이 시퀀스를 `.xec/config.yaml`에 저장하세요. 엔드투엔드 테스트 스위트 실행 중에 빌드된 출력물을 제공하도록 Playwright의 웹 서버를 구성하세요.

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

`pnpm exec xec run ci`를 실행하세요. Webpack에서 실패하면 브라우저 테스트 전에 시퀀스가 중단됩니다. 검증된 빌드를 한 번 아카이브하고 보호된 작업(protected job)에서 동일한 바이트를 배포하세요. 배포 자격 증명은 빌드 외부에 보관하세요.

## 마이그레이션 전략 {#migration-strategy}

### 1단계: Webpack 유지, Xec 추가 {#phase-1-keep-webpack-add-xec}
1. Webpack과 함께 Xec를 설치합니다
2. 빌드 오케스트레이션을 Xec로 옮깁니다
3. `webpack.config.js`는 변경하지 않고 유지합니다
4. npm 스크립트를 Xec 태스크로 교체합니다

### 2단계: Webpack 구성 단순화 {#phase-2-simplify-webpack-config}
1. 오케스트레이션 플러그인을 제거합니다
2. 환경 로직을 Xec로 옮깁니다
3. 단일 Webpack 구성으로 단순화합니다
4. 환경별 변형에는 Xec를 사용합니다

### 3단계: Xec 기능으로 확장 {#phase-3-enhance-with-xec-features}
1. 다중 환경 배포를 추가합니다
2. 병렬 빌드를 구현합니다
3. CI/CD를 위한 원격 실행을 추가합니다
4. 모니터링 및 리포팅을 통합합니다

## 모범 사례 {#best-practices}

### 1. 관심사 분리 {#1-separation-of-concerns}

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

### 2. 코드로서의 구성 {#2-configuration-as-code}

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

### 3. 오류 복구 {#3-error-recovery}

실패한 프로덕션 결과를 그대로 보존하세요. 개발 빌드는 다른 아티팩트이므로 성공한 프로덕션 대체물로 대체해서는 안 됩니다.

```typescript
import { $ } from '@xec-sh/core';

// A production build failure must stop delivery.
const result = await $`webpack --mode production`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
  result.throwIfFailed();
}
```

## 요약 {#summary}

Webpack과 함께 Xec를 사용하면 다음을 얻을 수 있습니다.
- ✅ 더 깔끔한 빌드 오케스트레이션
- ✅ 다중 환경 배포
- ✅ 병렬 태스크 실행
- ✅ TypeScript 타입 안전성
- ✅ 크로스 플랫폼 호환성
- ✅ 향상된 오류 처리

Webpack은 번들링에 맡기고, 오케스트레이션, 배포, 최적화, 자동화 등 그 밖의 모든 작업에는 Xec를 사용하세요!
