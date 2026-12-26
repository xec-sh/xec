---
title: "命令系統概觀"
description: "選擇內建命令、腳本、任務或原生專案命令"
slug: "/zh-tw/docs/commands/overview"
locale: "zh-tw"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# 命令系統概觀 {#command-system-overview}

Xec 為專案提供單一的操作介面，用於本機與遠端執行。單一操作可從內建命令開始；將可重複使用的協調邏輯保留在 TypeScript 或組態中；當命令需要獨立的引數、選項與說明時，則公開為原生命令。

## 選擇介面 {#command-types}

| 需求 | 介面 | 範例 |
| --- | --- | --- |
| 檢查已組態的 SSH 主機 | 內建命令 | `xec on hosts.staging node --version` |
| 重複使用具名序列 | 組態任務 | `xec run check` |
| 依據具型別結果進行分支或實作復原 | TypeScript 腳本 | `xec run .xec/scripts/check.ts` |
| 提供已驗證的專案操作 | 原生專案命令 | 定義之後執行 `xec deploy --help` |
| 在其他應用程式中嵌入執行功能 | Core/Ops 函式庫 | 在該應用程式中匯入 API |

專案可定義 `deploy`、`build`、`test` 與 `release`。若要進行具備原生選項與復原機制的 pnpm 發佈，可重複使用 [`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)。現有的建置工具可保留其本身的套件圖與快取。

## 內建命令 {#1-built-in-commands}

| 命令 | 用途 |
| --- | --- |
| [run](built-in/run.md) | 執行腳本、任務、內嵌程式或 REPL |
| [on](built-in/on.md) | 在 SSH 主機上執行 |
| [in](built-in/in.md) | 在容器或 Kubernetes Pod 中執行 |
| [copy](built-in/copy.md) | 在來源與目的地路徑之間傳輸檔案 |
| [forward](built-in/forward.md) | 轉發連接埠 |
| [logs](built-in/logs.md) | 讀取或追蹤目標日誌 |
| [watch](built-in/watch.md) | 在檔案變更後執行宣告的動作 |
| `docker` | 透過共用的 Docker API 操作 Docker 資源 |
| [config](built-in/config.md) | 檢查與編輯組態 |
| [inspect](built-in/inspect.md) | 檢查目標、任務與專案中繼資料 |
| [secrets](built-in/secrets.md) | 透過機密提供者管理機密值 |
| [new](built-in/new.md) | 建立專案、腳本、命令、任務或設定檔範本 |
| [doctor](built-in/doctor.md) | 檢查本機執行環境 |
| [completion](built-in/completion.md) | 產生殼層自動完成腳本 |

請使用鎖定版本的安裝方式（例如 `pnpm exec xec`），以確保本機終端機、CI 與 AI 代理程式使用相同版本。已安裝命令的 `--help` 即為該版本的選項參考。

## 命令結構 {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

根旗標應放在命令之前。`--config`、`--profile` 與 `--dry-run` 是命令專用選項，而非通用的根控制選項。`--` 用於將腳本本身的引數與 Xec 的選項分隔開來。

### 命令解析 {#command-resolution}

當沒有已註冊命令擁有該名稱時，也可以直接使用任務名稱來呼叫任務（`xec check`）。`xec run check` 則明確表達執行任務的意圖。內建命令與動態命令的優先順序高於任務簡寫。若要無歧義地執行本機可執行檔，請使用 `xec -- <executable> [arguments]`。目前的原始碼會針對此形式保留字面 argv 並略過專案探索；遠端執行則需要明確指定 `on`、`in` 或任務目標。

## 原生專案命令 {#command-development}

將 JavaScript 或 TypeScript 檔案放在 `.xec/commands/` 目錄下。匯出 `command(program)`、`setup(program)` 或預設註冊函式，並使用傳入的 Commander program 物件註冊引數、選項、子命令與動作。該結構描述會提供解析與產生的說明文件；請勿在後方加上轉發命令與第二個解析器。

專案程式碼可使用 Xec 腳本全域物件與公開的 Core/Ops API。請勿匯入 Xec 的私有 CLI 基底類別。註冊與探索的詳細資訊請參閱[自訂命令](custom/creating-commands.md)。

## 目標與並行執行 {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 平行執行 {#parallel-execution}

`on` 預設為循序執行；對於獨立的操作，請要求有界限的平行執行。請為目標模式加上引號，避免呼叫的殼層將其展開。使用完整限定的名稱（例如 `hosts.staging`、`containers.worker` 與 `pods.api`）可避免歧義。copy 命令接受兩個端點，而非將來源、目標與目的地拆成三個分開的引數。

## 計畫、輸出與失敗 {#error-handling}

### 預覽 {#dry-run-mode}

在適當情況下，可於產生實際效果前使用命令支援的 `--dry-run`。它是由該命令擁有的預覽合約，而非執行任意程式碼的沙箱。目前的原始碼會在支援的空跑期間拒絕載入時期的命令評估；已發佈的 0.12.0 版本尚未包含所有這些保護機制。

### 輸出與結束狀態 {#exit-codes}

機器可讀的輸出同樣取決於各別命令。例如，`xec config --output json validate` 會傳回單一驗證文件。通用的輸出旗標無法將腳本任意的 stdout 轉換為結構化回執。

遺失的 SSH 回應或本機逾時並不能證明遠端效果未曾發生。重試前請先檢查該相同操作及其目標狀態。關於已處理的失敗與取消，請參閱[結束代碼](cli-reference.md#exit-codes)。

## 另請參閱 {#see-also}

- [CLI 參考](./cli-reference.md)
- [組態](../configuration/overview.md)
- [建立自訂命令](./custom/creating-commands.md)
- [可攜式腳本](../introduction/portable-scripts.md)
