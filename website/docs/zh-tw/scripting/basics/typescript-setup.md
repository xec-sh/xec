---
title: "TypeScript 設定"
description: "Xec 腳本的 TypeScript 組態、公開型別與驗證方式"
slug: "/zh-tw/docs/scripting/basics/typescript-setup"
locale: "zh-tw"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Xec 腳本的 TypeScript 組態 {#typescript-configuration-for-xec-scripts}

Xec 會直接載入 TypeScript 腳本。轉譯讓腳本得以執行；`tsc --noEmit` 則可在執行前另外驗證型別。

## 零組態 TypeScript {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

腳本載入器支援 `.ts`、`.mts` 與 JavaScript 副檔名。腳本並非 JSX 算繪環境。

## 內建型別定義 {#built-in-type-definitions}

請使用套件提供的公開型別，而非在本機重新複製介面定義：

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## 建立 TypeScript 專案 {#creating-a-typescript-project}

### 基本設定 {#basic-setup}

在腳本專案中宣告直接匯入的套件。全域安裝的 CLI 並不會讓其 TypeScript 宣告檔自動提供給無關的專案使用。

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

在 `tsconfig.json` 中使用支援 ESM 的解析方式：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

建立包含下一節匯入敘述的 `xec-env.d.ts`，接著進行驗證並執行：

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## 全域情境的型別定義 {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

這會載入與 Xec 測試中針對真實 CLI 所檢查的相同型別宣告：

- `$`：本機可呼叫的 Core 引擎。
- `$target`：針對 `xec run`、`xec on` 或 `xec in` 所選定的引擎。
- `$targetInfo`：Loader 的 `TargetInfo` 中繼資料；`name` 與 `type` 為必填。
- `args` 與 `argv`：腳本引數與呼叫情境。
- `use` 與 `x`：動態模組載入輔助函式。
- Ops 公用程式，包含 `fs`、`path`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`log`、`prism` 與 `kit`。
- `Xec` 型別命名空間及其公開的 Core／組態型別。

`__filename` 與 `__dirname` 會在執行階段注入，並由 Node 的型別定義宣告。`fetch` 則由執行階段提供。`$config`、`chalk`、`_` 與 `dayjs` 並非 Xec 全域變數。請明確匯入應用程式相依套件，不要在套件宣告之外另外維護第二份 `declare global` 清單。

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

這些宣告描述的是由 Xec 執行的腳本。僅匯入宣告檔並不會將全域變數注入到一般的 `node` 執行環境中。

## 進階型別模式 {#advanced-type-patterns}

### 自訂指令建構器 {#custom-command-builders}

請使用現有已組態的引擎，而不要另外引入其他的指令建構器類別。每次組態呼叫都會回傳一個執行情境：

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### 結果型別防衛 {#result-type-guards}

實際的結果物件已帶有其狀態。`ok` 同時要求成功結束且沒有終止訊號：

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### 泛型指令包裝函式 {#generic-command-wrappers}

共用的重試輔助函式接收一個工廠函式並保留其推論出的回傳型別。對既有的 `ProcessPromise` 重複執行 `await` 並不會重複執行指令。

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

僅在重複產生副作用仍可接受的情況下才進行重試。遠端變更的未知完成狀態需要的是對帳協調（reconciliation），而非自動重播。

## 模組匯入與 NPM 套件 {#module-imports-and-npm-packages}

### 具型別的動態匯入 {#dynamic-imports-with-types}

一般的動態匯入會保留該套件匯出的型別：

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` 可在執行階段解析本機或遠端模組，但無法為未宣告的遠端套件憑空產生編譯期宣告。當腳本需要靜態型別檢查時，請安裝並鎖定該套件版本；避免編造僅憑假設的遠端 API 環境介面。

在已發布的 0.13.0 原始碼中，缺少的裸名稱匯入（bare import）會在本機失敗。載入器不會將內部套件名稱洩漏給 CDN，也不會自動擷取同名的公開套件。遠端解析需要明確的 URL 或遠端前綴（例如 `npm:`）。這些模組由應用程式自行選擇，並非 Xec 本身的執行階段相依套件。

### 遠端模組完整性 {#remote-module-integrity}

擷取下來的模組會以目前處理程序的權限執行。載入器會在執行前驗證遠端位元組，並將其摘要（digest）記錄在模組鎖定檔中。這項完整性檢查並不會對模組行為進行沙盒隔離。

| 模式 | 行為 |
| --- | --- |
| `lockfile` | 在首次擷取時記錄摘要，並要求後續擷取的位元組必須相符。 |
| `strict` | 要求先前已記錄的 URL／摘要。 |
| `off` | 僅停用摘要檢查；通訊協定與主機原則仍適用。不適合用於受信任的建置或部署輸入。 |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

請將 `module-lock.json` 與其同層的 `module-lock.json.pins/` 目錄一併保留於經過審查的發行輸入中。在已發布的 0.13.0 中，該 JSON 檔案為 v2 儲存區描述檔；目錄中的每個檔案會將一個標準 URL 釘選至確切的 UTF-8 位元組（包含開頭的 BOM）。並行寫入者可新增不同的釘選項目，但無法取代既有的摘要。URL 識別包含查詢字串（query）；儲存的診斷 URL 會省略憑證與查詢值。

若發生不符，請在修改信任輸入前先審查預期的上游來源。為了消弭錯誤而移除釘選項目，將導致下次使用時直接接受新程式碼。舊版已轉換原始碼的鎖定檔與可變動的 v2 快照會被原封不動拒絕；在明確建立不可變儲存區前，請先審查其來源。

HTTP 擷取在重試、重新導向與回應主體之間共用單一期限。每一跳（hop）都必須符合主機原則；自訂標頭只會留在原始來源，且會略過共用的回應快取。每個來源上限為 8 MiB，包含未提供內容長度的回應。原生模組圖準備作業的預設上限為 30 秒、128 個 URL、總計 32 MiB 原始碼及 4 個並行擷取。請透過組態設定載入器的 `graph` 選項來調整上限。

### 原生模組圖 {#native-module-graphs}

已發布的 0.13.0 載入器會在評估進入點之前，先準備好所有字面上的遠端相依項目。原生 ESM 會保留循環相依、即時繫結（live bindings）、預設匯出與頂層 `await`。不良的相依項目會在產生任何模組副作用前即失敗。純 JavaScript 不會經過打包或改寫；TypeScript／JSX 則會使用共用的轉換器。

遠端模組圖僅接受 HTTP(S) ESM 相依項目或明確的 `node:` 內建模組。裸名稱套件、CommonJS、import attributes 與資產檔案皆會遭拒。提供者前綴（provider prefixes）僅用於選擇 URL，不會將任意套件轉換為受支援的 ESM。請使用經過審查的 ESM 端點。目前未實作 JSR 套件中繼資料／export-map 解析。

請使用 `ModuleLoader.prepare(specifier, { signal })` 在不評估執行的情況下驗證遠端目標。針對計算得出的動態匯入，請在呼叫匯出的函式前先準備所有可能的目標。未經準備的目標會直接以 `MODULE_NOT_PREPARED` 失敗，而不會發出網路請求。執行階段錯誤包裝可能會保留訊息而不保留自訂錯誤碼。

`ModuleGraph` 亦擁有本機指令圖。它需要原生的同步 `module.registerHooks`（Node 22.15 或更新且具備該能力的版本）。原生測試涵蓋 Node 22／24 與 Deno 2.9.8。Node 20 與 Bun 會在擷取前即拒絕建立模組圖；既有的腳本 API 則維持其宣告的執行階段支援。

請保持載入器或模組圖存活，直到其匯出的回呼全部完成（settle），再呼叫 `dispose()`。若仍有進行中的準備／評估作業，`dispose()` 將會拒絕執行。`AbortSignal` 可取消準備作業並排空請求；但無法中斷已在執行中的 JavaScript 或頂層 `await`。當執行本身需要硬性期限時，請使用處理程序隔離。

在同一個擁有者上重複匯入會共用相同的命名空間與副作用。`clearCache()` 會清除 HTTP 回應，同時保留釘選項目、呼叫端檔案與存活的模組識別；若仍有進行中的模組作業則會拒絕執行。`cache: false` 會停用回應保留，但仍保留原生模組識別。`dispose()` 並不會卸載執行階段的 ESM 登錄表；若需要無上限的重新載入，請使用全新的處理程序。

獨立的 `ModuleExecutor` 預設採用 ESM，並要求明確選擇 CommonJS／UMD。執行錯誤絕不會以另一種格式重試。內嵌評估需要可寫入的工作目錄，以確保匯入保留其相對於專案的意義。

### NPM 套件型別 {#npm-package-types}

請使用平台內建的 `fetch`，並在執行階段驗證外部資料。單憑型別斷言（type assertion）並無法驗證 JSON：

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## 組態型別 {#configuration-types}

### 強型別組態存取 {#typed-configuration-access}

請明確載入公開的組態 API，並使用其實際的組態型別：

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

具名目標會分組存放於 `hosts`、`containers` 與 `pods` 底下。它們並非扁平映射表，且 `$targetInfo.config` 僅包含所選目標的組態。

## 具型別的錯誤處理 {#error-handling-with-types}

### 自訂錯誤型別 {#custom-error-types}

加入應用程式情境資訊時，請保留原始的 `cause`：

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE 整合 {#ide-integration}

### VS Code 設定 {#vs-code-setup}

請使用專案已安裝的 TypeScript 與與 CI 相同的 `tsconfig.json`。對於標準的 TypeScript 套件，工作區 SDK 路徑為 `node_modules/typescript/lib`。若使用編譯器別名或原生編譯器，請組態設定您的編輯器所支援的 SDK，而不要假設該路徑必然存在。

本機 CLI 安裝可直接除錯，無須透過 Shell 包裝層間接呼叫：

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## 測試 TypeScript 腳本 {#testing-typescript-scripts}

### 單元測試 {#unit-testing-with-jest}

相同的應用程式函式可在選定的測試執行器中測試。由於 Xec 已發布的測試治具（fixture）輔助函式需要 **Vitest**，因此此處的範例皆採用該測試執行器：

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### 整合測試 {#integration-testing}

直接測試真實的執行 API，而不要偽造 `ProcessPromise`：

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

有關 CLI 邊界測試與隔離式 SSH 測試，請參閱[指令測試](../../commands/custom/command-testing.md)。請保留整合測試略過（skip）原因的可見性。

## 最佳實務 {#best-practices}

1. 在執行會產生副作用的腳本前先驗證型別。
2. 匯入公開型別，而非自行維護複本或寬鬆的 `any` 宣告。
3. 在限縮（narrow）使用者輸入與外部 JSON 的型別前，先於執行階段驗證其內容。
4. 等待非同步操作與資源清理完成；保留取消訊號與錯誤原因（cause）。
5. 將部署、發行與重試邏輯保留在現有的共用 API 中。

## 完整 TypeScript 範例 {#complete-typescript-example}

搭配[工作區發行指令](../../ops/release.md#use-the-library-in-another-workspace)執行 `pnpm exec xec release VERSION --prepare --dry-run` 以檢視發行流程。一項實用的 TypeScript 擴充功能是針對實際封存檔進行專案專屬檢查。假設 `catalog` 套件雖然未在 `exports` 中列出結構描述（schema），但仍必須隨套件一同發布該結構描述檔案。

將以下程式碼儲存為 `.xec/lib/verify-catalog.ts`。此範例使用 Xec 0.13.10 提供的已驗證套件相對檔案清單。請將 `@xec-sh/ops` 與 CLI 一同釘選為精確版本的工作區開發相依套件。

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

在指令中從 `../lib/verify-catalog.ts` 匯入 `verifyCatalog`，並在 `workspaceRelease` 中設定 `verifyArtifact: verifyCatalog`。Xec 此時已完成檢查資訊清單並列出封存檔內容，路徑皆已省略 `package/` 前綴。

您可以透過在拋棄式工作區中將 `schema.json` 從套件的 `files` 清單中排除來進行測試。即使原始檔案存在，準備階段仍應拒絕該封存檔。
