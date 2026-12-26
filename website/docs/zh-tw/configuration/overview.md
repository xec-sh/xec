---
title: "組態概觀"
description: "選擇應放入組態、腳本與原生專案命令的內容"
slug: "/zh-tw/docs/configuration/overview"
locale: "zh-tw"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# 組態概觀 {#configuration-overview}

使用 `.xec/config.yaml` 來命名執行目標、組合可重複使用的任務並選擇環境專屬數值。將帶有分支邏輯的應用程式邏輯保留在 TypeScript 腳本中。當操作需要經過驗證的選項、自動產生的說明文字與清晰的操作介面時，請為其建立專屬的原生專案命令。

組態描述要執行的命令。它不會持續協調基礎設施、自動推導回滾程序，或證明遠端部署已完成。部署工作流程必須自行定義這些操作並驗證其結果。由 Omnitron 管理的應用程式，其生命週期由 Omnitron 負責管理。

## 從單一可執行任務開始 {#quick-start-example}

在包含[已釘選 CLI](../introduction/installation.md) 的專案中建立 `.xec/config.yaml`：

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

前兩個任務是獨立操作。`check` 會依序組合它們；除非任務明確宣告其他原則，否則任一失敗都會中斷執行序列。其中的訊息是處理序資料，而非 shell 程式碼片段。

## 選擇各關注點的擁有者 {#key-concepts}

| 關注點 | 組態或 API |
| --- | --- |
| 命令執行的位置 | `targets` 與任務的 `target` |
| 重複的命令或依序步驟 | `tasks` |
| 任務共用的數值 | `vars` |
| 具名的環境覆寫 | `profiles` |
| 憑證 | 已實作的密鑰提供者與密鑰參考 |
| 現有 CLI 命令的預設值 | `commands.<canonical-name>` |
| 分支邏輯、具型別資料、自訂復原機制 | `.xec/scripts/*.ts` 與 Core/Ops API |
| 專案專屬的操作人員介面 | `.xec/commands/*.ts` 或 `.js` |

腳本會在本機執行；其 `$` 呼叫會選擇本機或遠端執行引擎。載入腳本並不等同於將整個 JavaScript 執行期環境上傳至目標。Xec 可以呼叫 Turbo 以利用現有的套件相依圖與建置快取；YAML 任務不會取代 Turbo 的套件相依圖。

## 組態階層 {#configuration-hierarchy}

管理員會依優先順序從低到高合併以下來源：

1. 共用的內建基準（baseline）。
2. 全域 `~/.xec/config.yaml`，或 `$XEC_HOME_DIR/config.yaml`。
3. 自動探索到的專案檔案，或透過受支援 `--config` 選項明確選擇的檔案。
4. 由 `XEC_CONFIG` 指定的額外檔案。
5. 基於路徑的 `XEC_*` 環境變數覆寫。
6. 所選的設定檔（profile），包含其繼承的數值。

物件會遞迴合併；陣列則會直接替換。任務參數是針對單次呼叫提供，並擁有專屬的 `${params.name}` 命名空間，它們不屬於第七層組態。

環境覆寫中的每個底線都會分隔一段路徑：
`XEC_VARS_APP_NAME=service` 會設定 `vars.app.name`，而非 `vars.app_name`。來自此來源的數值皆為字串。由於設定檔的優先權高於此環境層級，因此設定檔可以再次覆寫該數值。

## 組織專案結構 {#file-structure}

:::filetree{title="專案自動化"}
- `.xec/`
  - `config.yaml` — 目標、任務與可重複使用的數值
  - `profiles/`
    - `staging.yaml` — 選用的獨立設定檔
  - `scripts/`
    - `check.ts` — 具型別的編排腳本
  - `commands/`
    - `deploy.ts` — 原生命令註冊與實作
- `package.json` — 已釘選的 Xec 相依套件與常用任務別名
- `pnpm-lock.yaml` — 確切的相依套件解析版本
:::

請將組態與鎖定檔案納入版控。將憑證存放在密鑰提供者或處理序環境中，切勿放在範例、任務引數或原始碼控制中。

## 執行前驗證 {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

驗證可偵測組態與任務定義錯誤。它不會連線至每個宣告的主機、驗證遠端權限或執行每個腳本。成功的結構描述檢查屬於準備階段的證據，而非部署憑證。

`${cmd:...}` 會在載入組態時執行程式碼，因此需要信任經審閱的確切檔案。當觀察作業可能較慢、失敗或產生副作用時，建議使用常值（literal）組態搭配明確的任務。

:::note 版本範圍
這些指南適用於 Xec 0.13.0。命令預設值使用已註冊的 CLI 結構描述，`doctor` 會驗證建議的變更，而鷹架（scaffolding）工具會產生受支援的任務與設定檔。關於尚存的載入器限制與明確的嚴格檢查，請參閱[組態驗證](./advanced/validation.md)。
:::

## 另請參閱 {#see-also}

- [組態檔案參考](./config-file.md)
- [目標](./targets/overview.md)
- [任務](./tasks/simple-tasks.md)
- [設定檔](./profiles/overview.md)
- [原生專案命令](../commands/custom/creating-commands.md)
