---
title: "環境變數"
description: "在不授予隱含權限的前提下管理組態輸入、子程序環境與機密資料"
slug: "/zh-tw/docs/configuration/variables/environment"
locale: "zh-tw"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# 環境變數 {#environment-variables}

請使用環境變數來接收由工作站、CI 執行器或服務管理員提供的數值。將操作定義、目標選取與驗證保留在經過審查的專案組態中。單純的一個數值並不代表執行命令的權限。

有三個環境是彼此獨立的：執行 Xec 的程序、由 Xec 解析的組態，以及子程序或遠端目標。設定一個組態變數並不會自動將它匯出至子程序或遠端主機。

:::note 版本範圍
執行期輸入的字面處理、安全任務插值、無命令預覽以及 `envMode: 'replace'` 描述的是 0.13.0 的實作行為。
切勿在已發布的 Xec 0.12.0 中假設具備這些保證。在該版本上，請勿讓未受信任的值進入可執行組態；若需依賴這些邊界保證，請先升級版本。僅讀取一般環境變數值的範例則不需要替換模式（replacement mode）。
:::

## 環境變數類型 {#environment-variable-types}

### Xec 設定 {#1-xec-system-variables}

| 變數 | 用途 |
| --- | --- |
| `XEC_CONFIG` | 額外的組態檔案，會合併覆蓋在專案組態之上 |
| `XEC_PROFILE` | 當呼叫端未明確選取設定檔（profile）時所選用的設定檔 |
| `XEC_HOME_DIR` | 全域組態目錄；預設為 `~/.xec` |
| `XEC_COMMANDS_PATH` | 額外的專案命令目錄 |
| `XEC_DEBUG` | 啟用診斷輸出；正常運作時請取消設定 |
| `NO_COLOR` | 請求無色彩的終端機輸出 |

命令路徑在開發版本中使用平台的路徑清單分隔符號：POSIX 上為 `:`，Windows 上為 `;`。Xec 0.12.0 會以 `:` 分割此設定，因此不適用於 Windows 磁碟機代號路徑。命令目錄包含可執行程式碼；請僅加入受信任的目錄。`XEC_NO_INTERACTIVE` 僅供鷹架建立（scaffolding）使用；它**並非**保證每個命令都不會出現提示的通用設定。請使用各命令明確提供的非互動式選項與文件中的 CI 行為。

### 組態變數 {#2-configuration-variables}

使用 `XEC_VARS_` 來提供組態資料。每個底線都會成為路徑分隔符號，且值會維持為字串：

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

這會覆蓋 `vars.database.host`，而不是 `vars.database_host`。若鍵名稱本身包含底線，請在 YAML 中宣告該鍵，並使用 `${env.NAME}` 參照一般的環境變數。請勿將任意的 `XEC_` 名稱用於應用程式設定。載入器會將帶有前綴的名稱對應至組態路徑；不支援的路徑可能會導致驗證失敗。開發版本會拒絕透過環境覆蓋來定義 `tasks` 或 `profiles` 的嘗試。

### 機密資料 {#3-secret-variables}

`env` 機密提供者預設會讀取 `SECRET_`。例如，`${secrets.api-key}` 會讀取 `SECRET_API_KEY`：鍵會轉為大寫，且點與連字號會轉為底線。請透過 Xec 程序的環境提供此值，而非提交至版本控制的檔案或命令列引數。請參閱[機密管理](#secret-management)。

### 應用程式變數 {#4-user-environment-variables}

諸如 `APP_API_URL`、`NODE_ENV` 與 `PATH` 等名稱屬於應用程式或主機。Xec 在組態中透過 `${env.NAME}` 讀取它們，或在本地指令碼中透過 `process.env.NAME` 讀取。請使用應用程式專屬前綴，而非保留的 `XEC_` 前綴。除非操作明確需要不同的值，否則請保留 `HOME` 與 `PATH` 等主機變數。

## 使用環境變數 {#using-environment-variables}

### 組態值 {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

未設定且沒有預設值的情況會產生錯誤。空字串屬於已提供的值，因此不會觸發預設值。開發版本的插值器同時接受 `${env.NAME:default}` 與 `${env.NAME:-default}`，且兩者皆採用相同的**僅於未設定時生效（unset-only）**語意；這與 shell 的「空值或未設定時生效」`:-` 運算子不同。

在開發版本中，環境變數值、任務參數、機密結果與命令輸出都會保持為字面值，即使其文字內容包含 `${cmd:...}` 亦然。經過審查的組態範本可以參照其他變數；執行期資料則無法遞迴成為可執行的範本文字。這並不代表組態檔案就是沙箱：作者撰寫的 `${cmd:...}` 運算式屬於可執行程式碼，且需要[組態信任（configuration trust）](../../commands/built-in/config.md)。

### 命令任務 {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

執行 `pnpm exec xec run show-mode`。任務的 `env` 會提供給子程序值；它不會取代本地繼承的環境。對於多步驟任務，步驟的值會覆蓋任務的值，而明確的執行選項則會覆蓋兩者。目標預設值會在任務/執行值之前套用。遠端目標只會收到其宣告的值；切勿假設整個本地環境都會被轉發過去。

對於插值的命令引數，請交由 Xec 負責跳脫處理。在開發版本中，`${params.name}` 會被視為資料，即使在一般的 POSIX/PowerShell 引號詞彙中也是如此。位於 shell 跳脫字元之後、註解中或模糊巢狀 shell 程式中的參照將會被拒絕；引數陣列不能出現在引號內。盡可能優先使用不加引號的插值與明確的 argv。切勿從未受信任的字串建構 shell 命令文字。

### 指令碼 {#in-scripts}

任務的 `script` 是一個檔案路徑，而非內嵌的 JavaScript 程式碼主體。此指令碼會檢查變數是否存在，且不會印出憑證：

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

執行 `pnpm exec xec run ./verify-environment.ts`。指令碼會在 Xec 程序中於本地執行。任務/目標的環境預設值會套用至其 `$target` 命令引擎；它們不會改寫 `process.env`、將指令碼遷移至遠端機器執行，或隔離其匯入項目。若需要獨立擁有的子程序，請使用命令任務。

## 環境變數優先順序 {#environment-variable-precedence}

組態來源會依最低至最高優先順序合併：

1. 內建預設值。
2. 位於 `XEC_HOME_DIR`（通常為 `~/.xec`）的全域組態。
3. 專案組態。
4. 由 `XEC_CONFIG` 選取的檔案。
5. 帶有前綴的環境覆蓋，例如 `XEC_VARS_PORT`。
6. 作用中設定檔（profile）的變數與目標覆蓋。

因此，設定檔的值可以覆蓋 `XEC_VARS_PORT`。這是組態的優先順序，與子程序環境的合併是分開的。對於非機密值，可以使用 `pnpm exec xec config get vars.port` 來檢查結果；切勿將包含憑證的已解析組態傾印至 CI 日誌中。

## 設定環境變數 {#setting-environment-variables}

### 目前的叫用或 Shell {#shell-export}

在 POSIX shell 上，於單次叫用前加上前綴：

```bash
APP_MODE=development pnpm exec xec run show-mode
```

在 PowerShell 中，於叫用相同命令前先設定程序環境：

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

這些範例假設上述的 `show-mode` 任務已存在。它們不會建立持久性的主機設定，也不會部署應用程式。

### `.env` 檔案 {#env-files}

Xec 不會自動載入 `.env` 檔案，且 `dotenv` 並非已實作的機密提供者。請在啟動 Xec 之前，使用 CI/服務管理員的環境注入功能，或明確且受信任的環境檔案載入器。Shell 的 `source` 會將檔案當作程式碼執行，它不是安全的 dotenv 剖析器。請避免使用 `export $(cat .env | xargs)`，因為這會遺失引號並可能洩漏數值。請將真實的 `.env` 檔案保留在版本控制之外；`.env.example` 應僅包含名稱與無害的預設值。

### CI 作業 {#cicd-systems}

請使用 CI 系統受保護的環境提供機密資料，並將其作用域限制在需要它們的步驟中。在執行 `pnpm exec xec run <task>` 之前先安裝鎖定版本的專案相依套件。請審查哪些工作流程修訂版與未受信任的外部貢獻能夠存取這些值。Xec 不會設定 CI 權限、佈建機密資料，也不會僅因操作是一個任務就讓重複部署變得安全。

### GitHub Actions {#github-actions}

在作業/步驟的 `env` 對應表中設定非機密輸入，並從儲存庫或環境機密存放區注入憑證。獨立於 Xec 之外限制部署環境與權限。必須具備簽出（checkout）、相依套件安裝與明確的 `run` 步驟；僅有 `env` 區塊並不足以構成一個完整的工作流程。

### GitLab CI {#gitlab-ci}

使用作用域限制在預期環境與作業中的受保護 CI 變數。遮罩日誌（masking logs）並無法阻止作業讀取其環境；請在提供憑證前審查作業的程式碼與執行器（runner）信任度。

### Jenkins {#jenkins}

在相關的管線階段內繫結憑證。在該處叫用相同的鎖定版本 Xec 專案命令；切勿將憑證值放入 shell 命令字串中，或將其持久化儲存於產生的專案組態裡。

## 透過環境選取設定檔 {#profile-selection-via-environment}

### 工作階段預設值 {#default-profile}

`XEC_PROFILE` 會為載入專案組態的命令選取已宣告的設定檔。僅設定此變數並不會影響獨立執行的指令碼。請使用明確的環境或經過審查的 CI 作業，而非根據使用者名稱、分支名稱或 `CI` 是否存在來猜測正式環境設定檔。

### 單次叫用 {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

這假設存在一個 `staging` 設定檔。由 API 呼叫端明確傳入的設定檔優先順序高於 `XEC_PROFILE`。有關宣告與繼承方式，請參閱[設定檔（Profiles）](../profiles/overview.md)。

### 在自動化中明確選取 {#dynamic-profile-selection}

CI 作業可以從其宣告的環境輸入中選擇經過審查的設定檔。在叫用 Xec 之前請先驗證該選擇並拒絕未知的值；切勿將正式環境作為無法辨識的分支或使用者的備援（fallback）。

## 機密管理 {#secret-management}

### 環境提供者 {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

在載入此組態之前請先提供 `SECRET_API_KEY`。空的提供者值會被視為遺漏；請勿使用空機密作為哨兵值（sentinel）。目前已實作的提供者有 `local`、`env` 與 `git`；Vault、AWS Secrets Manager、1Password 與 dotenv 尚未實作。機密查詢亦具有 `SECRET_` 環境備援機制；自訂提供者前綴並非隔離邊界。

提供者對 `env` 的寫入只會變更目前的程序。它們不會在多次叫用之間持續保存，也不會更新 CI 機密存放區。除非消費者確實需要該已解析的值，否則請勿將機密放入 `vars` 中，且切勿印出完整結果。

## 除錯環境變數 {#debugging-environment-variables}

### 追蹤非機密輸入 {#trace-variable-resolution}

沿著主機環境、組態參照與子程序 `env` 指派來追蹤指定名稱的輸入。請在每個邊界檢查變數是否存在，而非印出所有環境或組態值。[優先順序清單](#environment-variable-precedence)說明了哪個撰寫的設定檔可以覆蓋它。

### 測試覆蓋 {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

請使用無害的數值與專案預期的設定檔。這只會驗證組態解析，並不代表應用程式會接受該連接埠或遠端程序確實收到了它。

## 常見模式 {#common-patterns}

### 開發環境 {#development-environment}

將本地 API 位址與模式保留在開發設定檔或非機密預設值中。明確要求提供憑證。避免在可能會被複製到共用環境的範例中使用全面性的 `DEBUG=*`。

### 正式環境 {#production-environment}

由服務管理員或受保護的 CI 環境提供執行期機密資料。明確選取部署目標與設定檔。切勿將包含憑證的已解析組態儲存為可重複使用的發布成品（release artifact）。

### Docker {#docker-environment}

透過 Docker 目標或其所屬的部署組態宣告容器環境。切勿將機密資料烘焙（bake）進 Dockerfile 的 `ENV` 指令或映像檔圖層中。本地的 `process.env` 並非容器的環境。

### Kubernetes {#kubernetes-environment}

使用工作負載經過審查的環境/Secret 參照與 Kubernetes 存取控制。將值傳遞給 `kubectl exec` 命令並不會更新 Deployment 或輪替其 Pod。Xec 不會隱含地提供這些生命週期效應。

## 安全最佳實踐 {#security-best-practices}

### 將憑證排除在原始碼之外 {#1-never-commit-secrets}

將憑證、真實的環境檔案與已解析的組態保留在 Git 之外。在提交檔案後才將其加入忽略清單並不會移除其歷史紀錄；請透過憑證擁有者輪替已曝光的憑證。使用[機密提供者](#secret-management)來供應資料，而無須將其內嵌在命令文字中。

### 選擇機密擁有者 {#2-use-secret-management}

使用擁有該憑證的提供者，並將存取權限限制於該操作所需的範圍內。環境變數僅是值的傳輸管道，而非加密儲存或持久性的機密管理服務。

### 在產生副作用前進行驗證 {#3-validate-required-variables}

在開始變更狀態前，先檢查必要名稱、值格式與所選目標。任務相依性或明確的指令碼檢查可以負責此驗證；目前沒有 `hooks.before` 任務合約。模擬執行（dry-run）僅為預覽，並不代表可略過驗證，也不證明部署一定會成功。

### 限制輸出 {#4-sanitize-output}

僅回報遺漏的變數名稱，而非其值。診斷遮罩（diagnostic redaction）僅是一道防線，並不保證每個應用程式專屬的機密都能被辨識出來。原始 API stdout/stderr 依設計會提供給呼叫端；請在將其發布至日誌或報告前先進行清理（sanitize）。

### 限制子程序輸入 {#5-use-minimal-exposure}

`env` 對應表通常會與繼承的本地變數**合併**，它並不是一份允許清單（allowlist）。開發版本的 Core 支援明確的本地 `envMode: 'replace'`，管線與發布操作也會轉發此設定。該模式僅會傳遞所提供的對應表，並在需要時包含明確的 `PATH`；若省略對應表則代表空環境。遠端配接器會在執行前拒絕替換模式。請參閱[管線環境](../../ops/pipeline.md)與[發布輸入](../../ops/release.md)。

替換模式限制的是程序輸入；它並不會對檔案系統、網路或核心存取進行沙箱隔離。YAML 任務的 `env` 無法啟用此模式。請為該操作選擇合適的執行 API 與最小權限的程序/容器身分。

## 疑難排解 {#troubleshooting}

### 遺漏值 {#variable-not-found}

在不暴露數值的情況下檢查是否存在：

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

如果組態載入失敗，請確認該變數已匯出至 Xec 程序且大小寫相符。位於父層 shell 檔案或遠端服務中的值並不會自動在本地端生效。請僅檢查已知的非機密組態鍵。

### 非預期的優先順序 {#variable-not-overriding}

檢查上方所述的作用中設定檔與組態來源順序。`XEC_VARS_APP_NAME` 代表 `vars.app.name`，而非 `vars.app_name`。環境覆蓋值皆為字串；請在所屬邊界處驗證或強制轉型數字或布林值的應用程式輸入。診斷完成後請取消設定 `XEC_DEBUG`，並在分享任何除錯日誌前先行審查。

### 特殊字元 {#special-characters}

在 Xec 啟動前，請依據主機 shell 的規則為數值加上引號。例如，POSIX 單引號會照字面保留 `$`、反引號與空格：

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Xec 插值與 shell 剖析是兩個不同的階段。請避免對執行期資料進行第二次 shell 剖析；請透過 Core 使用範本引數或明確的 argv。

## 平台特定注意事項 {#platform-specific-notes}

### Linux 與 macOS {#linuxmacos}

匯出（exports）會影響目前的 shell 及其後代程序。服務管理員所使用的環境可能與互動式 shell 不同。切勿假設編輯 shell 啟動檔案會更新已經在執行中的服務。

### Windows {#windows}

PowerShell 的 `$env:NAME` 與 CMD 的 `set NAME=value` 會影響目前的程序樹。持久性的使用者/機器設定會影響未來的程序，而不會影響執行中的 Xec 執行個體。搭配開發版 CLI 使用命令目錄清單時請使用 `;`。

### WSL {#wsl}

Windows 與 WSL 程序具有不同的環境與路徑慣例。請僅轉發您需要的具名變數；切勿共用整個包含機密的環境，或將 Windows 命令路徑與 Linux 路徑混用。

## 可維護的組態 {#best-practices}

### 記錄必要名稱 {#1-document-required-variables}

針對每個輸入項目，請記錄其擁有者、預期格式、是否為必填，以及是否可出現在日誌中。README 中的清單只是文件說明，並非可執行的驗證；任務或應用程式必須自行執行檢查。

### 提供無害的範例 {#2-provide-example-configuration}

`.env.example` 可以列出非機密的本地預設值，以及必填憑證的空白預留位置。請說明所選用的執行時期如何載入它；Xec 不會僅因為檔案採用該名稱就隱含地載入它。

### 保持命名空間清晰 {#4-use-consistent-naming}

將 `XEC_` 保留給 Xec 設定與覆蓋使用。為一般數值使用穩定的應用程式前綴，為憑證使用已設定的機密提供者前綴。

### 有意識地分組組態 {#5-group-related-variables}

使用巢狀 `vars` 物件來組織相關設定並一起進行驗證。請記住 `XEC_VARS_DATABASE_HOST` 定址的是一個巢狀路徑；在該覆蓋語法中底線是分隔符號，而非字面字元。

## 延伸閱讀 {#see-also}

- [變數](./overview.md)：參照與插值。
- [設定檔](../profiles/overview.md)：經過審查的環境特定組態。
- [組態命令](../../commands/built-in/config.md)：檢查與信任機制。
- [任務](../tasks/overview.md)：可執行操作與相依性。
