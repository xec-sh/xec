---
title: "config 組態命令"
description: "檢視與編輯專案組態、目標、變數與任務"
slug: "/zh-tw/docs/commands/built-in/config"
locale: "zh-tw"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` 透過與執行階段相同的載入器、結構描述（schema）與目標定義來編輯專案組態。變更會保留專案檔案中的註解與不相關設定。

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## 讀取組態 {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` 會讀取解析後的組態。`--path` 可選取巢狀子樹。`list` 亦接受 `--json`。`get` 可透過點記法（dot notation）選取單一值。`view --defaults` 會在人類可讀的檢視中區分繼承的預設值。

## 編輯設定值 {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

除非加上 `--json` 來解析 JSON 值，否則設定值皆維持字串格式。`set` 與 `unset` 接受 `--dry-run`，可在保留原檔案的同時顯示預計變更。編輯作業會修改專案文件，並將繼承的組態保留在其原始來源中。

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## 互動式編輯 {#interactive-editing}

在終端機執行 `xec config`，即可瀏覽目標、變數、任務、預設值與自訂設定。互動式編輯器使用 Kit 提示介面。取消操作會在提交前終止目前的編輯。

互動式命令需要同時具備終端機輸入與輸出。CI、重新導向輸入、`--quiet` 以及機器輸出模式則要求支援這些操作的命令必須提供明確引數。

## 目標 {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` 會提示輸入 SSH 主機、Docker 容器或 Kubernetes Pod 及其連線設定。`edit` 會開啟指定名稱的定義。完整限定識別碼（例如 `hosts.staging` 或 `containers.worker`）會選取對應的項目；若僅輸入裸名稱且能唯一識別一個定義時亦可接受。

`delete` 會要求確認。`--force` 可在自動化流程中明確確認刪除指定名稱的定義。`add`、`edit` 與 `delete` 皆支援 `--dry-run`。

## 變數 {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

在 `vars set` 中提供值時會直接寫入該值（包含空字串）；省略值則會開啟提示介面。變數名稱使用大寫字母、數字與底線，且必須以字母或底線開頭。

`import` 會從指定的 `.env` 檔案讀取指派內容。`export` 會將目前變數寫入指定檔案。已儲存的 `$secret:` 參照會以註解形式輸出，指引檢視者改用 `xec secrets get`。

除非加上 `--force`，否則 `vars delete` 會在終端機中進行確認。`set`、`delete` 與 `import` 皆接受 `--dry-run`。

## 任務 {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` 會顯示指定名稱的任務。`create` 會開啟互動式定義編輯器。`validate` 會檢查執行器所支援的任務格式。`delete` 會確認刪除指定名稱的任務，自動化流程可搭配 `--force`。`create` 與 `delete` 皆接受 `--dry-run`。

## 預設值 {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

這四個編輯器會在完成整個提示流程後寫入目標或命令預設值。每一項都接受 `--dry-run`。一般檔案可讓預設值保持隱式狀態。若要進行明確的非互動式變更，請使用 `config set`。

目前的原始碼會依據已註冊的原生命令選項與子命令來推導命令預設值編輯器，不再顯示不存在的 `exec`、`sync` 或僅為別名的 `cp` 結構描述。未知的鍵值與僅限單次呼叫的控制項都會被拒絕。這項變更比已發布的 0.12.0 更新。

## 驗證與 doctor 檢查 {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` 會載入組態並回報結構描述、目標與任務定義的問題。驗證錯誤會產生失敗的結束狀態碼。`validate --output json` 會回傳包含 `valid`、`errors` 與 `warnings` 的單一文件。`doctor --output json` 則會在單一文件中同時包含其變更與驗證結果。

`doctor` 會正規化組態版本並建議補齊缺少的專案中繼資料。在目前的原始碼中，它會在寫入任何修正前驗證完整的建議候選組態；無效的原生命令選項同樣會阻擋寫入。`--dry-run` 會驗證並預覽該候選組態而不儲存。`--defaults` 會加入共用的基準設定（`version: '1.0'` 與本機目標），而非列出另一份所有 CLI 或介面卡預設值的清單。

這些驗證與預設值修正比 npm 0.12.0 更新。在該版本上，請檢視建議的編輯內容並在編輯後明確執行驗證。中繼資料為選填，且 Kubernetes 目標可以合法地透過標籤選取 Pod 而無須指定明確的 Pod 名稱。

## 組態信任 {#configuration-trust}

包含命令替換（command substitution）的組態在載入期間可能會執行程式碼。核准記錄會與已檢閱的檔案內容關聯。

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` 會在不載入其中命令的情況下尋找最近的 `.xec/config.yaml` 或 `.xec/config.yml`，接著請求核准。`--list` 會顯示現有的核准項目。`--revoke` 會撤銷所選專案組態的核准。

## 相關指南 {#related-guides}

- [組態檔案](../../configuration/config-file.md)
- [組態驗證](../../configuration/advanced/validation.md)
- [Inspect 檢查](./inspect.md)
- [Secrets 機密管理](./secrets.md)
