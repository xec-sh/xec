---
title: "new"
description: "建立可執行的專案、腳本、命令、工作與設定檔範本"
slug: "/zh-tw/docs/commands/built-in/new"
locale: "zh-tw"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` 會建立一個由您自己擁有並檢視的小型起始範本。它不會部署應用程式，也不會註冊擴充功能執行階段。

:::note Xec 0.13.0 鷹架功能
本頁範例使用 Xec 0.13.10。0.12.0 版本包含較舊的專案、工作與設定檔範本、無效的擴充功能產生器，以及未實作其宣傳行為的選項。目前的原始碼已修復這些起始範本、拒絕不支援的預覽，並移除 `--from` 與無效的 `new --profile` 選項。在 0.12.0 上請使用明確且經過檢視的組態。
:::

## 語法 {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## 參數 {#arguments}

支援的類型為 `project`、`script`、`command`、`task` 與 `profile`。
在互動式終端機中，省略的選擇將會提示輸入。在管線或 CI 環境中，請明確提供類型與名稱；`new project` 可以初始化目前目錄。

## 選項 {#options}

| 選項 | 適用範圍 |
| --- | --- |
| `-d, --desc <text>` | 產物描述 |
| `-f, --force` | 明確取代指定名稱的現有產物 |
| `-m, --minimal` | 不包含範例腳本與文件的精簡專案 |
| `--skip-git` | 不為專案初始化 Git |
| `--advanced` | 擴充腳本/命令，或多步驟工作/本地目標設定檔 |
| `--js` | 為腳本/命令產生 JavaScript 而非 TypeScript |
| `-c, --config <path>` | 由 `new task` 或 `new profile` 編輯的明確檔案路徑 |

此命令沒有範本下載或設定檔啟用作業。目前的原始碼會在寫入任何內容前拒絕 `--dry-run` 與非文字的 `--output`：它無法產生完整通用的鷹架預覽或結構化收據。若要在採用前先檢視起始範本，請在隔離目錄中產生。

## 初始化專案 {#project-creation}

在執行 `pnpm add` 之前，請先在產生的專案中設定 [pnpm 12 登錄檔](../../introduction/installation.md#project-installation)。

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

在現有的 Node 專案中，該命令會使用目前的專案目錄及其中繼資料。請檢視偵測到的目錄；當 `package.json` 已經存在時，傳入名稱並不會強制建立巢狀專案。`--force` 會授權取代該專案的 Xec 組態。

標準鷹架包含一個可執行的 `hello` 工作，以及一個檢查 Node 並呼叫 `hello` 的 `check` 序列。精簡模式僅保留小型組態。此命令不會替您安裝相依套件。

:::filetree{title="標準專案"}
- `.xec/`
  - `config.yaml` — 可執行的工作定義
  - `.gitignore` — 產生的本地產物排除清單
  - `scripts/`
    - `example.ts` — 本地腳本範例
  - `commands/` — 原生專案命令
- `package.json` — 新專案中繼資料與命令型別
- `README.md` — 使用說明；原有的 README 內容會被保留
:::

### Git 初始化 {#git-integration}

在互動式終端機中，除非提供 `--skip-git`，否則系統會詢問是否初始化 Git。非互動式鷹架不會初始化 Git。目前的原始碼只會在確認後執行 `git init`；它不會暫存工作樹或建立提交。請自行檢視產生的內容並提交。

## 腳本 {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### 腳本檔案 {#file-permissions}

腳本會寫入至 `.xec/scripts/` 下並標記為可執行。基本起始範本執行本地觀察。進階起始範本會自行剖析 `--env`、`--dry-run` 與 `--verbose` 參數。Development 環境會選取本地目標；staging/production 環境則需要對應的已組態 SSH 目標，且絕不會回退至本地執行。重試僅涵蓋具冪等性的執行階段檢查。

在目前的原始碼中，其預覽會禁止組態命令求值，且不會執行執行階段檢查。它仍然是一個普通程式，在加入副作用或更多重試行為之前，您必須先進行檢視。

## 原生命令 {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

命令會寫入至 `.xec/commands/` 下並透過 Commander 註冊。進階範例示範了子命令與明確確認。其範例中的建立/刪除動作僅為示範用途；並不會持久化保存清單。在將該命令作為應用程式 API 對外提供之前，請先將其替換為真正擁有該行為的操作。

不需要擴充功能資訊清單、私有 CLI 基底類別或第二個轉送剖析器。請參閱[原生命令開發](../custom/creating-commands.md)。

## 工作與設定檔 {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

工作與設定檔會新增至專案檔案，或透過 `--config` 明確選取的檔案中。取代現有的具名項目需要加上 `--force`。產生的組態會在儲存前經過驗證，且描述即使包含標點符號或換行符，仍會保持為字面 YAML 資料。

進階工作包含一個宣告的字串參數、一個工作環境對應表以及兩個本地命令步驟。它不會憑空建立排程、事件掛勾、自動部署或回復機制。

### 設定檔 {#profile-creation}

進階設定檔會新增本地目標 `NODE_ENV`；它不會參照不存在的基礎設定檔或遠端伺服器。最後一個範例使用 POSIX 環境變數指派語法。

## 不支援的擴充功能 {#extension-creation}

由於 Xec 沒有擴充功能載入器，`new extension` 現在會在建立檔案前直接失敗。舊有的 `extensions` 組態鍵也會在提供者初始化或命令替換前遭到拒絕。請改用原生命令、明確工作或一般匯入的套件。

## 驗證與失敗 {#validation}

名稱不可包含路徑分隔符號。專案名稱可使用字母、數字、連字號與底線；腳本名稱額外允許點號；命令/工作/設定檔名稱額外允許冒號。目前目錄是明確的專案初始化案例，而非任意路徑跳脫。

### 失敗處理 {#error-handling}

在非互動式處理程序中，不會假設任何提示已被接受。無效的輸入、不支援的功能與遭拒的覆寫都會產生失敗狀態。請參閱[共用結束代碼合約](../cli-reference.md#exit-codes)；不保證存在特定於產物的數字代碼。

## 另請參閱 {#see-also}

- [Run](./run.md)
- [組態編輯](./config.md)
- [原生命令開發](../custom/creating-commands.md)
- [安裝](../../introduction/installation.md)
