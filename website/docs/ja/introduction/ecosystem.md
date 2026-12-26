---
sidebar_position: 5
sidebar_label: "エコシステム"
title: "Xec エコシステム"
description: "Xec エコシステムの概要 — パッケージ、アーキテクチャ、および連携機能"
slug: "/ja/docs/introduction/ecosystem"
locale: "ja"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Xec エコシステム {#the-xec-ecosystem}

Xec はコマンド実行、SSH 接続、運用操作、スクリプト読み込み、ターミナル UI、およびテストインフラストラクチャを、明確な所有者を持つパッケージに分割しています。CLI はプロジェクト自動化のためにそれらの機能を統合します。以下の例では Xec 0.13.10 を使用します。SSH パッケージは 0.13.0 で初めてリリースされました。

## アーキテクチャ {#architecture}

パッケージは階層を構成しています。最上部に薄い CLI があり、その下に実行エンジンや他の基盤パッケージ上に構築された運用ライブラリがあります。矢印は各パッケージが何に依存しているかを示しています。`@xec-sh/testing` は独立しており、テストスイートでのみ使用されます。

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## パッケージ {#packages}

これらの例を使用する前に、[pnpm 12 用のプロジェクトレジストリ](./installation.md#project-installation)を設定してください。同じ URL で Xec とパブリック依存関係の両方が提供されます。

### @xec-sh/core {#xec-shcore}
シェル実行エンジンです。ローカル、SSH 経由、Docker コンテナ内、または Kubernetes Pod 上でコマンドを実行するために使用します。

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

ホスト信頼検証、暗号処理、接続リース、チャネル、SFTP、およびフォワーディングを備えた自社管理の SSH クライアントです。Core はこれらの仕組みをこのパッケージに委譲しています。ターミナルやファイルマネージャーなどのアプリケーションは、コマンド実行とは独立してこれを利用できます。SSH API の詳細については、[SSH ライブラリガイド](../ssh/overview.md)および [ssh2 との比較](../ssh/comparison.md)を参照してください。

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

このオプションパッケージは、Linux x64 および arm64 上で同期された通常ファイルを公開します。`renameNoReplace` は、開かれたディレクトリハンドルとそのディレクトリ内の 2 つの名前を受け取ります。宛先がすでに存在する場合は `EEXIST` を返します。ディレクトリ同期が失敗した場合は、公開がすでに発生したことを報告します。呼び出し元はその区別を利用して、中断後のレコードを調整（reconcile）できます。

`describeLinuxTree` は、配信前に信頼されたソースツリーを記録します。`linuxTreeVerifierPath` は、x64 または arm64 向けの独立した静的検証ツールのパスを特定します。受け取り側の管理者は、インストーラーを実行する前に、ステージングされた完全な Linux ツリーを検証できます。検証ツールは所有権、パーミッション、コンテンツ、および内部シンボリックリンクをチェックします。検証ツールは転送経路の外に保管し、別途認証を行ってください。

### @xec-sh/ops {#xec-shops}
DevOps 運用ライブラリです。CLI なしで任意のプロジェクトでスタンドアロンとして使用できます。

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
CLI インターフェースを構築するための TUI コンポーネント（プロンプト、スピナー、テーブル、カラー）です。

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
スクリプトの読み込み、モジュール解決、REPL、TypeScript トランスフォーメーションを提供します。

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Docker / SSH / Kubernetes テスト環境向けの Vitest ヘルパーです。Vitest 5.1 が必須のピア依存関係です。以下を `*.test.ts` ファイルに記述し、`pnpm exec vitest run` で実行します。

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
`xec` コマンドラインツールです — `@xec-sh/ops` を包む薄いラッパーとして機能します。

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## パッケージの使い分け {#when-to-use-which-package}

| ユースケース | パッケージ |
|----------|---------|
| SSH チャネル、ファイル転送、接続の所有管理 | `@xec-sh/ssh` |
| TypeScript でのシェルスクリプティング | `@xec-sh/core` |
| DevOps 自動化ライブラリ | `@xec-sh/ops` |
| CLI ツールの構築 | `@xec-sh/kit` |
| スクリプト／モジュールの読み込み | `@xec-sh/loader` |
| テストインフラストラクチャ | `@xec-sh/testing` |
| すぐに使える CLI | `@xec-sh/cli` |

## 主な設計原則 {#key-design-principles}

1. **ライブラリファースト** — すべての機能はライブラリ（`core`、`ops`）にあり、CLI は単なる薄いラッパーです
2. **ゼロベンダーロックイン** — どのパッケージも独立して使用できます
3. **型安全** — 厳格モード（strict mode）の完全な TypeScript であり、公開 API に `any` はありません
4. **クロスランタイム** — Node.js、Bun、Deno で動作します
5. **コンポーザブル** — 必要に応じてパッケージを組み合わせて利用できます
6. **本番運用対応** — 接続プーリング、リトライポリシー、ヘルスチェック、シークレット管理を備えています
