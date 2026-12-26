---
title: "經認證的套件發布"
description: "一次宣告發布原則。準備封裝存檔、確認登錄檔位元組，並從同一個 Git 標籤核對 GitHub 發布。"
slug: "/zh-tw/docs/ops/release"
locale: "zh-tw"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# 經認證的套件發布 {#verified-package-releases}

一個工作區僅有單一的發布命令。其輸入包含目標版本號、乾淨的提交紀錄（clean commit）以及發布原則。一次完整的發布包含兩個獨立驗證的輸出結果：已發布至套件登錄檔的套件清單，以及對應同一個標籤（tag）的公開 GitHub Release。單純推送一個標籤本身並不能證明這兩者均已完成。

若為全新專案，請先[註冊工作區命令](#use-the-library-in-another-workspace)。請於儲存庫根目錄、與專案 lockfile 同一層的位置執行該命令。

## 發布 Xec {#release-xec}

請從工作區根目錄使用已鎖定版本的已發布驅動程式（published driver）。CLI 會自動探索 `.xec/commands/release.ts`。請將套件相依圖保留在 pnpm 中，並將建置步驟保留在專案既有的任務內。環境中必須備妥 Git、npm、pnpm、tar 以及已驗證身分的 GitHub CLI。Xec 本身亦使用 Bun 與 Zig 0.15.2 進行建置。

### 發布至 Omnitron 登錄檔 {#private-registry}

專案會在發布配方（recipe）中設定其目標登錄檔。Omnitron 配接器使用公開讀取以及本地發布程式來處理經核准的寫入操作。該登錄檔允許不帶權杖（token）直接讀取所有三個專案範圍（scope）。使用端請參閱[安裝說明](../introduction/installation.md#project-installation)。

若要進行穩定的受控發布，請在發布步驟傳入 `--managed-registry`。本地控制器僅會為經核准的上傳提供短期憑證。請勿將發布程式納入 CI、儲存庫或套件建置流程中。

### 完成 GitHub 與登錄檔發布 {#full-release}

選取一個尚未使用的版本號，並檢視套件清單與執行計畫。以下命令假設專案使用 Omnitron 登錄檔。請將 VERSION 替換為確切版本號（不含前導的 v）。

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

準備階段會提交版本號與變更日誌（changelog）更新。它會在停用安裝腳本的情況下安裝凍結快照（frozen snapshot）、執行選定的建置流程，並在打上標籤前檢查封裝存檔（archive）。若 pnpm store 已具備所有相依套件，可在準備階段傳入 `--offline`。推送前請先檢視產生的提交紀錄與摘要雜湊值（digest）。推送動作會以原子方式（atomically）送出分支與確切的標籤。請等待該提交紀錄所觸發的必要 push 工作流程通過。

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

預覽測試（dry run）僅回報本地端證據，無法預測遠端權限、CI 狀態或登錄檔實際狀態。正式出貨（shipping）階段會分別檢查這些項目、上傳缺少的套件、驗證存檔並核對 GitHub 上的發布項目。最終收據（receipt）會記錄雙邊來源、版本號、提交紀錄、套件數量與網址。

對 Xec 而言，最新的穩定版 GitHub Release 同時會觸發另一次 Pages 部署。請檢查 `main` 分支上 **Deploy Website** 執行紀錄中的 **verify** 工作，以確認網站已上線。若需重試或更新文件，請遵循[網站部署指南](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy)。

## 變更日誌與發布說明 {#changelog-and-release-notes}

請將變更項目提交至各適用 `CHANGELOG.md` 中第一個 `## Unreleased` 標題底下。當版本號變更時，準備階段會將這些項目移入帶有日期的新區段中。請在版本提交紀錄中檢視處理結果。

GitHub 發布說明源自 Git 歷史紀錄與套件清單。若未指定基準點，內容會涵蓋全部已提交歷史。若要產生特定區間的發布差異說明，請在出貨或復原時傳入 `--notes-from` 並指定前一次已發布版本的完整提交 ID。重試時請保持相同的基準點。若既有的 GitHub Release 內文與預期不符，操作將會中止。

## 已發布驅動程式與生產者重用 {#published-driver}

請將驅動程式獨立於待建置的套件之外並固定其版本。在驗證全部完成之前，請保留 `.release-artifacts/VERSION/COMMIT` 目錄與其操作日誌（journal）。復原程序會消耗原始封裝存檔。若專案在多次驗收嘗試之間需要重用高成本的建置產出，可使用較底層的 `prepareReleaseArtifacts` 選項 `retainProducer`。該選項需要所有外部輸入的摘要雜湊值，以及一個在僅含原始碼快照中執行的獨立驗收函式。

## 失敗與復原 {#failure-and-recovery}

| 證據狀態 | 採取行動 |
| --- | --- |
| 準備階段在封存前失敗 | 修正原因、檢視版本提交紀錄後重新執行準備階段。 |
| 已推送的候選版本未能通過必要 CI | 修正原因。針對變更後的原始碼使用全新版本號，並維持舊標籤不可變動。 |
| 上傳或 GitHub 回應遺失 | 重複執行完全相同的出貨命令，或以 `--resume` 取代 `--ship`。保持相同的登錄檔旗標與說明區間參數。 |
| 登錄檔所有套件皆已存在，但缺少 GitHub Release | 搭配原始封存批次使用 `--github-only --yes`。必須在每個登錄檔構件都通過驗證後，才會寫入 GitHub。 |

僅在所有上傳皆已確定成功時，才使用 `--github-only`。此操作會在核對 GitHub 前檢查確切標籤與所有登錄檔位元組內容。它會跳過 push 工作流程檢查，且絕不會請求登錄檔發布權限。即使針對 Omnitron 登錄檔，也請省略 `--managed-registry`。

若需進行歷史紀錄復原，請執行已安裝的驅動程式，並將 `--workspace` 指向包含原始發布證據的乾淨已標記檢出目錄。

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

即使預覽顯示成功，在您正式確認執行時，系統仍需要封存存檔、確切的遠端標籤以及登錄檔回讀（readback）驗證。

### 上傳作業仍在等待登錄檔確認 {#an-upload-is-still-awaiting-the-registry}

請妥善保留操作日誌。比對登錄檔上的完整性雜湊與下載回來的位元組內容是否與封存存檔一致。網路逾時會留下不確定的結果。在嘗試另一次寫入前，請務必先進行核對。絕對不要以不同的位元組內容覆蓋既有的版本。

若已提交的套件在逾時後仍顯示不存在，`--resume` 可能會因 `Upload outcome unknown` 而停止。請等待登錄檔公開該存檔後，再重試完全相同的命令。單憑套件尚未出現，並不足以授權發起另一次上傳。唯有明確符合的授權拒絕錯誤（`E401`、`ENEEDAUTH`、`E403` 或 `EOTP`）才允許重新嘗試。如果操作日誌內包含互相衝突的結果，請保留該日誌與原始存檔以供調查，切勿刪除日誌項目以強迫重試。

### 當 GitHub 拒絕 SSH 金鑰時恢復執行 {#resume-when-github-rejects-the-ssh-key}

請分別檢查 `git ls-remote --tags origin` 與 `gh auth status`。Git 傳輸通道與 GitHub API 存取是各自獨立的。恢復核准的身分驗證後，以原始輸入參數重複執行中斷的階段即可。

## 在其他工作區中使用此函式庫 {#use-the-library-in-another-workspace}

假設有一個 pnpm 工作區要將 `@example/catalog` 發布至 npm。若根目錄僅用於管理工作區，請將其標記為 `private`。為每個公開套件設定版本號與 `build` 腳本。請將 `node_modules/`、`.release-artifacts/`、`.xec/cache/` 與 `.xec/.tmp/` 加入 `.gitignore`，讓產生的證據排除於 Git 之外。並請保留已驗收的存檔與操作日誌以供重試使用。

在工作區根目錄[組態套件讀取來源](../introduction/installation.md#project-installation)並固定驅動程式版本。

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

將以下內容儲存為 `.xec/commands/release.ts`。請一併替換套件範圍（scope）、必要套件名稱與 GitHub 儲存庫。請選擇會在推送至發布分支時觸發的工作流程；僅由標籤或 pull request 觸發的工作流程無法滿足此檢查。

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

預設建置會依照相依順序執行所有公開工作區。僅在需要取代該預設建置流程時才提供 `build`。若要在封存前檢查實際打包的檔案內容，請使用[具型別的存檔驗證器](../scripting/basics/typescript-setup.md#complete-typescript-example)作為 `verifyArtifact`。

即使 pnpm 是從鏡像站安裝相依套件，發布目標預設仍為 npm。若為經核准的 Omnitron 套件範圍，請將 `registry` 設為 `https://registry.omnitron.dev/`，並遵循[受控發布](#full-release)步驟。受控發布需要穩定版本號，且必須在 CI 環境之外執行。

## 透過 Xec 執行配方 {#run-the-recipe-through-xec}

提交命令檔案、套件清單、lockfile 與忽略規則。接著從乾淨的檢出目錄執行下列本地檢查。請將 `1.2.0` 替換為您預計發布的版本號。

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

檢查套件清單、儲存庫、登錄檔與工作流程。列表會顯示所有公開工作區，執行計畫也會檢查套件範圍與必要套件。請分別確認每個步驟。針對範例中的 npm 發布目標，請搭配已組態的 npm 發布帳號與已驗證身分的 GitHub CLI 執行這些命令。

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## 選擇公開 API {#public-release-api}

| 需求 | 公開 API |
| --- | --- |
| 註冊具備原生說明與選項的完整 pnpm 工作流程 | 來自 `@xec-sh/cli/release` 的 `workspaceRelease` |
| 以程式化方式檢查本地 Git 與套件證據 | 來自 `@xec-sh/ops/release` 的 `planRelease(root, version)`，並檢查結果中的 `blockers`。 |
| 驗收專案專屬的封裝存檔 | 來自 `@xec-sh/ops/release` 的 `PrepareReleaseOptions['verifyArtifact']` |
| 在自有發布鎖定機制下整合既有的建置生產者 | 來自 `@xec-sh/ops/release` 的 `shipRelease` |

針對最後一種情境，請提供已驗收的清單、確切提交紀錄、儲存庫、發布說明與 CI 原則。呼叫端提供的 `publish` 回呼會負責核對缺少的上傳；獨立的 `verifyRegistry` 回呼則必須檢查整批產出，並在出現任何不相符時拋出例外。唯有在該驗證成功後，才會執行 GitHub Release 建立作業。

### 檢查單一存檔或驗收整批產出 {#accept-a-batch}

這些 API 已於 Xec 0.13.10 提供。使用前請先一併升級已鎖定版本的驅動程式與 Ops 函式庫。

當檢查只針對單一套件時，請使用 `verifyArtifact`。其傳入的 `manifest` 與 `files` 來自檢查打包進入點的同一輪驗證程序。例如，`files.has('binding.gyp')` 可以在不額外啟動 tar 程序的情況下偵測隱含的原生建置輸入檔。路徑皆相對於套件根目錄且不包含目錄本身。獨立的消費端可呼叫 `inspectPackedPackage(root, file, pkg, run)` 來取得相同的配對資料。讀取先前已封存的檔案時，請使用 `verifyReleaseArtifact(artifact)` 檢查預期的 SHA-512 雜湊。

若整合檢查需要同時驗證同一次建置所產出的多個套件，請使用 `verifyArtifacts({ workspace, artifacts, run, signal })`。它會在所有個別驗證器均通過後執行一次。請依套件名稱從不可變清單中選取存檔，透過 `run` 執行消費端測試，並在任何失敗發生時拋出例外。Xec 會在保留檔案前再次檢查清單與每個存檔的完整性。任何取消或失敗的檢查都會阻止封存。當使用 `retainProducer` 時，請將驗收邏輯改放於其 `verify` 回呼中。該回呼會收到一份全新的原始碼快照，且不可與上述兩種工作區驗證器同時併用。

### 檢查本地進度與 CI 證據 {#release-evidence}

`publicationProgress(prepared, registry)` 會讀取單一目標登錄檔的本地操作日誌。它會回傳 `total`、`confirmed` 與 `unattempted` 的數量、`waiting` 與 `uncertain` 的套件名稱，以及每個 `rejected` 項目的套件名稱與拒絕代碼。此函式不會執行上傳，也不會連線至登錄檔。若需進行獨立的登錄檔回讀檢查，請使用 `verifyPublishedRelease`。

當工作流程即使包含被略過的工作仍可能判定為成功時，請在 `requiredCI.jobs` 中提供確切的工作顯示名稱。Xec 會在最新一次推送中檢查每個名稱是否皆有一筆成功結果，並於發布前確認該次執行與嘗試次數（attempt）未發生變更。若需針對另外選定的工作流程嘗試進行檢查，請在驗證完其原始碼後呼叫 `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)`。重複比對、不完整的工作清單，或超過 100 項工作的流程皆會導致檢查中止。

## 延伸閱讀 {#see-also}

- [Ops 模組](./index.md)
- [第一個自動化工作流程](../guides/automation/first-automation.md)
