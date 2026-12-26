---
sidebar_position: 6
title: "安全的 Sudo 密碼處理"
description: "SSH 配接器如何傳遞 sudo 密碼，以及每種方法的真實安全性屬性"
slug: "/zh-tw/docs/targets/ssh/sudo-security"
locale: "zh-tw"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# 安全的 Sudo 密碼處理 {#secure-sudo-password-handling}

## 概觀 {#overview}

在 SSH 命令上設定 `sudo` 會將*整個*命令包裝在 `sudo`（或 `sudo -u <user>`）中——請勿在命令字串中自行撰寫 `sudo`，也不要將命令作為額外引數傳給 `$.ssh()`：目標物件是 `$.ssh()` 唯一接收的引數，而命令則來自標籤樣板（tagged template）。

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` 只能在初始的 `$.ssh({...})` 呼叫中設定（物件形式）——目前沒有類似 `.env()` 或 `.timeout()` 的 `.sudo(...)` 鏈式方法可以在事後加上，而字串簡寫（`$.ssh('user@host')`）也沒有位置可放置它。

## 密碼傳遞方法 {#password-methods}

`sudo.passwordMethod` 決定密碼如何傳送到遠端主機上的 `sudo`。以下為依據 `packages/core/src/adapters/ssh/index.ts` 驗證的實際行為：

### `'secure'`（建議使用） {#secure-recommended}

透過 heredoc 在**遠端**主機的 `/tmp/.xec-askpass-<random>` 寫入一次性 askpass 腳本，將其權限設為 `chmod 700`，透過 `SUDO_ASKPASS=<path> sudo -A` 執行命令，接著移除該腳本並保留命令的真實結束代碼——所有步驟都在單次來回（round trip）中完成。密碼絕不會出現在遠端主機的 `ps`／行程清單輸出中。

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'`（設定密碼時的預設值） {#stdin-default-when-a-password-is-set}

使用 `printf` 將密碼透過管線傳給 `sudo -S`：`printf '%s\n' <password> | sudo -S sh -c '<command>'`。配接器會記錄一則 `console.warn`，建議改用 `'secure'`。此方法會將密碼內嵌在遠端殼層命令中。密碼傳遞請優先選用 `secure`。

### `'echo'` {#echo}

在目前的實作中，此選項會執行與 `'stdin'` 完全相同的 `printf ... | sudo -S` 路徑——兩者在行為上沒有任何差異。它僅為了向下相容而作為可接受的值保留；請優先使用 `'stdin'`，或更好的 `'secure'`。

### `'askpass'` {#askpass}

使用與 `'secure'` 相同的私有隨機 askpass 腳本與清理路徑。

### 未設定 `password` {#no-password-set}

如果 `sudo.enabled` 為 `true` 但未提供 `password`，命令會以純粹的 `sudo sh -c '<command>'` 執行，完全不會進行密碼傳遞。這只有在該帳號於目標主機上擁有 `NOPASSWD` sudo 權限時才會成功，因為 SSH exec 通道上沒有供 `sudo` 提示輸入的互動式終端機。

## 以特定使用者身分執行 {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

會產生 `sudo -u postgres sh -c '<command>'`。使用者名稱在送到遠端命令列之前，會先以 `[A-Za-z0-9._][A-Za-z0-9._-]*`（最多 32 個字元）進行驗證——像 `root; rm -rf /` 這樣的值會直接被拒絕，而不會被加上引號後默默失敗。

## 為所有命令設定預設值 {#setting-a-default-for-every-command}

為了避免在每次呼叫時重複指定 `sudo`，可以在配接器層級一次設定完成，而不必逐一於命令設定：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

在此配接器組態層級中，欄位名稱為 `method`（而非 `passwordMethod`），並且額外接受 `'secure-askpass'` 作為 `'secure'` 的別名——兩者走的是上述相同的程式碼路徑。單次命令的 `sudo.passwordMethod` 型別則僅公開 `'secure'` 等設定。

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler`（位於 `packages/core/src/adapters/ssh/secure-password.ts`）是一個通用的記憶體內憑證持有類別：它會使用 AES-256-GCM 加密您提供的值、可寫入*本機* askpass 腳本，並在呼叫 `dispose()` 時將緩衝區歸零。它**並不是**用來建構上述 `'secure'` SSH sudo 方法所需遠端 askpass 腳本的元件——該方法會直接透過殼層 heredoc 在遠端主機上建立腳本。`sudo.secureHandler` 為了未來相容性接受 `SecurePasswordHandler` 執行個體，但目前提供該執行個體對 SSH sudo 行為沒有任何影響。

其實際可用的 API 如下：

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

另外還提供靜態方法 `SecurePasswordHandler.maskPassword(command, password)`（用於在寫入日誌前從字串中清除密碼），以及靜態輔助方法 `generatePassword(length?)` / `validatePassword(password)`。目前沒有 `getPassword(service)`、`promptPassword()` 或鑰匙圈（keychain）整合——它不會從互動式工作階段讀取或提示輸入。

## 安全性考量 {#security-considerations}

1. 行程清單暴露風險：`'stdin'`/`'echo'` 在管線執行期間會短暫將密碼暴露給任何能讀取遠端行程表的使用者或程式；`'secure'` 則不會。
2. 殼層歷史記錄：上述任何方法都不會將密碼寫入遠端殼層的歷史記錄檔案，因為密碼是透過管線傳送或從腳本讀取，而非作為命令引數輸入。
3. 清理機制：`'secure'` 會無條件移除其暫存腳本，包含受包裝命令執行失敗的情況。
4. 在完全自動化的情境中，請優先使用 SSH 金鑰搭配 `NOPASSWD` sudoers 設定，而不是傳遞 sudo 密碼。

## 疑難排解 {#troubleshooting}

- **「sudo: no askpass program specified」** — 請確認遠端帳號能夠建立並執行其私有的暫存 askpass 腳本。
- **命令看似成功但實際上什麼都沒做** — 請檢查命令本身是否已經以 `sudo` 開頭；包裝一個已經有 `sudo` 前綴的命令會執行 `sudo sh -c 'sudo …'`，這通常仍能運作但並非預期行為，且會觸發雙重密碼提示路徑。
- **透過互動式 `ssh` 可正常運作，但透過 Xec 失敗** — 這裡的 sudo 命令是在非互動式 exec 通道上執行；任何依賴 TTY 的情況（互動式密碼提示、要求 TTY 的 `sudo` 原則）都需要使用 `passwordMethod: 'secure'` 或 `NOPASSWD` 設定，而不能只靠純文字密碼。

## 另請參閱 {#see-also}

- [SSH 概觀](./overview.md) - 脈絡中的 `sudo` 欄位說明
- [身分驗證](./authentication.md) - 連線層級憑證（與 sudo 密碼屬於不同層面的關注點）
- [連線組態](./connection-config.md) - 透過 `configure()` 設定配接器全域組態
