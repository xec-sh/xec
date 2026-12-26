---
title: "架構"
description: "Xec 的技術架構與設計"
slug: "/zh-tw/docs/introduction/architecture"
locale: "zh-tw"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# 架構 {#architecture}

## 系統概觀 {#system-overview}

Xec 針對同一套執行模型提供三個進入點：用於直接操作的 CLI、用於程式化控制的 TypeScript 腳本與函式庫呼叫，以及用於可重複工作流程的專案任務（project tasks）。Core 負責命令執行；Ops 負責操作組合。CLI 則在此基礎上加入參數解析、組態載入與互動功能，而不建立另一套獨立的執行引擎。

本頁說明本儲存庫的架構。已安裝的版本僅公開其已發佈的 API；未發佈的原始碼變更不會僅因文件已更新而立即可用。[何時使用 Xec](./when-to-use.md) 說明了各進入點之間的選擇與其邊界。

## Monorepo 結構 {#monorepo-structure}

由已發佈的 Xec 命令管理儲存庫工作流程；Turborepo 則負責工作區建置圖與快取：

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI 應用程式（`@xec-sh/cli`）— 輕量包裝層
- `packages/`
  - `core/` — Shell 執行引擎（`@xec-sh/core`）
  - `ssh/` — SSH 協定、信任機制與連線所有權（`@xec-sh/ssh`）
  - `ops/` — DevOps 操作函式庫（`@xec-sh/ops`）
  - `kit/` — TUI／CLI 元件（`@xec-sh/kit`）
  - `loader/` — 腳本載入與模組解析（`@xec-sh/loader`）
  - `testing/` — 共用測試公用程式（`@xec-sh/testing`）
- `.xec/`
  - `commands/` — 原生專案命令與其引數結構描述
  - `lib/` — 共用儲存庫命令實作
  - `config.yaml` — 專案工作流程
- `website/` — Lumen + Prism 文件網站
- `turbo.json` — 工作區任務圖與快取
:::
### 套件相依性 {#package-dependencies}

箭頭由每個套件指向它在執行時期匯入的套件。圖中未顯示 `@xec-sh/testing` — 它不相依於其他 Xec 套件，並透過其必要的測試執行器對等相依性由 Vitest 測試套件取用。

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## 核心元件 {#core-components}

### 1. 執行引擎 {#1-execution-engine}

執行引擎（`packages/core/src/core/execution-engine.ts`）是核心元件，負責：

- 解析命令範本
- 選擇合適的轉接器
- 管理執行生命週期
- 處理串流與緩衝
- 提供錯誤處理

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. 轉接器系統 {#2-adapter-system}

轉接器（`packages/core/src/adapters/`）提供特定環境的實作：

#### 基礎轉接器介面 {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### 轉接器實作 {#adapter-implementations}

- **LocalAdapter**：原生本機程序執行
- **SSHAdapter**：透過 SSH 遠端執行
- **DockerAdapter**：透過 Docker API 在容器內執行
- **KubernetesAdapter**：透過 kubectl 在 Pod 內執行

### 3. 命令建構器 {#3-command-builder}

引擎會解析標籤範本（tagged templates）、對插值進行跳脫處理，並將 `Command` 傳遞給選定的轉接器。字串形式的 Shell 語法保持明確；插入的值本身不會被視為 Shell 程式：

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. 連線管理 {#4-connection-management}

#### 連線池 {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH 連線池 {#ssh-connection-pool}

在已發佈的 0.13.0 架構中，此連線池由 `@xec-sh/ssh` 擁有與管理。Core 僅負責命令策略與結果對應，不再維護第二套連線登錄表。請參閱[連線與失敗處理](../ssh/connections.md)。

- 維護持續性的 SSH 連線
- 可組態的連線池大小與閒置逾時
- 失效的連線會被捨棄；不確定的遠端執行結果不會被靜默重試
- 連線健康檢查

### 5. CLI 層 {#5-cli-layer}

CLI（`apps/xec/src/`）提供：

- 命令解析與路由
- 組態載入
- 腳本執行
- 任務管理
- 互動式功能

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## 資料流 {#data-flow}

### 命令執行流程 {#command-execution-flow}

命令會從 CLI 經由引擎傳遞至選定的轉接器，而執行結果則循相同路徑回傳：

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### 組態載入 {#configuration-loading}

在開始執行前，組態會從三個來源合併：

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## 範本字面值處理 {#template-literal-processing}

### 解析階段 {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### 編譯階段 {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## 錯誤架構 {#error-architecture}

### 錯誤階層 {#error-hierarchy}

執行失敗會使用 `packages/core/src/core/error.ts` 中匯出的錯誤類別。輸入與應用程式錯誤也可能是標準的 JavaScript 錯誤。請使用實際的錯誤類別與穩定的 `code`／`kind` 欄位：

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### 錯誤流程 {#error-flow}

執行失敗時，會以符合錯誤原因的子類別呈現：

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## 效能最佳化 {#performance-optimizations}

### 1. 連線池化 {#1-connection-pooling}

- **SSH**：跨命令重複使用 SSH 連線
- **Docker**：維持 Docker 用戶端連線
- **Kubernetes**：針對每項操作保留明確選取的 context 與 kubeconfig

### 2. 延遲載入 {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. 串流處理 {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. 平行執行 {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## 安全性架構 {#security-architecture}

### 1. 輸入淨化 {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. 機密管理 {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. 權限模型 {#3-permission-model}

Xec 以其本機程序與所組態之遠端身分的權限執行。它並非作業系統級沙箱。請使用受限的服務身分與目標憑證，並僅啟用您的應用程式所需的轉接器與操作。命令跳脫與診斷資訊遮罩並不能取代授權控管。

## 擴充點 {#extension-points}

### 1. 自訂轉接器 {#1-custom-adapters}

轉接器實作遵循內部的 `BaseAdapter` 合約與引擎登錄機制。這屬於 Core 的貢獻項目，而非獨立的公開外掛程式 API。[轉接器開發指南](../core/execution-engine/adapters/concept.md)說明了驗證、串流、錯誤與釋放處理。切勿將文件中的簡化介面複製為獨立的執行機制。

### 2. 命令掛勾 {#2-command-hooks}

請使用引擎宣告的掛勾與事件型別進行觀測。將遙測資料與可執行輸入分開，並保留錯誤傳播與取消機制。[execution-engine 參考文件](../api/execution-engine.md)記錄了公開 API 介面。

### 3. 外掛程式系統 {#3-plugin-system}

CLI 會從 `.xec/commands` 探索專案命令；函式庫則透過標準的匯入與函式進行組合。並不存在獨立的公開 `Plugin.install(xec)` 合約。請參閱[建立命令](../commands/custom/creating-commands.md)。

## 測試架構 {#testing-architecture}

### 單元測試 {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### 整合測試 {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### 測試公用程式 {#test-utilities}

`@xec-sh/testing` 提供具名 SSH／Docker 測試夾具（fixtures）、Kind 叢集管理員、二進位檔探索與 Shell 名稱驗證。它需要宣告的 Vitest 測試執行器；測試夾具的略過狀態必須在測試結果中保持可見。

## 建置系統 {#build-system}

### Turborepo 管線 {#turborepo-pipeline}

本儲存庫使用鎖定版本的已發佈 Xec CLI 來執行來自 `.xec/config.yaml` 的專案任務。Xec 負責工作流程與發佈策略；Turbo 負責工作區相依性圖、建置排序與任務快取。`pnpm build` 會叫用 `xec run build`，進而執行 `turbo run build --filter=@xec-sh/cli`，藉此選取 CLI 與其前置建置項目。`pnpm build:full` 則會建置所有工作區。

套件建置相依於其工作區相依套件的建置。型別檢查會等待這些已建置的公開宣告檔完成，再重複使用 Turbo 的任務快取。共用的 TypeScript 組態與編譯器啟動器屬於明確的全域快取輸入：變更套件的編譯方式會使受影響的快取結果失效。儲存庫命令在 `.xec/tsconfig.json` 中擁有獨立的型別檢查，並與套件原始碼一同進行 lint 檢查。

每個套件指令碼都會從儲存庫根目錄呼叫已發佈的驅動程式：例如 `pnpm --dir ../.. run package:build packages/core`。根目錄指令碼使用 Node 直接執行鎖定版本的 Xec CLI，即使在剛安裝完相依套件的隔離發佈快照中亦然。共用的 Ops 管線會驗證編譯器組態、將產出輸出至 `dist` 旁的私有目錄、視需要使用 Bun 打包 Kit，並在取代 `dist` 前檢查輸出結果。此流程會保留 source-map 路徑，並從成品中排除編譯器快取檔案。`xec package clean` 只會移除該套件產生的 `dist`。這兩項操作都會取得與發佈準備相同的個別套件鎖定。

編譯失敗會保留先前的成品完整無缺。若安裝失敗且檔案系統確認可復原，系統會還原先前成品；若復原失敗，則會保留舊目錄、新目錄與擁有權鎖定以供檢查。這種兩次重新命名的發佈方式並非具當機原子性的檔案系統交易：在兩次重新命名之間若發生程序中斷，必須針對這些確切路徑進行狀態協調。清理錯誤會保留原始失敗原因，而不會將其掩蓋。

Turbo 快取命中僅是可重複使用的任務結果，並非發佈驗收。發佈 API 會於發佈前另外檢查原始碼身分、封存檔位元組與取用端合約。原生整合檢查仍需要實際的執行時期與外部測試夾具，無法由先前快取的單元測試結果替代。

### TypeScript 組態 {#typescript-configuration}

建置與型別檢查透過宣告的 `@typescript/native` 別名使用 **TypeScript 7**。套件指令碼與共用編譯器啟動器會選取其 `tsc` 可執行檔。而 `typescript` 匯入則另外繫結至 TypeScript 6 JavaScript 編譯器 API，專供檢查原始碼 AST 的工具使用，不會影響建置編譯器的選取。

根目錄 `tsconfig.json` 提供嚴格檢查與 NodeNext 模組語意。各套件組態則自行宣告原始碼與輸出邊界。JavaScript 輸出與宣告檔產生屬於套件建置的一部分；`typecheck` 則使用 `--noEmit`。確切的已安裝版本來自凍結的鎖定檔案（lockfile）。

更換協調器不會讓編譯器變快。請在相同的原始碼、編譯器、機器與快取狀態下評估端對端建置速度，包含未變更建置與單一套件變更的情況。請保持建置圖與快取擁有者明確，不要在專案命令內額外加入第二套建置排程器。

## 部署架構 {#deployment-architecture}

### 套件發佈 {#package-publishing}

本儲存庫從 `@xec-sh/cli/release` 註冊 `workspaceRelease`。其策略指定了套件範圍、GitHub 儲存庫、登錄檔、必要 CI，以及針對 Core、SSH 與 Linux 輔助程式的封存檢查。

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

重試會使用已封存的位元組與原始版本說明範圍。若僅剩 GitHub 復原步驟，則 `--github-only` 會在寫入發佈前驗證完整的登錄檔清冊。關於先決條件、驗證與復原流程，請參閱[已驗證的套件發佈](../ops/release.md)。

### 發佈管道 {#distribution-channels}

Omnitron 登錄檔提供公開 npm 套件的服務，包括 SSH 用戶端。GitHub Releases 記錄已驗證的標籤、發佈說明與套件清冊。此工作區配方不會發佈獨立執行檔、Docker 映像或 Homebrew formulae。

## 文件架構 {#future-architecture}

### Lumen 與 Prism {#planned-enhancements}

網站使用 `website/package.json` 中鎖定版本的已發佈 Lumen 與 Prism 套件建置。Lumen 負責 Markdown 編譯、程式碼語法突顯、語料庫連結檢查、搜尋索引與選擇性 React 水合（hydration）。Prism 則提供共用主題、控制項與無障礙互動基礎元件。

Xec 會執行網站建置並驗證公開路由／錨點合約。首頁範例來自單一來源清冊，由伺服器端算繪、互動式分頁、複製動作與文件編譯器檢查共同共用。原生的 `xec docs check` 命令會針對已建置的工作區公開匯出編譯範例；它不會實際執行範例或以 API 虛設常式（stubs）替代。瀏覽器測試會驗證產生的頁面。[貢獻指南](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) 說明了範圍檢查以及已發佈驅動程式與候選工作區宣告之間的區別。

任務相依性、管線與工作流程編排皆屬於現有的 [Ops](../ops/index.md) 功能；網站本身不實作獨立的任務引擎。

## 架構職責 {#summary}

請讓每項保證留在其所屬的元件中。Core 維護執行身分、結果、串流與生命週期語意。Ops 將這些能力組合為具備明確失敗與復原策略的操作。CLI 則透過原生引數驗證將這些操作提供給使用者與代理程式。文件與測試必須實際走過相同的公開路徑；回報的成功必須代表實際觀測到的結果，而非被略過或尚未實作的操作。


## 另請參閱 {#related-documentation}

- [核心概念](./core-concepts.md)。
- [執行引擎](../core/execution-engine/overview.md)。
- [轉接器開發](../core/execution-engine/adapters/concept.md)。
- [效能與最佳化](../core/execution-engine/performance/optimization.md)。
