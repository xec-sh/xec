---
title: "CLI 參考手冊"
description: "已安裝的命令語法、選項作用範圍、環境變數與失敗契約"
slug: "/zh-tw/docs/commands/cli-reference"
locale: "zh-tw"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI 參考手冊 {#cli-reference}

請使用專案鎖定版本的 CLI，例如 `pnpm exec xec`。以下範例皆假設採用該安裝方式。內建命令名稱與別名宣告於 `apps/xec/src/utils/command-manifest.ts`；每個命令各自擁有其原生選項結構描述。

## 語法摘要 {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

僅在沒有已註冊命令使用該名稱時，才能使用任務簡寫（`xec check`）。`deploy`、`build` 與 `test` 屬於專案定義，而非內建工作流程。使用前請先查看專案中對應的說明或任務定義。

## 全域選項 {#global-options}

| 選項 | 說明 |
| --- | --- |
| `-h, --help` | 顯示根命令或所選命令的說明 |
| `-V, --version` | 顯示已安裝的 CLI 版本 |
| `--cwd <path>` | 在探索與執行前設定工作目錄 |
| `-v, --verbose` | 啟用詳細診斷輸出 |
| `-q, --quiet` | 抑制 Xec 非必要的呈現輸出 |
| `--no-color` | 停用彩色輸出 |
| `-e, --eval <code>` | 在 Xec 指令碼執行環境中求值並執行程式碼 |
| `--repl` | 開啟互動式指令碼執行環境 |

### 選項作用範圍 {#output-control}

請將根選項放在命令字詞之前。短旗標在特定命令中可能有不同含義：根選項的 `-v` 表示詳細輸出（verbose）；`logs -v` 則表示反轉過濾條件。安靜模式（quiet mode）無法抑制專案程式碼自行輸出的任意內容。

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

針對明確的本機執行，`xec -- <executable> [arguments]` 會將每個引數保留為純資料。空白、引號、錢字號與殼層運算子都不會被重新解譯。當明確需要殼層時請自行呼叫，例如在 POSIX 系統上使用 `xec -- sh -c 'printf "%s\\n" hello | wc -l'`。目前原始碼在此形式下會略過專案命令或組態探索，且永遠不會猜測主機、容器或 Pod。遠端執行請使用 `on` 或 `in`。這些引數陣列與探索修正比 npm 0.12.0 更新。

## 命令選項 {#command-options}

請使用 `xec <command> --help` 與子命令說明來檢視已安裝的結構描述。`--config`、`--profile`、`--dry-run` 與 `--output` 並非根旗標，其支援與否及作用範圍歸屬於所選的操作。

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 並行處理 {#parallel-execution}

`copy` 僅接受兩個端點，且不提供 `--timeout` 選項。`on` 預設為循序執行，除非提供 `--parallel`，其並行上限預設為 10。`copy` 在請求並行複製時上限為 4。這些上限僅描述並行工作數，並不保證線性加速。

### 指令碼 {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### 任務參數 {#3-task-execution}

任務範例需要一個已宣告且帶有 `message` 參數的 `hello` 任務。未知的指令碼引數會直接轉送；任務參數則必須具名，且會依據任務定義進行驗證。名為 `profile` 的任務參數並非組態設定檔選取器；請透過 `XEC_PROFILE` 選取任務組態。

`.ts`、`.js` 或 `.mjs` 檔案亦可直接呼叫執行。指令碼會在本機執行，並取得 `args`、`argv`、`$` 以及文件中記載的指令碼工具函式。實際殼層命令要在何處執行，取決於其選用的執行引擎。TypeScript 轉譯由 Xec 的載入器處理，無須額外透過 `tsx` 或 `ts-node` 啟動。

### 動態命令 {#5-dynamic-commands}

專案自訂命令位於 `.xec/commands/`。其匯出的註冊函式會接收原生的 Commander 程式物件。請將驗證邏輯與說明文件放在該結構描述中，並在動作函式內呼叫公開的 Core/Ops API。動態命令屬於受信任的程式碼，即使在模組載入階段也可能產生副作用；`--help` 或自訂的 `--dry-run` 旗標並非通用的沙箱隔離機制。

## 組態優先順序 {#configuration-precedence}

組態層級由低至高依序為：內建基準、全域檔案、專案檔案、額外的 `XEC_CONFIG` 檔案、`XEC_*` 環境變數值、作用中的設定檔（profile）。接著由負責的 CLI 命令套用明確傳入的命令選項。任務參數則屬於獨立的呼叫命名空間。

### CLI 與命令預設值 {#1-command-line-options}

目前原始碼會從命令自身的實際結構描述解析命令預設值：明確的 CLI 傳入值優先於組態設定，組態設定又優先於剖析器預設值。系統會保留明確的 `false`、`0` 與空字串，並拒絕未知的鍵值。這些修正尚未包含在 npm 0.12.0 中；在該版本上請明確傳入關鍵數值。請參閱[組態欄位](../configuration/config-file.md#commands-section)。

## 環境變數 {#environment-variables}

| 變數 | 說明 |
| --- | --- |
| `XEC_HOME_DIR` | 取代預設 `~/.xec` 的全域組態目錄 |
| `XEC_CONFIG` | 優先於專案檔案的額外組態檔案 |
| `XEC_PROFILE` | 作用中的組態設定檔 |
| `XEC_COMMANDS_PATH` | 額外的動態命令目錄 |
| `XEC_DEBUG` | 對應子系統中的額外診斷資訊 |
| `XEC_NO_INTERACTIVE` | 停用鷹架提示；非終端機環境同樣無法提示 |
| `NO_COLOR`, `FORCE_COLOR=0` | 標準色彩控制 |

路徑覆寫會將名稱轉為小寫並將每個底線替換為點號：`XEC_VARS_APP_NAME=web` 代表 `vars.app.name = 'web'`。變數值一律維持字串格式。系統並不存在名為 `XEC_TIMEOUT`、`XEC_PARALLEL`、`XEC_SHELL` 或 `XEC_VERBOSE` 的全域執行控制項，請使用各命令的真實選項或目標／任務設定。

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

上述指派採用 POSIX 殼層語法。在 Windows 上請使用呼叫端殼層的語法設定程序環境變數；Xec 不會改寫宿主殼層。

## 預覽與機器輸出 {#preview-and-machine-output}

受支援的試執行（dry run）必須在不執行實際副作用的前提下，指出已知的資訊。目前原始碼會在試執行期間拒絕組態命令替換；指令碼／eval 預覽不會執行該程式，因此無法列舉其副作用。`new` 會明確拒絕不支援的預覽，而非在帶有 `--dry-run` 旗標時仍寫入檔案。這些保護機制比 npm 0.12.0 更新。

僅在命令明確定義了結構化結果時才使用結構化輸出。`xec config --output json validate` 會回傳 `valid`、`errors` 與 `warnings`。切勿將彩色文字解析為部署收據，也不要假設通用的輸出旗標會將專案指令碼印出的所有內容序列化。

### 工作區發布 {#workspace-release}

在[註冊該命令](../ops/release.md#use-the-library-in-another-workspace)之後，執行 `pnpm exec xec release --help`。每次呼叫僅選取一項操作。

| 操作 | 確認後的效果 |
| --- | --- |
| `--list-packages` | 依相依順序印出公開套件清單。無須指定版本或確認。 |
| `--prepare` | 提交版本號、建置、驗證封存檔並建立本機標籤。搭配 `--offline` 可使用快取相依套件。 |
| `--push` | 以原子方式推送已組態的分支與確切標籤。 |
| `--ship` 或 `--resume` | 要求對應的推送 CI 通過、核對登錄檔上傳並驗證 GitHub。僅在發布至 Omnitron 時加上 `--managed-registry`。 |
| `--github-only` | 驗證所有現有上傳並復原 GitHub 狀態。僅此操作接受 `--workspace <path>`。 |

請提供不含前導 `v` 的確切版本號。使用 `--dry-run` 檢視本機計畫，並以 `--yes` 執行所選操作。該計畫不會查詢遠端服務。在整個發布與復原嘗試期間，請維持同一份[發行說明基準](../ops/release.md#changelog-and-release-notes)。

## 結束代碼 {#exit-codes}

共用的錯誤處理常式會依下表對應已辨識的錯誤。原生剖析器錯誤、一般拋出的錯誤以及明確的專案結束代碼可能有其他來源；單憑代碼 `1` 並無法判定遠端操作的結果。

| 代碼 | 說明 |
| --- | --- |
| 0 | 命令成功完成 |
| 1 | 一般或未分類的失敗 |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | `SIGINT` / `SIGTERM` 取消 |

已完成的子命令會保留其非零結束代碼，即使在安靜模式下亦然。對於成功的直接命令，stdout 與 stderr 會保留各自的串流與空白字元；安靜模式會抑制兩者的擷取串流。失敗的命令則使用 stderr 輸出診斷資訊。目前原始碼會包含每個擷取串流的遮罩（redacted）預覽，上限為 16 KiB，並明確標記截斷狀態。JSON/YAML 錯誤在可行時會保留 `exitCode`、`signal`、`stdout`、`stderr` 與 `outputTruncated`；除錯模式不會在該文件周圍加入額外文字。巢狀命令的成因亦採用相同的預覽機制。這修正了 npm 0.12.0 中缺少輸出／狀態的問題。此限制僅適用於診斷顯示，不影響 Core 的結果擷取契約。

### 取消處理 {#cancellation}

目前原始碼會在第一次收到終止訊號時中止所屬的執行範圍並等待其清理完成。操作本身的期限限制仍然有效。第二次訊號則會強制離開並回報清理未完成。此協調取消路徑比已發布的 0.12.0 更新。

在指令碼中建議使用回傳或拋出錯誤，而非呼叫 `process.exit()`，因為後者會繞過受等待的清理程序。本機取消或傳輸中斷並不代表遠端變更已被回滾。重試前請先核對目標狀態。

## 疑難排解 {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

將 `<command>` 替換為您正在診斷的命令。請將已安裝版本及其說明與專案鎖定檔（lockfile）進行比對。切勿僅為了診斷命令解析問題而刪除共用快取或重新啟動服務。

### 測量效能 {#performance-profiling}

回報延遲問題時，請記錄命令、已安裝版本、執行環境、平台、冷／熱快取狀態以及重複測試的計時結果。對於 SSH 交握、模組編譯或專案探索，並不存在統一的毫秒數或記憶體保證。

## 另請參閱 {#see-also}

- [選擇命令介面](./overview.md)
- [組態檔案](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [自訂命令](./custom/creating-commands.md)
- [可攜式指令碼](../introduction/portable-scripts.md)
