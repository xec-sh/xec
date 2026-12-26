---
sidebar_position: 2
title: "Shell 組態"
description: "本機執行的 Shell 選擇、引號處理與跨平台指令跳脫"
slug: "/zh-tw/docs/targets/local/shell-config"
locale: "zh-tw"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Shell 組態 {#shell-configuration}

`shell` 選項控制指令是否透過 Shell 執行，以及使用哪一個 Shell。每個插入 `` $`...` `` 樣板中的值都會自動針對該 Shell 進行引號跳脫。

## `shell` 選項 {#the-shell-option}

`shell` 的型別為 `boolean | string`：

- **`true`（預設值）** — 交由 Node 內建的 Shell 處理機制：在 POSIX 上為 `/bin/sh -c "command"`，在 Windows 上為 `cmd.exe`。未設定 `shell` 時即採用此行為。
- **字串** — 單一可執行檔的路徑或純名稱，以 `<shell> -c "command"` 的方式呼叫。它必須僅包含可執行檔本身：`'/bin/bash -i'` 並非有效路徑，啟動時會因 `ENOENT` 而失敗——目前沒有獨立欄位可傳入額外旗標。
- **`false`** — 不使用 Shell。`command` 會作為 `argv[0]` 搭配 `args` 作為其引數直接執行；管線（pipes）、重新導向與 `$VAR` 展開皆無法使用。

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` 同時存在於 `$`（會保留在回傳的引擎執行個體上）以及單一待執行的指令上——`` $`cmd`.shell('/bin/zsh') ``，並於啟動前套用。

字串形式的 Shell 一律以 `-c` 呼叫，因此適用於接受該旗標來執行指令字串的 Shell——`bash`、`zsh`、`sh`、`dash` 與 `fish` 皆支援。在 Windows 上，請維持 `cmd.exe` 為預設值（`shell: true`）：明確設定 `shell: 'cmd.exe'` 仍會以 `-c` 呼叫，但 `cmd.exe` 並不認識 `-c`——它需要 `/c`，因此無法以此方式透過字串指定 `cmd.exe`。

## 設定目標的 Shell {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

系統沒有 `shellArgs` 欄位——`shell` 就是全部設定，且它只接受一個確切的可執行檔路徑。

## 啟動檔案 {#startup-files}

字串 Shell 會透過 `-c` 以非互動模式執行，因此不會自動載入互動式／登入啟動檔案：

| Shell | 由 `-c` 載入的檔案 |
|-------|------------------|
| bash  | `$BASH_ENV`（若有設定）— 不載入 `.bashrc` 或 `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — 不載入 `.zshrc` |
| sh    | 無 |

若需要其他啟動設定，請明確載入：

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## 引號與跳脫處理 {#quoting-and-escaping}

插入 `` $`...` `` 樣板中的值會依據將執行該指令的 Shell 進行引號處理。語法方言（`'posix'`、`'cmd'` 或 `'powershell'`）是根據目前設定的 `.shell(...)` 來決定，而非根據主機作業系統：

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

引號處理僅能防止*值*注入（value injection），無法阻止*選項*注入（option injection）——在任何方言中，值為 `-rf` 都是一個格式正確的引數。若值可能受攻擊者控制並被讀取為旗標，請在呼叫處明確加上 `--` 分隔符號。

若您是自行組裝指令字串——例如用於 `$.exec()`、產生的腳本或日誌行——而非透過自動跳脫樣板，請使用下列函式來跳脫值：

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## 可攜性 {#portability}

`sh` 僅限於 POSIX 環境——不支援陣列、`[[ ]]` 或大括號展開（brace expansion）：

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

上述語法皆無法在 Windows 上使用，Windows 的預設 Shell 為 `cmd.exe`——它支援 `[`。有關哪些語法能跨作業系統運作、哪些不行，請參閱 [Windows 與跨平台腳本](./cross-platform.md)。

## 相關文件 {#related-documentation}

- [本機目標概觀](./overview.md) - 本機目標基礎知識
- [Windows 與跨平台腳本](./cross-platform.md) - 在每個作業系統上行為一致的功能
- [疑難排解](./troubleshooting.md) - 常見的 Shell 問題
