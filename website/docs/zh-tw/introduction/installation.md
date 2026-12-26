---
title: "安裝"
description: "安裝可重現的專案 CLI 或直接使用 Xec 函式庫"
slug: "/zh-tw/docs/introduction/installation"
locale: "zh-tw"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# 安裝 {#installation}

對於共用儲存庫，請將 CLI 安裝為確切版本的開發相依套件，並提交套件管理員的鎖定檔案（lockfile）。如此一來，工程師、CI 與代理程式就能使用相同的已發佈版本。全域安裝則適合用於臨時性的終端機操作。

## 系統需求 {#system-requirements}

- **CLI 需要 Node.js 22.18.0 或更新版本**。Core 與 SSH 需要 Node.js 20.19.0 或更新版本；其他函式庫的最低版本需求列於各自的清單檔案中；匯入函式庫並不會降低 CLI 的版本需求。
- 支援 Linux、macOS 與 Windows 目標平台。目前的主要單元測試工作流程會在 Linux 與 Windows 上執行；這並不代表每次 CI 執行都會在每個作業系統上測試每個原生目標。
- 請使用 npm 或 pnpm。貢獻開發用的檢出版本請使用 `packageManager` 中指定的版本。
- SSH 需要可連線的伺服器、憑證與主機金鑰原則。`@xec-sh/ssh` 套件可在不需要系統 OpenSSH 用戶端的情況下處理連線。
- Docker 操作需要可連線的 Docker 守護程式與 Docker CLI。Kubernetes 操作需要 `kubectl`、對應的 context 以及適當的叢集權限。

CLI 會直接載入 TypeScript；執行它不需要全域安裝 `tsx` 或 `ts-node`。執行並不等於型別檢查：請另外使用專案的 TypeScript 檢查工具進行驗證。

## 專案安裝 {#project-installation}

請從包含 `package.json` 的目錄開始。如果是新專案，請使用 `npm init -y` 建立它，並選擇符合您套件管理員的組態。

Omnitron 登錄檔（registry）提供 `@xec-sh/*`、`@kysera/*` 與 `@omnitron-dev/*` 套件，並代理公開的第三方相依套件。您可以在沒有帳號或權杖的情況下讀取套件中繼資料並下載封存檔。

如果您的專案同時使用私有套件，請在變更預設登錄檔之前，先保留這些範圍（scope）對已授權登錄檔的指定。

對於 npm，請在專案的 `.npmrc` 中設定預設登錄檔與這三個範圍。

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

對於 pnpm 12，請將此項目合併到專案根目錄的 `pnpm-workspace.yaml` 中。其中的 `"@"` 項目會為其他相依套件選取預設登錄檔。

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

請將不含權杖的專案組態連同您的清單檔案與鎖定檔案一起提交至版本控制，並在 CI 中使用相同的檔案。

以下範例將 CLI 鎖定至 Xec 0.13.10。請選擇符合您專案相依性原則的已發佈版本，並使用 npm 將其安裝於本機專案中。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

或使用 pnpm 12。

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

請使用 `npm ci` 或 `pnpm install --frozen-lockfile` 來重現安裝環境。

在定義好[目錄檢查任務](../guides/automation/first-automation.md)之後，您可以保留既有的 `npm run check` 進入點。在套件腳本中，本機可執行檔已經位於 `PATH` 上。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

請讓該任務直接呼叫測試執行器。在此任務內呼叫 `npm run check` 會再次啟動它自己。如果所有呼叫端都已經使用 `xec run check`，則可省略該別名。使用 `pnpm exec xec inspect tasks` 可探索已組態的任務，使用 `pnpm exec xec --help` 則可查看內建命令與專案命令。

若需搭配[鎖定 pnpm 的 CI](../recipes/integration/github-actions.md#xec-action-setup)，請同時在 `package.json` 中提交確切的 `packageManager`，例如 `"pnpm@12.31.0"`。在 runner 上使用該提交前，請檢閱 `pnpm-lock.yaml` 中對應的套件管理員項目與平台封存雜湊值。

## 函式庫安裝 {#package-overview}

函式庫請使用相同的[專案登錄檔設定](#project-installation)。請僅安裝您的應用程式實際會用到的套件。

| 套件 | 職責 |
| --- | --- |
| `@xec-sh/core` | 本機、SSH、Docker 與 Kubernetes 命令執行 |
| `@xec-sh/ssh` | SSH 連線、通道、SFTP 與連接埠轉發 |
| `@xec-sh/linux-fs` | 不可覆蓋的不可分割（atomic）檔案發佈與 Linux 目錄樹驗證 |
| `@xec-sh/ops` | 組態、任務、管線、工作流程與發佈作業 |
| `@xec-sh/loader` | 腳本／模組載入與執行階段公用程式 |
| `@xec-sh/kit` | 終端機提示、進度條與格式化 |
| `@xec-sh/testing` | 拋棄式測試裝置（fixture）與 Vitest 整合 |
| `@xec-sh/cli` | `xec` 可執行檔與專案命令探索 |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

對於 ESM 專案（`package.json` 中設定 `"type": "module"`），請建立 `inspect.js`：

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

函式庫不會注入 CLI 腳本全域物件，請自行匯入應用程式所需的 API。測試輔助程式需要相容的 Vitest 安裝版本；在新增之前，請查閱該套件宣告的對等相依套件（peer dependencies）。

## 全域安裝 {#global-installation-recommended}

全域 npm 安裝會忽略專案的 `.npmrc`。請僅針對該次命令設定登錄檔，而不要變更其他專案的預設設定。

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

全域安裝的 CLI 版本可能會與專案鎖定的 CLI 版本不同。在需要可重現性時，請於專案內使用 `npm exec -- xec` 或 `pnpm exec xec`。

## 平台行為 {#platform-specific-setup}

殼層語法並不會僅因為共用執行 API 而自動具備可攜性。例如，Windows `cmd.exe` 支援 `&&`，但使用的是 `%NAME%` 而非 POSIX 的 `$NAME` 展開。Windows 也不會自動預裝 POSIX 公用程式。針對可攜式檔案操作，請使用 Node.js API，或在環境合約中明確要求特定殼層存在時才選用該殼層。請參閱[可攜式腳本](./portable-scripts.md)。

## 容器安裝 {#docker-installation}

請使用符合 CLI 需求版本的 Node 映像檔。以下範例假設專案鎖定檔案已經鎖定 `@xec-sh/cli`、存在 `inspect.ts` 檔案，且專案 `.npmrc` 僅包含上方所示的公開登錄檔設定。

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

請將使用者設定檔與憑證排除在建置內容（build context）之外。若另有私有相依套件需要憑證，請為安裝步驟掛載專用的 BuildKit 機密（secret）。

容器不會自動取得 Docker 守護程式或叢集存取權限。僅在工作流程需要時才授予這些能力。

## 貢獻者安裝 {#development-installation}

Xec 儲存庫檢出版本已內建其[登錄檔組態](https://github.com/xec-sh/xec/blob/main/README.md#private-packages)。您可以不需要憑證即在本機安裝與驗證原始碼；發佈套件則需要[發佈者角色](../ops/release.md#private-registry)。

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Kit 需要安裝 Bun。完整的工作區建置還需要 Zig 0.15.2 來建置 Linux 輔助程式。開發儲存庫自身已鎖定一個已發佈版本的 Xec 用於其 `.xec` 專案命令。建置候選套件是為了測試正在開發中的產品，並非使用已發佈 CLI 管理儲存庫的前置條件。針對重點檢查，請遵循儲存庫目前的[貢獻指南](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)。

## 驗證與疑難排解 {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

如果公開安裝要求輸入憑證或連線至其他登錄檔，請檢查範圍覆寫、環境設定以及鎖定檔案中的絕對封存 URL。已儲存的使用者工作階段也可能會傳送過期的憑證，請嘗試使用乾淨的使用者設定檔。以下命令可在不安裝任何套件的情況下列出可用版本。

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

如果 pnpm 因新版本的發佈日期而封鎖安裝，請等待直到其符合專案的發佈時間間隔原則（release age policy）。請保持啟用完整性檢查。

若啟動失敗，請檢查 Node 版本、解析到的可執行檔路徑，以及本機相依套件是否確實依據鎖定檔案安裝。缺少的專案模組應安裝於該專案中；清除所有快取或加入全域轉譯器並無法修復專案的相依性宣告。

如果全域安裝需要提升權限，請改用專案安裝或搭配使用者自有安裝目錄的 Node 版本管理員。

## 更新與解除安裝 {#updating-xec}

請審慎進行更新、檢閱鎖定檔案並執行受影響的專案檢查：

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

將 `0.13.10` 替換為您打算採用的版本，並僅更新專案實際使用的套件。若要解除安裝，請使用 `npm uninstall @xec-sh/cli` 或 `npm uninstall --global @xec-sh/cli`；除非您另外打算移除，否則請保留專案組態與營運資料。

## 另請參閱 {#see-also}

- [快速入門](./quick-start.md)：完整的第一個工作流程。
- [套件生態系統](./ecosystem.md)：套件邊界與進入點。
- [組態疑難排解](../configuration/advanced/troubleshooting.md)。
