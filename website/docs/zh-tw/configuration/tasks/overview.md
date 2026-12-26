---
title: "任務概觀"
description: "具名命令與受限管線，具備明確的執行與失敗契約"
slug: "/zh-tw/docs/configuration/tasks/overview"
locale: "zh-tw"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# 任務概觀 {#tasks-overview}

當某項操作需要穩定的專案命令時，請使用任務（Task）：例如 `xec run check`、`xec run build` 或 `xec run report --format json`。任務負責為現有工具命名並協調其執行，但不會取代它們的建置相依圖、快取、結構描述遷移規則或服務生命週期。

舉例而言，Xec 透過 `.xec` 命令與任務來管理本儲存庫；但套件建置／測試相依圖與快取仍由 Turbo 負責，而 Omnitron 則掌管其所管理之應用程式。撰寫您自己的自動化作業時，請維持相同的權責劃分。

## 版本界線 {#version-boundary}

已發布的 **0.12.0** CLI 支援任務功能，但其執行器存在重大缺陷：YAML 命令值會作為原始 Shell 文字直接插入、腳本任務會忽略預覽執行（dry-run）、快速失敗（fail-fast）可能會略過 `alwaysRun`，且管線預設值可能會遺失。切勿使用該版本接受不受信任的任務參數，或預覽具有副作用的操作。在該發行版本上，使用具備明確 Core 參數陣列的 TypeScript 程式才是處理不受信任輸入的適當邊界。

下方所述的契約適用於 **Xec 0.13.0**。若需依賴這些參數、預覽與清理保證，請先升級舊版安裝。

## 基本任務結構 {#basic-task-structure}

將任務置於 `.xec/config.yaml` 中：

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

這些命令假設 CLI 已釘選於專案的相依套件中，且套件提供了 `typecheck` 與 `test` 腳本。透過 CLI 分派器也可直接以任務名稱執行；當任務名稱可能與內建命令或專案命令衝突時，`xec run <name>` 則可避免歧義。

## 任務類型 {#task-types}

每個任務只能定義剛好一種執行形式：

| 形式 | 含義 |
| --- | --- |
| `command: string` | 受信任的 Shell 程式，組態值會透過 Core 的跳脫邊界傳遞 |
| `script: path` | 透過 Xec 載入的本機 JavaScript／TypeScript 檔案；其值為檔案路徑，而非內嵌程式碼 |
| `steps: [...]` | 由命令、巢狀任務與腳本檔案組成的循序或受限並行管線 |

若需要條件分支、具型別的資料處理、外部 API 呼叫，或需要在中斷後協調狀態的操作，請使用 TypeScript 腳本。若需要擁有獨立選項與說明文件的專屬 CLI，請使用動態[專案命令](../../commands/custom/creating-commands.md)。YAML 任務的設計刻意比這些 API 更精簡。

## 參數與資料 {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

在強化的執行器中，參數、環境變數值、機密、命令輸出與註冊的步驟輸出都會保持純資料形式。包含 `${cmd:...}` 的值不會被再次執行。只有組態中所撰寫的變數範本才可遞迴參照其他已宣告的變數。這並不代表不受信任的組態檔是安全的：其中的字面命令與腳本本身仍是可執行程式碼。

如 `XEC_VARS_NAME` 等環境變數覆寫，即使經過變數參照與儲存／重新載入後，仍會保持字面資料形式。它們無法引入任務、設定檔或擴充套件定義。獨立的設定檔 YAML 檔案也會受到與主組態相同的命令替換信任閘門規範。這些防護機制已包含於 0.13.0 中。

陣列會展開為獨立的參數，且必須出現在字面引號之外。系統支援標準 POSIX／PowerShell 的引號純量值。複雜的 Shell 展開、here-document 與經跳脫的插值位置皆會明確失敗；請將該邏輯移至腳本中，並使用明確的參數陣列。

## 執行範圍 {#execution-scope}

管線會將其 `target`、`workdir`、`env` 與命令 `timeout` 傳遞至其步驟與巢狀任務。步驟中明確指定的目標會覆寫繼承的目標；呼叫端選項會覆寫任務預設值。環境變數轉發僅包含明確組態的目標／任務／步驟／呼叫端設定。本機命令在本機配接器中仍會繼承本機處理程序的環境變數。

命令任務可提供多個不同的 `targets` 以進行扇出（fan-out）執行。所有目標皆會在命令開始前完成解析；預設並行上限為 8。若適合使用更小或更大的受限扇出數量，請設定 `maxConcurrent`。`target` 與 `targets` 彼此互斥。腳本或管線定義上不接受多個目標；請改為呼叫明確的單一目標任務。

腳本一律在本機執行。繼承的命令預設值會組態其 `$target` 控制代碼；但不會變更 `process.cwd()`、變動 `process.env`、將 JavaScript 移至遠端主機執行，或對任意 JavaScript 強加逾時限制。處理程序內腳本步驟（包含巢狀腳本任務）無法在並行管線中執行。

## 完成與失敗 {#completion-and-failure}

任務失敗時，CLI 會以非零結束代碼結束。`TaskManager` API 會傳回 `TaskResult`；呼叫端必須檢查 `success`，而非假設已兌現的 Promise 就代表成功。

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

即使名稱重複或步驟並行完成，管線結果仍會保留原始順序與索引。遭略過的步驟會附帶原因。`alwaysRun` 會在失敗後執行清理作業；在並行管線中，它會等待所有已啟動的步驟完成。清理成功並不會將已失敗的操作轉為成功。

`failFast` 會停止尚未開始的佇列作業，但不會取消已經在執行中的作業。自動重試僅限於已確認以非零代碼結束的單一命令。逾時或遺失回應並不代表遠端效果未發生。關鍵操作的復原作業需要針對該操作專屬的狀態／擁有權契約；通用的任務管線不提供持久交易或自動復原（rollback）功能。

## 預覽 {#preview}

在 Xec 0.13.0 中，`xec run <task> --dry-run` 會驗證任務結構並顯示所定義的操作，而不會載入腳本、解析目標、評估條件或執行可執行的數值提供者。若數值需要在組態載入期間執行命令或機密提供者才能取得，系統會明確拒絕預覽。這些數值屬於未知狀態，不會以虛構值取代。

預覽成功僅表示預覽已完成，它並非執行收據，也不證明目標可連線。請使用 0.13.0 或更新版本以取得此預覽契約。

## 刻意限制 {#deliberate-limits}

任務執行器並未實作 `hooks`、`emits`、透過 `on` 進行的事件訂閱、`cache`、`schedule`、`template` 或 `dependsOn`。Xec 0.13.0 會直接拒絕這些鍵，而非靜默忽略它們，公開的 `TaskDefinition` 型別（`@xec-sh/ops/config/types`）也不會列出這些欄位。`TaskStep.parallel` 同樣會被拒絕；並行控制屬於包含該步驟的任務本身。已實作的 `register`、步驟 `onSuccess` 與任務 `onSuccess`/`onError` 處理常式仍可正常使用。請視情況改用明確步驟、負責該操作的 API、外部排程器與建置工具的快取機制。

`private` 僅會將任務從一般清單中隱藏。它並非授權機制：知道名稱的呼叫端仍然可以執行該任務。

## 另請參閱 {#see-also}

- [命令與腳本任務](./simple-tasks.md)
- [管線執行與復原](./multi-step-tasks.md)
- [`run` 命令](../../commands/built-in/run.md)
- [選擇 CLI、腳本、任務或函式庫 API](../../introduction/when-to-use.md)
