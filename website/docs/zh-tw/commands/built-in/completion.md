---
title: "completion"
description: "輸出 Shell 自動補全腳本"
slug: "/zh-tw/docs/commands/built-in/completion"
locale: "zh-tw"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Tab 自動補全功能，包含只有您的專案才知道的名稱。

## 語法概要 {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## 說明 {#description}

靜態的子指令清單是補全功能中較簡單且實用性較低的一半——十二個指令名稱任何人一週內就能記住。操作人員真正記不住的，是 `xec on hosts.<tab>` 中的主機名稱，它存在於組態檔案中，會隨著編輯而改變，且任何預先產生的腳本都無法預先包含這些內容。

因此產生的腳本非常輕量：每次按下 Tab 時，它都會向 `xec completion --complete` 詢問候選項目。這意味著每次補全需要啟動一個處理程序，這也是所有現代 CLI 所採用的權衡方案——畢竟在安裝時寫死的清單，在您新增第一台主機時就會過時。

## 安裝 {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## 補全項目 {#what-it-completes}

| 在輸入以下內容後 | 候選項目 |
|---|---|
| `xec ` | 指令名稱 |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | 已設定的目標與 `local` |
| `xec run ` | 已設定的任務 |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

在專案外部，或組態檔案無法解析時，自動補全不會提供任何項目，而不會回報錯誤：按下 Tab 卻在命令列印出堆疊追蹤（stack trace），比什麼都不做還要糟糕。

## 相關指令 {#related-commands}

- [config](config.md) - 補全目標與任務名稱的來源
