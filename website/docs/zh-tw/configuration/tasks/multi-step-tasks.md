---
title: "多步驟任務"
description: "以可預期的順序、受限的平行度、明確的清理機制與失敗結果組合任務"
slug: "/zh-tw/docs/configuration/tasks/multi-step-tasks"
locale: "zh-tw"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# 多步驟任務 {#multi-step-tasks}

管線會協調屬於同一個操作的指令。它可以在失敗後停止已排入佇列的工作，並執行明確的清理。但它不提供永續交易、自動服務回復（rollback）或恰一次（exactly-once）傳遞保證。

以下修正後的執行合約適用於 **Xec 0.13.0**。已發布的 0.12.0 會遺失部分繼承的預設值，且在快速失敗（fail-fast）後可能會略過 `alwaysRun`；請參閱[版本邊界](./overview.md#version-boundary)。

## 基本多步驟結構 {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

步驟預設為循序執行。下一個指令只會在上一個指令完成後才啟動。`timeout` 套用於個別指令，而非整個管線的總時間。

## 步驟類型 {#step-types}

每個步驟必須從 `command`、`task` 或 `script` 中恰好選擇其中一項：

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

報告檔案是由專案自行管理的腳本。巢狀任務會繼承參數，然後再為缺少的值套用自身的預設值。缺少必要參數、發生循環依賴或巢狀超過十層任務都會明確失敗。腳本引數是透過 Xec 腳本內容傳遞的字串；巢狀任務接收的是參數，而非 `args`。

## 執行範圍 {#execution-scope}

外層任務的目標、環境變數、工作目錄與指令逾時會傳遞給步驟與巢狀任務。`step.target` 可為該步驟選取不同的目標；`step.env` 會覆寫任務環境變數，且呼叫端環境變數擁有最高優先權。步驟本身不定義自己的 `workdir` 或 `timeout`。繼承的呼叫端選項也會優先於巢狀任務的預設值。當需要獨立的執行範圍時，請使用單獨的頂層任務或明確的 TypeScript 執行控點。

`step.targets` 支援受限的指令扇出（fan-out）。它不能與單一目標、腳本／巢狀任務步驟或物件形式的復原處理常式同時使用。當復原動作取決於哪一台機器失敗時，請改為組合個別的單目標任務。

## 條件執行 {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

條件可以是布林值、數字或運算式字串；數字零代表 false。結果為 false 的條件會記錄為已略過（skipped）的步驟。格式錯誤的運算式或未解析的值屬於錯誤，而非成功的略過。條件使用的是組態運算式求值器；它們不會執行任意 JavaScript 或 Shell 指令。

## 登錄輸出 {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` 會將去除頭尾空白的 stdout 存入 `vars`，供後續的循序步驟使用。它不是 JSON 解析器，也不是永續產物（artifact）。空的輸出也可被登錄。失敗或略過的步驟不會提供新的值。即使儲存的文字包含 `${cmd:...}`，它仍會保持純資料形式。平行步驟無法登錄相依的輸出。

## 失敗與清理 {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

專案必須自行提供 `report` 與 `fixture:release`。清理動作必須僅處理此操作所擁有的資源，且在設定未完成時也必須能安全執行。

| 設定 | 效果 |
| --- | --- |
| `failFast: true`（預設） | 在發生未處理的失敗後停止啟動一般步驟 |
| `failFast: false` | 繼續執行一般步驟，同時保留失敗狀態 |
| `onFailure: continue` 或 `ignore` | 明確接受此失敗步驟以利管線繼續並回報彙總成功；該步驟在結果中仍維持失敗狀態 |
| `onFailure: abort` | 即使已停用快速失敗，仍停止已排入佇列的一般步驟 |
| `onSuccess: abort` | 在此成功步驟之後結束一般工作 |
| `alwaysRun: true` | 即使一般工作已停止，仍執行此步驟 |

錯誤處理常式無法將條件求值錯誤接受為成功的條件。清理失敗同樣會導致管線失敗。結果會依原始碼順序保留，並帶有穩定的索引與略過原因，因此重複的顯示名稱不會影響失敗分類。

## 重試與復原 {#retry-and-recovery}

物件形式的 `onFailure` 可為**單一目標上的單一指令**指定 `retry` 與 `delay`。只有已確認的非零指令結束代碼才會重試。逾時、已取消的傳輸或未知結果不會盲目重試。任務作者仍須確保重複執行已完成但失敗的指令是安全的。

當重試次數耗盡後，`onFailure.command` 或 `onFailure.task` 可執行明確的復原動作。請擇一使用。其結果會單獨記錄為 `recovery`；即使清理成功，也不會將原本失敗的動作轉換為成功。若復原也失敗，兩個錯誤都會一併保留。

進行部署時，請在決定重試前先檢查實際的操作狀態。若需要完整的狀態／回復合約，請使用 [Pipeline API](../../ops/pipeline.md) 或系統原生的部署擁有者；單靠 YAML 排程無法提供該合約。

## 平行執行 {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

請僅將此功能用於彼此獨立的操作。預設的平行上限為 8。快速失敗會停止已排入佇列的步驟，但會等待已啟動的步驟完成。`alwaysRun` 步驟會在所有已啟動的一般工作結束後形成一個有序的清理階段，避免清理與仍在執行的工作程序發生競態條件。

處理程序內（in-process）腳本無法在平行管線中執行，包含透過巢狀任務執行亦同。它們對處理程序／全域狀態的影響無法透過 Promise 隔離。請為隔離的程式處理程序使用指令步驟，或由 TypeScript 程式明確管理自身的平行度。

## 另請參閱 {#see-also}

- [任務合約與發布邊界](./overview.md)
- [指令與腳本任務](./simple-tasks.md)
- [參數與組態](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
