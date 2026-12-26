---
sidebar_position: 5
sidebar_label: "生態系統"
title: "Xec 生態系統"
description: "Xec 生態系統概觀 —— 套件、架構與整合"
slug: "/zh-tw/docs/introduction/ecosystem"
locale: "zh-tw"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Xec 生態系統 {#the-xec-ecosystem}

Xec 將命令執行、SSH 連線、維運操作、腳本載入、終端機 UI 與測試基礎設施拆分為擁有明確職責的各個套件。CLI 則將這些能力組合起來以供專案自動化使用。以下範例使用 Xec 0.13.10。SSH 套件最初於 0.13.0 隨附發行。

## 架構 {#architecture}

各套件形成分層結構：最上層是輕量級的 CLI，建構於維運操作函式庫之上，而該函式庫則建立在執行引擎與其他基礎套件之上。箭頭由每個套件指向其所相依的套件；`@xec-sh/testing` 則獨立存在——僅供測試套件使用。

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

## 套件 {#packages}

在使用這些範例之前，請先設定 [pnpm 12 的專案登錄檔（registry）](./installation.md#project-installation)。相同的 URL 同時提供 Xec 與公開相依套件。

### @xec-sh/core {#xec-shcore}
Shell 執行引擎。可用於在本機、透過 SSH、在 Docker 容器中或在 Kubernetes Pod 上執行命令。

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

自有的 SSH 用戶端：負責主機信任、密碼學運算、連線租約（leases）、通道、SFTP 與連接埠轉發。Core 會將這些底層機制委派給它處理。終端機與檔案管理員等應用程式亦可獨立於命令執行之外單獨使用它。關於 SSH API，請參閱 [SSH 函式庫指南](../ssh/overview.md) 與[與 ssh2 的比較](../ssh/comparison.md)。

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

這個選用套件可在 Linux x64 與 arm64 上發佈已同步的一般檔案。`renameNoReplace` 接收一個開啟的目錄控制代碼（handle）以及該目錄中的兩個名稱。若目標已存在則回傳 `EEXIST`。目錄同步失敗時會回報發佈作業已發生。呼叫端可利用此區別在中斷後進行紀錄對帳（reconcile）。

`describeLinuxTree` 會在交付前記錄受信任的來源目錄樹。`linuxTreeVerifierPath` 用於定位適用於 x64 或 arm64 的獨立靜態驗證器。接收端的管理員可在執行安裝程式前驗證完整的暫存 Linux 目錄樹。此驗證器會檢查擁有權、權限、內容與內部符號連結。請將驗證器置於傳輸範圍之外，並單獨進行身分驗證。

### @xec-sh/ops {#xec-shops}
DevOps 維運操作函式庫。可在任何專案中獨立使用——不需要安裝 CLI。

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
用於建置 CLI 介面的 TUI 元件——包含提示（prompts）、旋轉載入圖示（spinners）、表格與色彩。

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
腳本載入、模組解析、REPL 與 TypeScript 轉譯。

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
適用於 Docker／SSH／Kubernetes 測試環境的 Vitest 輔助工具。Vitest 5.1 為必要的 peer dependency；請在 `*.test.ts` 檔案中使用 `pnpm exec vitest run` 執行以下範例。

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
xec 命令列工具——是建立於 `@xec-sh/ops` 之上的輕量級包裝工具。

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## 套件選用指南 {#when-to-use-which-package}

| 使用情境 | 套件 |
|----------|---------|
| SSH 通道、檔案傳輸與連線所有權管理 | `@xec-sh/ssh` |
| 在 TypeScript 中撰寫 Shell 腳本 | `@xec-sh/core` |
| DevOps 自動化函式庫 | `@xec-sh/ops` |
| 建置 CLI 工具 | `@xec-sh/kit` |
| 腳本／模組載入 | `@xec-sh/loader` |
| 測試基礎設施 | `@xec-sh/testing` |
| 立即可用的 CLI | `@xec-sh/cli` |

## 核心設計原則 {#key-design-principles}

1. **函式庫優先（Library-first）** — 所有功能皆位於函式庫（`core`、`ops`）中，CLI 僅為輕量級包裝層
2. **零供應商鎖定** — 可獨立使用任何套件
3. **型別安全** — 完整支援 TypeScript 嚴格模式，公開 API 中不使用 `any`
4. **跨執行期支援** — 可在 Node.js、Bun 與 Deno 上運作
5. **可組合性** — 依需求自由搭配組合套件
6. **正式環境就緒** — 具備連線集區、重試原則、健康檢查與密鑰管理
