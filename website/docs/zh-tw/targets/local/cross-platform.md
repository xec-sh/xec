---
title: "Windows 與跨平台指令碼"
description: "哪些行為在所有作業系統上完全一致、哪些無法一致，以及如何撰寫能兼顧兩者的命令"
slug: "/zh-tw/docs/targets/local/cross-platform"
locale: "zh-tw"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows 與跨平台指令碼 {#windows-and-cross-platform-scripts}

Xec 可在 Linux、macOS 與 Windows 上執行，其單元測試套件也會在 CI 的 Windows 環境中執行。本頁說明平台之間哪些行為獲得保證、哪些無法保證的界線。

簡短版本：**Xec 會標準化命令結果、引號跳脫與生命週期，而 shell 語法則依所選定的 shell 而定。** 將命令視為「程式加上參數」的指令碼具有可攜性；直接撰寫 shell 語法的指令碼，其可攜性就僅止於該語法本身。

## 在每個平台上都完全一致的行為 {#what-is-identical-on-every-platform}

以下屬於 Xec 本身的行為，不會因平台而異：

| | |
|---|---|
| **跳脫處理** | 不論插值包含什麼內容，都會作為剛好一個參數送達命令——並依即將解析它的 shell 來加上對應的引號。 |
| **路徑** | `cd`、`cwd` 與所有路徑選項都會透過 `path.resolve` 組合，因此在有磁碟機代號的平台上會保留磁碟機代號。 |
| **`glob`** | 在所有平台上一律回傳以 `/` 分隔的路徑，因此結果可直接比對或再次傳回給樣式。單一 `*` 永遠不會跨越目錄層級。 |
| **`lines()` 與逐行疊代** | 每一行以 `\n` 或 `\r\n` 結尾；換行符號本身永遠不會成為行內容的一部分。 |
| **逾時與 `.kill()`** | 會終止該行程及其啟動的所有子行程——在 POSIX 上是行程群組（process group），在 Windows 上則是 `taskkill /t`。 |
| **串流** | `stdout`、`stderr`、`buffer()` 與非同步疊代會傳遞完全相同的位元組。 |
| **結束代碼與 `ok`** | 被終止或執行失敗的行程絕不會被回報為成功。 |

## 由平台決定的行為 {#what-the-platform-decides}

### Shell {#the-shell}

在預設的 `shell: true` 下，命令在 POSIX 上透過 `/bin/sh` 執行，在 Windows 上則透過 `cmd.exe` 執行。跳脫機制也會隨之切換：值會以該 shell 的方言進行跳脫，因此保護方式永遠與實際的解析器相符。

若指定其他 shell，兩者也會跟著切換：

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec 不會在 Windows 上主動搜尋 bash。根據機器上剛好裝了什麼來自動選取 shell，會導致同一台機器在有人安裝 Git 前後行為不一致——因此預設值一律是平台原生的 shell，切換必須由您明確指定。

### Shell 如何解讀您的命令 {#what-the-shell-does-with-your-command}

這就是可攜性的邊界所在，再多跳脫處理也無法改變它：

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

權限位元（`chmod`）與 POSIX 訊號也屬於同一類。Windows 兩者皆無：`.kill('SIGKILL')` 會終止行程並回報一般的非零結束代碼，且沒有 `signal` 欄位，因為系統本身就沒有訊號可回報。

## 撰寫在兩種平台上都能運作的命令 {#writing-commands-that-work-on-both}

### 以參數傳遞值，而非作為 shell 文字 {#pass-values-as-arguments-not-as-shell-text}

這就是全部的訣竅。程式與其參數具備可攜性；shell 運算式則否。

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### 改用執行時期功能，而非 shell 內建命令 {#reach-for-the-runtime-instead-of-shell-built-ins}

任何您原本會用 `echo`、`cat`、`printf` 或 `test` 撰寫的動作，都有在各地行為完全一致的等價寫法，因為背後執行的就是同一個程式：

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

多數情況下，更好的答案是根本不需要呼叫外部命令：`node:fs`、`node:path` 以及[指令碼全域變數](../../scripting/basics/execution-context.md)早已涵蓋這些命令原本的用途。

### 或者明確指定您想要的 shell {#or-name-a-shell-and-mean-it}

當指令碼確實需要 POSIX 語法時，請明確說清楚：

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

在 Windows 上這需要系統已安裝 bash——例如 Git for Windows 或 WSL——若找不到則會明確失敗，這遠比暗中產生不同行為來得好。

## 遠端目標不等於本地端目標 {#remote-targets-are-not-local-ones}

SSH、Docker 或 Kubernetes 目標是在**遠端**主機上執行命令，因此重要的是遠端的 shell，而非您本地的 shell。從 Windows 執行 Xec 操作一台 Linux 伺服器時，套用的是 POSIX 語意，因為另一端就是 POSIX 環境。

## 延伸閱讀 {#see-also}

- [Shell 組態](./shell-config.md) — 選擇與停用 shell
- [範本字面值](../../core/execution-engine/template-literals.md) — 插值與跳脫的運作方式
- [可攜式指令碼](../../introduction/portable-scripts.md) — 了解 `$target` 與跨環境（而非跨作業系統）的可攜性
