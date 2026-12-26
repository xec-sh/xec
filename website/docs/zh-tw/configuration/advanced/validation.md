---
title: "組態驗證"
description: "檢查組態、理解驗證結果，並在不執行部署的情況下加入明確的前置檢查。"
slug: "/zh-tw/docs/configuration/advanced/validation"
locale: "zh-tw"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# 組態驗證 {#configuration-validation}

在執行操作之前先檢查組態。請區分三個問題：文件是否可載入、其組態是否受支援，以及預期目標是否能執行該操作？組態檢查成功僅代表實際執行的檢查項目通過，並非部署憑證。

:::warning Xec 0.13.0 限制
當非嚴格載入器略過格式錯誤的 YAML 檔案時，CLI 仍可能回報有效的預設組態。請勿單獨將 `xec config validate` 作為未受信任或剛編輯檔案的失敗關閉（fail-closed）准入檢查。下方提供的明確嚴格函式庫檢查會拒絕載入失敗。此限制仍存在於 0.13.0 中。下一個版本將在所有載入器模式中拒絕格式錯誤或無法讀取的組態檔案，並拒絕遺失的明確指定檔案。選用的自動探索路徑仍可不存在。在安裝該版本之前，請使用下方的嚴格檢查。
:::

## 檢查內容 {#validation-levels}

| 層級 | 檢查項目 | 無法證明項目 |
| --- | --- | --- |
| 載入 | YAML 解析、來源選擇、設定檔解析與值插值 | 非嚴格呼叫端是否確實載入了每個預期檔案 |
| 組態 | 版本語法、目標欄位、任務定義、設定檔繼承、受支援的密鑰提供者與 CLI 命令預設值 | 遠端連線能力或應用程式就緒狀態 |
| 操作前置檢查 | 由您的任務或應用程式明確實作的檢查 | 自動回滾、精確一次（exactly-once）執行或變更目標的授權 |

驗證過程中可能會載入組態。組態中撰寫的 `${cmd:...}` 屬於可執行程式碼，而密鑰提供者可能會讀取外部狀態。若函式庫檢查必須拒絕此類求值，請使用 `evaluateCommands: false`。拒絕執行表示在該原則下無法確認該值。

### 結構描述驗證 {#1-schema-validation}
驗證器會檢查受支援的組態欄位，但並不保證會對 `vars` 底下所有任意值進行完整的 JSON Schema 檢查。

### 語意驗證 {#2-semantic-validation}
任務解析、設定檔繼承與命令預設值結構描述各自提供不同的檢查。缺少執行期數值或目標解析問題，仍可能在稍後執行時才失敗。

### 執行期驗證 {#3-runtime-validation}
請針對預期目標執行明確且有邊界限制的探測。組態驗證本身不會執行遠端就緒測試。

## 組態結構 {#configuration-schema}

### 結構 {#schema-structure}
組態包含必填的 `version`，以及選填的 `vars`、`targets`、`tasks`、`profiles`、`scripts`、`commands` 與 `secrets`。各項受支援的契約細節請參閱[組態參考](../config-file.md)。

### 型別 {#type-validation}
請在 YAML 中保持數字與布林值的正確型別。環境變數覆寫皆為字串；請驗證應用程式專屬的型別轉換，切勿假設系統會自動強制轉型。

## 檢查組態 {#validation-commands}

### 基本驗證 {#basic-validation}

在包含已審閱組態的專案中執行以下命令：

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` 用於選擇檔案，而 `--profile` 用於選擇環境。`tasks validate` 會檢查任務定義，但不會執行任務。`config validate` 沒有 `--runtime`、`--strict`、`--targets`、`--errors-only` 或 `--report` 選項。請使用 `xec config --help` 與子命令說明來檢視已安裝版本的命令結構描述。

### 詳細驗證 {#detailed-validation}
JSON 結果會將錯誤（errors）與警告（warnings）分開。它與人類可讀輸出走的是同一條驗證路徑，並具有相同的限制。

請另行檢查解析後的數值：

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

解析後的組態可能包含敏感數值。請避免在共用的 CI 日誌中收集整份組態；僅選取診斷所需的欄位即可。

### 選擇性驗證 {#selective-validation}
`config tasks validate` 用於檢查任務定義。針對其他區段，請使用 `config list --path` 選取，並搭配所屬應用程式的型別檢查；目前沒有通用的 `--targets` 或 `--variables` 驗證開關。

## 明確拒絕載入失敗 {#custom-validation}

### 驗證腳本 {#validation-scripts}

將 `@xec-sh/ops` 安裝為釘選（pinned）的專案相依套件。將以下內容儲存為 `.xec/check-config.ts`，並執行 `pnpm exec xec run .xec/check-config.ts`：

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

若所選檔案遺失或格式錯誤，檢查將會拒絕。嚴格載入同時會拒絕驗證警告與錯誤。此 Ops 檢查並不會取代 CLI 對內建命令選項的驗證；當組態宣告了 `commands` 時，請同時使用兩者。若驗證需要密鑰或可執行提供者，請明確決定其允許範圍，切勿以空值替代。

### 執行前驗證 {#pre-execution-validation}

YAML 腳本任務會參考該檔案；它並不包含內嵌（inline）的 JavaScript：

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### 應用程式規則 {#validation-rules}

請使用明確的第一個步驟作為前置檢查。任務的 `hooks`、`dependsOn`、`schedule` 與任意 `validation` 規則並未實作。若需相依圖（dependency graph），請使用 [Pipeline API](../../ops/pipeline.md)；若需應用程式專屬規則，請撰寫由任務呼叫的具型別函式。

## 診斷被拒絕的組態 {#common-validation-errors}

| 診斷訊息 | 檢查項目 |
| --- | --- |
| YAML 載入失敗 | 語法以及由 `--config` 或 `configFilePath` 指定的確切檔案 |
| 遺失或無效的版本 | 組態的 `version`，例如 `"1.0"`；此版本與 Xec 套件版本無關 |
| 無效的 SSH 連接埠 | 介於 1 到 65535 之間的數字 |
| 遺失容器或 Pod 參考 | `container`/`image` 或 `pod`/`selector` 目標欄位 |
| 無效的任務 | 必須恰好包含 `command`、`script` 或 `steps` 其中之一，並搭配受支援的任務欄位 |
| 設定檔繼承錯誤 | 指定的基礎設定檔是否存在，且繼承關係無循環 |
| 不支援的密鑰提供者 | 已實作的提供者：`local`、`env` 或 `git` |
| 無效的命令預設值 | 該命令實際 CLI 結構描述中的選項名稱與型別 |

### 遺失必要欄位 {#missing-required-fields}
驗證有效組態並確認已載入預期的來源。預設值可能會補齊部分數值；這些數值的存在並不代表該檔案實際宣告了它們。

### 無效參考 {#invalid-references}
請比對預期組態檢查目標或巢狀任務識別碼。僅結構形狀有效，並不能證明遠端資源確實存在。

### 循環相依 {#circular-dependencies}
移除設定檔繼承與巢狀任務呼叫中的循環。若需相依性 DAG，請使用 Pipeline API，而非不支援的任務步驟 `dependsOn` 欄位。

### 型別不符 {#type-mismatches}
使用已宣告的任務參數型別，並明確轉換外部輸入。像是 `"8080"` 這樣的字串不會自動成為應用程式層級的連接埠數值。

變數是資料，而非結構描述宣告：定義 `vars.port` 並不會建立最小值、最大值或商業規則。請在適用處宣告任務參數型別，並在程式碼中驗證領域限制。對於未定義的值，僅在具有有效營運意義時才使用審慎設計的預設值。

## 變數 {#variable-validation}

### 未定義變數 {#undefined-variables}
請明確提供必要數值。預設值應代表有效的選項，而非掩蓋遺失的憑證、目標或發佈識別碼。

### 變數解析 {#variable-resolution}
使用 `config get vars.NAME` 取得特定數值。任務參數會在呼叫環境（invocation context）中解析；單純檢查定義並不會提供其執行期輸入。

### 循環參考 {#circular-references}
請保持撰寫的變數參考無循環。驗證器的直接自我參考檢查，並不能保證所有可能的插值圖都能成功解析。

## 目標 {#target-validation}

### 連線測試 {#connectivity-testing}
請明確選擇唯讀探測與逾時期限。成功的探測僅能證明當時觀察到的能力與目標狀態。

### SSH {#ssh-target-validation}
結構描述會檢查主機與連接埠。身分驗證、主機金鑰信任與命令權限是由 SSH 操作確立，而非由 YAML 驗證確立。

### Docker {#docker-target-validation}
宣告容器或映像檔，以及正確型別的磁碟區／連接埠清單。Docker 配接器負責清單查詢、常駐程式（daemon）錯誤與就緒狀態；驗證不會拉取映像檔。

### Kubernetes {#kubernetes-target-validation}
宣告 Pod 或選擇器（selector），以及預期的命名空間／環境（context）。Kubernetes 操作會確立叢集存取、資源選取與權限。

## 任務 {#task-validation}

### 執行形式 {#task-structure}
每個任務只選擇一種形式：命令、腳本路徑或步驟清單。不支援的可執行欄位會被拒絕，而不會被當作可用功能。

### 步驟相依性 {#step-dependencies}
請使用循序步驟或任務的有界平行模式。YAML 步驟沒有 `dependsOn` DAG 契約；獨立的 Pipeline API 才具備該功能。

### 參數 {#parameter-validation}
宣告 `required`、`type` 以及適用的限制，例如列舉 `values` 或數值 `min`/`max`。跨欄位的商業規則請在所屬函式中檢查。

## 設定檔 {#profile-validation}

### 繼承鏈 {#inheritance-chain}
確保基礎設定檔已定義且 `extends` 鏈無循環。驗證操作員實際選取的設定檔，包含獨立的設定檔檔案。

### 合併 {#profile-merging}
使用 `config --profile staging view` 來檢視所選取的有效檢視。在此載入器中，設定檔會覆寫專案與環境衍生的組態；請參閱[來源優先順序](../../ops/config.md#config-sources-priority-order)。

## 檢查預期環境 {#environment-validation}

### 環境檢查 {#environment-checks}

組態驗證不會連線至 SSH 伺服器、拉取 Docker 映像檔、查詢 Kubernetes 或檢查應用程式健康狀況。請使用即將執行操作的同一個明確目標來加入唯讀檢查。例如，在檢閱並記錄 SSH 主機金鑰之後：

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

這個獨立腳本會在 `finally` 中釋放其預設引擎。在共用應用程式中，由該引擎的擁有者控制其處置（disposal）。請僅探測操作所需的能力。伺服器可連線並不代表磁碟空間充足、權限足夠或服務健康；請透過所屬應用程式 API 確立這些條件。失敗的探測絕不可回退至本機執行。

### 資源檢查 {#resource-validation}
透過目標的一般 API 測量所需的磁碟、記憶體或服務容量。切勿將本機機器的容量當作遠端目標的依據。

## 自動化與報告 {#continuous-validation}

### 提交前回饋 {#pre-commit-hooks}
預先提交（pre-commit）檢查可以縮短編輯後的回饋時間。請將其範圍限制在變更的輸入上；它的成功並不會授權後續的部署。

### CI 整合 {#cicd-integration}

在執行任何變更之前，先執行明確的嚴格檢查與受影響的專案檢查。將 CLI 與函式庫釘選在鎖定檔案中、使用凍結（frozen）相依套件安裝，並僅針對經過檢查的確切輸入重複使用成功結果。預先提交檢查是實用的回饋；但准入決策仍由部署路徑自行掌握。

### 操作驗收 {#automated-testing}
除了成功路徑外，也應檢查失敗路徑：遺失檔案、格式錯誤的 YAML、不支援的任務欄位、被拒絕的信任以及無法使用的目標。請使用拋棄式測試裝置（disposable fixtures）；組態測試絕不可產生部署至正式環境的副作用。

### 結構化 CLI 結果 {#validation-reports}

#### 儲存報告 {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### 結果欄位 {#report-format}

結果具備以下結構：

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

當回報錯誤時，CLI 會設定非零結束代碼。警告與錯誤會分開呈現。請保留結束狀態與診斷資訊；切勿僅因輸出檔案存在就推論成功。上述 0.13.0 載入器限制同樣適用於此 JSON 結果。目前沒有內建的 HTML 報告或隱含的連線測試。

## 驗證原則 {#best-practices}

### 在輸入邊界進行驗證 {#1-validate-early-and-often}
在開始產生任何效果之前先拒絕無效輸入，接著將驗證過的數值傳遞給操作，而不是稍後重新解析不同的資料。

### 使用明確的嚴格載入器 {#2-use-strict-mode}
針對 0.13.0，當略過檔案必須視為嚴重失敗時，請使用上方的函式庫檢查。目前沒有對應的 CLI `config validate --strict` 選項。

### 保持檢查可重現 {#3-automate-validation}
釘選工具鏈與相依套件。將可重複使用的驗收結果繫結至實際的組態與產物識別碼，而非僅依賴時間戳記。

### 說明每項規則 {#4-document-validation-rules}
在所屬任務或 API 旁說明失敗原因與修正方式。切勿將任意 `vars.validation` 資料宣告為可執行原則。

### 區分靜態與即時檢查 {#5-progressive-validation}
在準備階段執行靜態檢查。在相依於目標狀態的操作即將執行前才檢查變動的目標狀態，同時避免重複執行未變更的建置或測試。

## 疑難排解 {#troubleshooting}

### 定位失敗原因 {#validation-failures}

首先確認已安裝的版本、所選檔案與啟用中的設定檔。將失敗縮減至所屬層級：YAML 載入、組態驗證、目標解析，最後才是操作執行。預覽並不會執行操作，因此無法證明其執行期結果。請避免將密鑰納入診斷附件中。

### 修正所屬輸入 {#common-solutions}
修正所選文件、目標或參數。切勿透過重試變更來測試組態錯誤是否消失，也不要抑制載入警告。

## 套用結果 {#next-steps}
僅在必要輸入與目標觀察皆已確立時才繼續執行。針對結果不明的操作保留明確的復原決策；驗證成功無法將未確認的部署轉變為已知的失敗。

## 另請參閱 {#see-also}

- [組態來源與欄位](../config-file.md)
- [CLI 組態命令](../../commands/built-in/config.md)
- [任務及其執行限制](../tasks/overview.md)
- [環境數值](../variables/environment.md)
- [組態疑難排解](./troubleshooting.md)
