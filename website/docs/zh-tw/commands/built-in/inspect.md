---
title: "inspect 指令"
description: "檢查任務、目標、變數、指令碼、指令以及本機執行階段環境"
slug: "/zh-tw/docs/commands/built-in/inspect"
locale: "zh-tw"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect 指令 {#inspect}

`xec inspect` 會透過正常的組態與任務管理員讀取專案定義，並顯示所選取的資源、解析後的值以及執行計畫。

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## 資源類型 {#resource-types}

| 類型 | 內容 | 選用名稱 |
| --- | --- | --- |
| `tasks` | 任務定義與中繼資料 | 任務名稱 |
| `targets` | 已設定的主機、容器、Pod 與本機目標 | 完整限定或簡短目標名稱 |
| `vars` | 組態變數 | 變數名稱 |
| `scripts` | `.xec/scripts` 目錄下的檔案 | 指令碼名稱 |
| `commands` | 內建與偵測到的自訂指令 | 指令名稱 |
| `system` | 本機執行階段與環境觀測資訊 | 系統分類 |
| `cache` | 模組快取統計資訊 | `stats` 或 `clear` |
| `all` | 專案資源與系統觀測資訊 | 資源名稱篩選條件 |

不帶引數執行 `xec inspect` 會開啟一個 Kit 選單，這需要互動式終端機。取消操作會關閉目前的檢查作業。在管線（pipes）與 CI 環境中，請明確指定資源類型。

## 任務與執行計畫 {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` 會向任務管理員請求具名任務的執行計畫，並將其納入結果中繼資料中。`--resolve` 則會在原始定義旁一併包含內插解析後的值或解析錯誤。

## 目標 {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

完整限定識別符會選取其所屬的組態範圍；簡短名稱則可能會顯示來自多個目標群組的項目。對於指定的具名目標，`--validate` 會解析其定義並回報任何解析錯誤。若要量測遠端連線能力，請使用執行或健康檢查指令。

## 變數 {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

變數結果包含儲存的原始值、型別，以及是否包含內插表達式。`--resolve` 會將解析後的值或其錯誤加入中繼資料中。

## 指令碼與指令 {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

指令碼檢查會回報來自 `.xec/scripts` 的檔案路徑與中繼資料。指令檢查則使用 CLI 的指令探索機制，回報內建與自訂定義，包含探索過程中發生的錯誤。

## 本機系統 {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

系統分類包含 `runtime`、`os`、`hardware`、`environment`、`network`、`tools` 與 `project`。工具版本是透過實際執行本機版本指令所取得；缺少的工具會回報為無法使用。在開發（development）、測試（test）與正式（production）環境設定下，執行的都是同一套檢查路徑。

`--explain` 會在文字模式下呈現詳細的系統資訊；機器可讀輸出則會保留完整的結構化結果。

## 模組快取 {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` 會回報記憶體項目數、檔案系統項目數、佔用大小與快取目錄。`clear` 則會透過模組載入器明確清除已快取的模組。

## 篩選與輸出 {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` 會對每個資源名稱及其資料套用不區分大小寫的 JavaScript 正規表達式。`--format` 可選擇 `table`、`tree`、`json` 或 `yaml`。共用的 `--output` 旗標可針對自動化需求選擇 `text`、`json`、`yaml` 或 `csv`。JSON 與 YAML 輸出會包含完整的資源記錄及其中繼資料。

| 選項 | 效果 |
| --- | --- |
| `-c, --config <path>` | 載入指定的組態檔案 |
| `-p, --profile <name>` | 選擇組態設定檔（profile） |
| `-f, --filter <pattern>` | 篩選資源名稱與資料 |
| `-r, --resolve` | 包含內插解析結果 |
| `-e, --explain` | 包含具名任務計畫或詳細系統檢視 |
| `--validate` | 驗證具名目標定義 |
| `-v, --verbose` | 包含額外的文字診斷資訊 |

## 相關指南 {#related-guides}

- [Config](./config.md)
- [任務組態](../../configuration/tasks/overview.md)
- [自訂指令](../custom/creating-commands.md)
