---
title: "watch 監看命令"
description: "監看指定範圍目錄並在偵測到變更時執行命令、任務或指令碼"
slug: "/zh-tw/docs/commands/built-in/watch"
locale: "zh-tw"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

在本機、SSH、Docker 或 Kubernetes 目標上監看檔案，並在觀察到變更時執行動作。當產生的檔案與相依套件與作業無關時，請指定較小的原始碼目錄，而非整個工作目錄樹。

## 語法摘要 {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## 引數 {#arguments}

- `<target>`：`local`、`hosts.name`、`containers.name` 或 `pods.name`。
- `[paths...]`：要監看的目錄；預設為目前目錄。

## 選項 {#options}

| 選項 | 說明 |
| --- | --- |
| `--command <command>` | 在所選目標上執行殼層命令。 |
| `--task <task>` | 執行已組態的 Xec 任務。 |
| `--script <script>` | 透過 Xec 執行 JavaScript 或 TypeScript 指令碼。 |
| `--pattern <pattern>` | 包含的檔名（basename）模式；可重複指定。 |
| `--exclude <pattern>` | 排除的路徑；語意依目標類型而異，詳見下文。 |
| `-d, --debounce <ms>` | 變更突波結束後延遲執行動作的時間；預設為 `300`。 |
| `--initial` | 監看器就緒後立即執行一次。 |
| `--poll` | 對 **local** 目標使用檔案系統輪詢。 |
| `--interval <ms>` | 本機輪詢間隔或遠端備援檢查間隔；預設為 `1000`。 |
| `-p, --profile <profile>` | 選取組態設定檔（profile）。 |
| `-i, --interactive` | 透過提示選取目標、路徑與動作。 |
| `-c, --config <path>` | 選取組態檔案。 |
| `--dry-run` | 印出所選目標、路徑與動作而不實際啟動監看。 |
| `--quiet`, `--verbose` | 控制診斷輸出。 |

請提供單一動作：`--command`、`--task` 或 `--script`。

## 範例 {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## 模式語法 {#pattern-syntax}

`--pattern` 比對的是**檔案名稱（basename）**，而非完整的相對路徑。請使用簡單的 `*` 與 `?` 模式，例如 `*.ts` 或 `config?.json`。若要指定多種檔案類型，請重複使用此選項。大括號展開（brace expansion）與遞迴路徑 glob 並非受支援的比對契約。

在現行原始碼中，檔名模式裡除了 `*` 和 `?` 之外，所有標點符號都會按字面比對。例如，`*.ts` 會比對到 `report.ts`，但會略過 `reports`。

像 `src/**/*.ts` 這樣的本機位置路徑會選取 `src` 作為監看根目錄，並遞迴比對其最後的 basename 區段。建議改用明確的根目錄搭配 `--pattern '*.ts'`，這也能讓掃描範圍更清楚。

## 排除模式 {#exclude-patterns}

對於本機監看，排除項目為字面上的路徑片段。請使用 `node_modules`、`.git`、`dist` 或 `.test.`；`**/*.test.*` 並非本機排除 glob。

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

在遠端目標上，排除項目會傳遞給 `inotifywait --exclude`，其比對器為正規表示式。以 `stat` 為基礎的遠端備援模式不提供個別檔案的排除事件。

## 動作類型 {#action-types}

命令會在所選目標上執行。指令碼會使用 Xec 的指令碼載入器，並在其執行環境中提供所選目標與執行引擎。任務則使用專案中組態的任務定義。若動作失敗，系統會回報錯誤並繼續監看。

## 去抖動（Debouncing） {#debouncing}

在靜默間隔內的多次變更會合併為單一排程動作。較長的間隔可在同時儲存多個檔案時減少重複工作：

```bash
xec watch local src --task build --debounce 1000
```

去抖動並非建置排程器：當先前的動作仍在執行時，後續的變更仍可能啟動新的動作。必須序列化或協調建置順序的工作流程，應透過 [Ops 工作流程 API](../../ops/workflow.md) 來管理該原則。

## 輪詢與原生監看器比較 {#polling-vs-native-watchers}

原生本機監看使用 Node 的 `fs.watch`，並仰賴作業系統的通知機制。若所在檔案系統的通知不可靠，請選用 `--poll`。輪詢會依指定間隔掃描所選根目錄，並觀察檔案識別、大小與修改中繼資料；即使寫入器保留了修改時間，它仍可偵測到原子替換（atomic replacement）。

輪詢所消耗的檔案系統工作量與所選檔案數量成正比，且無法觀察在兩次掃描之間建立並隨即刪除的變更。兩種模式皆非持久性的事件日誌。

## 遠端監看實作細節 {#remote-watching-implementation}

SSH、Docker 與 Kubernetes 目標會透過各自目標的命令執行機制來執行 `inotifywait`。當該工具無法使用時，遠端殼層會退回為比較最大檔案修改時間的機制。`--interval` 會四捨五入為整數秒，最小值為一秒。支援 GNU 與 BSD 的 `stat`。

此備援機制回報的是目錄層級的變更，而非無遺漏的檔案新增與刪除序列；未改變最大修改時間的變更可能不會被偵測到。`--poll` 會選用本機 FileWatcher 後端，而不會強制變更遠端傳輸方式。當遠端監看程序或連線失敗時，不保證會自動重新連線。

## 錯誤處理 {#error-handling}

本機監看器僅在所有根目錄都成功納管後才會進入就緒狀態。缺少或無法讀取的根目錄會在顯示就緒訊息或執行初始動作前就失敗。後續的監看器錯誤或非預期關閉會使前景命令失敗並釋放其監看資源。動作執行失敗屬於獨立事件：系統會記錄該失敗並持續監看。

## 訊號處理 {#signal-handling}

第一次收到 `SIGINT` 或 `SIGTERM` 時，會取消命令並等待其所屬的動作與監看器清理完成。Xec 會回報清理所花費的時間。第二次終止訊號會明確強制離開，這可能會導致清理未完成。系統未提供 `SIGUSR1` 組態重新載入處理常式。

## 結束代碼 {#exit-codes}

收到 `SIGINT` 後結束狀態碼為 `130`，收到 `SIGTERM` 後為 `143`。成功的試執行（dry run）會回傳 `0`；監看器設定或執行階段錯誤則採用共用的 [CLI 結束代碼](../cli-reference.md#exit-codes)，包含路徑不存在時的 `10` 與權限遭拒時的 `11`。

## 組態設定 {#configuration}

命令預設值應放在 `.xec/config.yaml` 的 `commands.watch` 底下：

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## 程式化監看 {#programmatic-watching}

共用監看器可從 `@xec-sh/loader/watch` 取得。其預設值與 CLI 不同：去抖動為 `200` 毫秒、僅限指令碼副檔名，且預設排除 `node_modules`、`.git`、`dist`、`coverage` 與 `.turbo`。設定 `extensions: []` 可觀察所有檔案類型。`ignore` 包含字面上的路徑片段。

在現行原始碼中，原生監看器和輪詢監看器都會以各自選取的根目錄為基準，將相對路徑與這些片段比對。例如，明確指定 `dist/src` 為監看根目錄時，預設篩選規則會將 `dist/src/index.ts` 納入監看範圍，同時仍會排除 `dist/src/dist/generated.ts`。

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

請在呼叫 `start()` 前附加監聽器。`ready` 表示所有選取的根目錄皆已開始監看；`error` 會關閉監看器，而 `close` 則回報該生命週期邊界。事件物件包含絕對路徑 `path` 以及相對於監看根目錄的 `relativePath`。`persistent` 預設為 `true`；僅在不應讓背景監看器阻止程序結束時才設為 `false`。`close()` 具冪等性（idempotent）。對已啟動的監看器再次呼叫啟動不會建立重複訂閱；已關閉的監看器無法重新啟動。

呼叫端需自行負責任何初始建置。監看器不會合成初始檔案變更，也不會將非同步事件處理常式序列化。

## 相關命令 {#related-commands}

- [run](run.md)：執行指令碼與任務。
- [on](on.md)：在 SSH 主機上執行命令。
- [in](in.md)：在容器或 Pod 中執行命令。
- [logs](logs.md)：檢視目標日誌。
