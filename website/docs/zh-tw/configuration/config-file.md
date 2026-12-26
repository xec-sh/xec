---
title: "組態檔案結構"
description: "組態欄位、來源優先順序與實作的執行期邊界"
slug: "/zh-tw/docs/configuration/config-file"
locale: "zh-tw"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# 組態檔案結構 {#configuration-file-structure}

專案檔案用於描述可重複使用的值、執行目標與任務。格式版本為 `version: '1.0'`；它獨立於已安裝的 Xec 套件版本。`name` 與 `description` 為選填的中繼資料。

## 檔案位置 {#file-location}

從工作目錄開始搜尋時，會優先尋找包含 `.xec/config.yaml` 或 `.xec/config.yml` 的最近上層目錄，其次是包含 `workspaces` 的最近 `package.json`，再其次是最近的 `.git` 根目錄。若皆未找到，則退回使用當前工作目錄。

在選定的根目錄中，`.xec/config.yaml` 與 `.xec/config.yml` 的優先順序高於根目錄層級的 `xec.yaml` 與 `xec.yml`。若工作目錄與根目錄不同，則也會在檢查根目錄層級檔案之前，先檢查工作目錄下的 `.xec` 候選檔案。系統只會使用第一個找到的專案檔案；這些候選檔案不會全部合併。

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

在支援 `--config` 選項的指令中，明確指定 `--config` 會取代專案自動探索機制。相對地，`XEC_CONFIG` 則會在已探索到的組態之上，加入一個更高優先權的檔案。兩者都不會移除全域、環境變數或設定檔（profile）層級。

## 根層結構 {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### 檔案格式 {#file-format}

請使用 UTF-8 編碼的 YAML，並將必須保留為字串的值加上引號。使用兩個空格進行縮排可讓映射（mapping）保持良好可讀性。請避免重複的映射鍵：它們無法用來表示獨立的組態層級。

## 變數 {#variables-section}

變數是可重複使用的組態資料，支援字串、數字、布林值、陣列與巢狀物件。

### 變數插值 {#variable-interpolation}

| 參照語法 | 意義 |
| --- | --- |
| `${vars.app.name}` 或 `${app.name}` | 組態變數 |
| `${env.HOME}` | 處理程序環境變數 |
| `${env.DEPLOY_ENV:staging}` | 帶有字面預設值的環境變數 |
| `${params.message}` | 任務參數，針對該次呼叫進行解析 |
| `${secrets.api_key}` 或 `${secret:api_key}` | 來自所選機密資訊（secret）提供者的值 |
| `${cmd:git rev-parse --short HEAD}` | 載入時期 Shell 指令的標準輸出（已修剪前後空白） |

預設值的分隔符號為 `:`，而非 Bash 的 `:-`。未解析的參照會導致失敗，不會靜默替換為空值。請勿將組態變數命名為 `env`、`params`、`cmd` 或 `secret`，這些屬於保留命名空間。

### 指令替換 {#command-substitution}

指令參照屬於可執行的組態內容。載入前請務必檢視並透過[組態信任](../commands/built-in/config.md#configuration-trust)核准確切的檔案。執行失敗的指令會導致組態載入失敗。透過 `ConfigurationManager` 儲存組態時，會保留原始樣板，而不會將解析後的機密資訊或標準輸出寫入磁碟。

目前的原始碼將參數、環境覆寫、機密資訊與指令標準輸出視為終端資料（terminal data），不會將它們遞迴評估為新的樣板。這項安全性修正較已發布的 0.12.0 版本更新。在升級之前，請勿將不受信任的值傳入插值 Shell 指令定義中。

## 目標 {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

這些只是宣告定義；此範例不會實際建立主機、容器或 Pod。當其他目標可能有相同的短名稱時，請使用完整限定的參照，例如 `hosts.staging`。在 SSH 組態中，欄位名稱為 `user`；而在程式化 Core API 中則使用 `username`。連線前請先檢視並確認已驗證的主機金鑰。

請將執行期限設定在 `targets.defaults.timeout` 或特定任務中。系統並無根層級的 `timeout` 或 `XEC_TIMEOUT` 執行設定。各轉接器專屬的預設值應放在 `targets.defaults.ssh`、`.docker` 或 `.kubernetes` 下；支援的欄位請參閱[目標參考文件](./targets/overview.md)。

## 任務 {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

任務使用單一指令、單一腳本或步驟清單。步驟可以執行指令、腳本或其他具名任務。請勿從任意 YAML 鍵推斷出未支援的功能：組態任務執行器並未實作排程（scheduling）、任務快取（task caching）、事件掛鉤（event hooks）與自動回復（automatic rollback）。目前的原始碼已明確拒絕這些先前曾接受的宣告。

任務與步驟的預設值、扇出（fan-out）、取消與失敗原則，詳見[任務指南](./tasks/simple-tasks.md)。腳本可透過 Ops 實作更豐富的工作流程。復原指令本身並不證明復原已成功；回報成功前請務必驗證後置條件（postcondition）。

## 設定檔（Profiles） {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

設定檔（profile）會覆寫 `vars` 與 `targets`。可透過 `XEC_PROFILE=staging`、函式庫的 `profile` 選項，或 CLI 指令所宣告的 `--profile` 選項來選取設定檔。它不是通用的根旗標；`xec run` 使用 `XEC_PROFILE`。獨立的 `.xec/profiles/staging.yaml` 檔案直接包含設定檔主體內容，不需外層的 `profiles:` 包裝。繼承的設定檔必須存在；請明確維護其關聯性。

## 指令預設值 {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

目前的原始碼會依據解析 CLI 的同一棵 Commander 選項樹來驗證這些預設值。請使用標準指令名稱（例如 `copy`，而非 `cp`）、駝峰式（camelCase）選項名稱，以及真實的巢狀子指令名稱。組態中的值會覆寫解析器預設值；明確傳入的 CLI 值（包含 `false`、`0` 與空字串）則擁有最高優先權。未知的鍵會在擁有該操作的指令啟動前即失敗。

取用此區段設定的指令包含 `on`、`in`、`copy`、`forward`、`watch`、`logs` 與 `docker`。諸如 `config`、`profile`、`dryRun` 與 `output` 等呼叫控制選項必須在命令列上選取。系統沒有 `commands.defaults` 這類萬用設定。這些優先順序與驗證修正尚未包含在 npm 0.12.0 中；使用該版本時，請明確傳遞關鍵選項並驗證實際執行行為。

## 腳本 {#scripts-section}

現有結構描述（schema）包含 `scripts.env`、`scripts.globals` 與 `scripts.sandbox`，但腳本載入器並未實作這些控制項。`profile.env` 也會饋送至 `scripts.env`，同樣不是設定處理程序的可靠方式。請勿將上述任一項目用作安全邊界。

請在腳本內或任務/目標的 `env` 映射中明確設定處理程序的值。請明確匯入模組。若需要隔離，請使用實際的容器或其他執行邊界並驗證其限制。

## 機密資訊（Secrets） {#secrets-section}

```yaml
secrets:
  provider: env
```

已實作的提供者包含 `local`、`env` 與 `git`。環境變數提供者預設會讀取 `SECRET_*` 變數。本機提供者會儲存加密後的機密資訊；請透過 [secrets 指令](../commands/built-in/secrets.md)設定其儲存方式。宣告中的其他名稱（例如 `vault`、`aws-secrets`、`1password` 與 `dotenv`）目前沒有實作，將會被拒絕。

提供者組態會在一般變數插值之前選取；請勿假設提供者設定內的 `${...}` 運算式已經被解析。請直接傳遞其 API 所需的具體組態給提供者。

## 不支援的擴充功能 {#extensions-section}

已發布的 0.12.0 版本雖接受 `extensions` 陣列，但並未從中載入任何內容。目前的原始碼移除了該結構描述，並在初始化或指令替換前就會拒絕此鍵。若需擴充，請將原生指令放入 `.xec/commands/`、從腳本中匯入一般套件，或直接宣告任務。系統沒有擴充功能清單（manifest）或擴充功能安裝生命週期。

## 組態優先順序 {#configuration-precedence}

| 優先權（由低至高） | 來源 |
| --- | --- |
| 1 | 內建基準組態 |
| 2 | 全域組態 |
| 3 | 專案檔案或明確指定的 `--config` 檔案 |
| 4 | 額外的 `XEC_CONFIG` 檔案 |
| 5 | 基於 `XEC_*` 路徑的覆寫設定 |
| 6 | 作用中的設定檔（Profile） |

例如，`XEC_VARS_APP_NAME=web` 會將字串 `web` 寫入 `vars.app.name`。所有底線都會用來分隔路徑元件；此機制無法在鍵名中拼出字面上的底線。任務參數屬於獨立的呼叫資料。目前的原始碼也會拒絕透過環境變數路徑（而非經審閱的組態檔案）提供的可執行任務/設定檔定義。

## 驗證 {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI 會檢查組態與原生指令預設值的結構描述，但不會驗證遠端存取權限、腳本正確性或部署健康狀態。`doctor` 屬於明確的編輯操作：套用前請先檢視其建議的變更。系統不承諾從任何虛構的舊版組態格式自動遷移。

## 另請參閱 {#see-also}

- [組態概觀](./overview.md)
- [組態 CLI](../commands/built-in/config.md)
- [變數](./variables/overview.md)
- [任務](./tasks/simple-tasks.md)
- [目標](./targets/overview.md)
