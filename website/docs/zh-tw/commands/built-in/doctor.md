---
title: "doctor 指令"
description: "檢查 xec 執行的環境狀態"
slug: "/zh-tw/docs/commands/built-in/doctor"
locale: "zh-tw"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor 指令 {#doctor}

回報 `xec` 即將執行的機器與專案狀態。

## 語法概要 {#synopsis}

```bash
xec doctor [options]
```

## 說明 {#description}

此指令所回報的每一項問題，過去都曾在他處引發令人困惑的失敗：未啟動的 Docker 常駐程式、過舊而無法支援 `.ts` 任務型別剝除（type stripping）的 Node 版本、沒有專案的目錄，或是即將被外層版本庫提交的密鑰儲存區。這些狀況都會在實際使用時於最先觸及的操作上拋出錯誤——例如逾時、生成（spawn）失敗，或距離真正原因很遠的剖析錯誤。

直接詢問比從堆疊追蹤往回推斷更省事。對於無法直接檢視機器的代理（agent）而言，這也是在決定如何執行工作前，唯一能確認可用資源的方式。

## 選項 {#options}

- `--deep` - 同時連線 Docker 常駐程式並讀取目前的 Kubernetes 情境。預設省略此選項，因為錯誤的組態可能導致這兩者卡住，而尋找執行檔並查詢其版本則不會。
- `-o, --output <format>` - `text`（預設）、`json`、`yaml`、`csv`

## 範例 {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## 輸出格式 {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

每項檢查都帶有一個**穩定識別碼**——例如 `runtime.node`、`tool.docker`、`project`、`secrets`——腳本應以此進行比對。顯示名稱是給人閱讀的，日後可能會調整措辭。

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

報告本身才是查詢結果，因此會輸出至 stdout；結尾的統計摘要則會與其餘敘述一同輸出至 stderr。

這裡不會列出任何密鑰名稱或印出密鑰內容。必須先遮罩才能貼進問題回報的診斷資訊，稱不上是合格的診斷資訊。

## 結束代碼 {#exit-codes}

- `0` - 沒有任何檢查失敗。警告不會導致失敗：警告代表缺乏某項並非總是必要的項目，因此缺少 `kubectl` 不會在沒有叢集的機器上阻擋 `xec doctor && ./deploy.sh` 執行。
- `1` - 至少有一項檢查失敗。

## 相關指令 {#related-commands}

- [new](new.md) - 建立 `doctor` 回報為缺少的專案
- [secrets](secrets.md) - `doctor` 會檢查此儲存區是否已排除於 Git 之外
