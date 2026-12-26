---
sidebar_label: "簡單任務"
title: "命令與腳本任務"
description: "以明確的參數、目標與執行預設值組態單一命令或腳本"
slug: "/zh-tw/docs/configuration/tasks/simple-tasks"
locale: "zh-tw"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# 簡單任務 {#simple-tasks}

簡單任務用於指定單一 shell 命令或單一腳本檔案。當現有工具已具備您所需的行為時，請優先使用命令任務；當操作需要具型別資料、分支邏輯或明確的復原機制時，則請改用腳本任務。

此處所描述的安全性與繼承修正已包含於 **Xec 0.13.0**。在已安裝的發行版本上使用參數或 dry-run 功能前，請先閱讀[已發布的 0.12.0 版本邊界說明](./overview.md#version-boundary)。

## 命令任務 {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` 屬於受信任的 shell 原始碼。管線（pipes）與重新導向（redirections）等運算子都歸屬於該原始碼本身；在強化後的執行器中，包含 `|`、`;` 或 `$()` 的參數並不會取得同等的執行權限。若需傳遞任意程式引數，腳本可使用 Core 的 `shell: false` API。

## 任務屬性 {#task-properties}

| 屬性 | 合約規範 |
| --- | --- |
| `description` | 檢視任務時顯示的說明文字 |
| `command` 或 `script` | 僅能擇一指定的執行形式 |
| `target` | 單一已組態或可解析的目標參照 |
| `targets` | 僅適用於命令任務的多個不重複目標參照 |
| `maxConcurrent` | 限制命令並行扇出（fan-out）數量的正整數；預設為 8 |
| `workdir` | 命令於其執行目標上的工作目錄 |
| `env` | 明確轉發至該目標的環境變數 |
| `timeout` | 單一命令的逾時毫秒數或 `ms`/`s`/`m`/`h` 時間字串；設為零代表停用期限 |
| `params` | 具名參數的定義與驗證規則 |
| `private` | 從一般列表中隱藏；不限制實際執行 |

除非呼叫端、任務、目標或執行器預設值另有指定，否則備援的命令逾時時間為 60 秒。在任務定義中，不帶單位的數字字串代表毫秒；明確標示單位能讓組態更容易審查。

## 目標指定 {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

此參照僅用來選擇命令執行的位置，並不會將本地端檢出目錄複製到該機器、安裝相依套件或授予存取權限。SSH 會依照其宣告的主機金鑰與驗證原則運作。

若要針對多台機器執行，`targets` 必須是一組明確參照的清單，而非萬用字元字串：

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

所參照的所有主機都必須存在於專案組態中。在開始執行之前，系統會先解析所有目標。即使其中一個目標失敗，已啟動的操作仍會等待完成；部分失敗的扇出執行將會回報為整體失敗。若需要針對個別目標進行復原處理，請拆分為獨立任務。

## 環境變數 {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

套用優先順序為目標（target）、任務（task）、步驟（step），最後才是呼叫端明確傳入的環境變數。本地的 `process.env` 可用於解析 `${env.NAME}`，但不會自動複製到 SSH 主機、容器或 Pod 中。請僅提供遠端操作實際需要的變數值。憑證資訊不應出現在命令引數或範例中。

## 參數 {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` 為專案自備的報告程式；Xec 本身並不提供此檔案。

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

參數驗證支援 `string`、`number`、`boolean`、`array` 與 `enum`，並可設定字串樣式（patterns）、數值上下限、陣列項目／數量限制、必填參數及預設值。任務參數皆為具名參數。含點號的 CLI 名稱會被視為字面鍵名，而非物件建構器；當程式需要結構化輸入時，請直接傳入 JSON 值。

## 腳本任務 {#script-tasks}

`script` 的值必須指向一個檔案，不可包含內嵌的 JavaScript 程式碼：

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

該檔案會透過腳本載入器在本地 Xec 程序中執行。在任務腳本內，`$target` 會提供所選取的目標與命令預設值，而普通的 `$` 則維持為標準的 Core 執行引擎。JavaScript 的檔案系統呼叫與 HTTP 請求仍然會在本地端執行。

`workdir`、`env` 與 `timeout` 用於組態透過 `$target` 執行的命令；它們不會變更整個程序的狀態，也不會限制腳本自身 CPU 運算、計時器或網路呼叫的逾時時間。若程式需要嚴格的程序級別期限控制，請將其包裝為命令任務。

## 錯誤處理 {#error-handling}

命令以非零代碼結束會導致任務失敗並保留其結束代碼。任務層級的 `onError.command` 可執行明確的清理命令；`onError.emit` 則會為 API 訂閱者發出本地執行器事件，它並非外部事件代理器。在強化後的 `main` 分支中，`onSuccess` 底下的相同欄位則會在成功後執行。

原始錯誤原因仍會被保留且可見。如果其錯誤處理常式也發生失敗，系統會同時保留兩者的原因。組態錯誤不會觸發錯誤處理常式。請勿將通用的清理命令當作部分完成的部署已成功回滾（rollback）的證明。

## 延伸閱讀 {#see-also}

- [任務合約與發行邊界](./overview.md)
- [多步驟任務](./multi-step-tasks.md)
- [組態插值](../variables/overview.md)
- [Core 樣板字面值](../../core/execution-engine/template-literals.md)
