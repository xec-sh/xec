---
title: "SSH 信任與密碼學"
description: "了解主機驗證、原生演算法、有界限的金鑰解碼，以及本機清理的限制。"
slug: "/zh-tw/docs/ssh/security"
locale: "zh-tw"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# SSH 信任與密碼學 {#ssh-trust-and-cryptography}

SSH 加密只有在伺服器金鑰經過受信任來源的驗證時，才能真正驗證伺服器身分。用戶端預設採用嚴格（strict）主機驗證；連線到未知伺服器會產生錯誤。

本頁說明已發佈的 0.13.0 實作內容。這是一份技術合約與審查指南，而非獨立安全性認證的聲明。

## 主機信任 {#host-trust}

| 原則 | 行為 |
| --- | --- |
| `strict`（預設） | 需要既有的相符受信任金鑰 |
| `accept-new` | 記錄先前未知的金鑰；拒絕已變更或已撤銷的金鑰 |
| `off` | 明確停用主機驗證 |
| `expectedHostFingerprint` | 需要獨立驗證過的 SHA256 指紋釘選（pin） |
| `hostVerifier` | 將決定委派給明確的 boolean/Promise 驗證函式 |

指紋釘選與自訂驗證函式無法同時併用。兩者任一都會取代該連線的 `known_hosts` 判斷；它也不會另外查詢該檔案以檢查撤銷狀態。自訂驗證函式必須確實傳回 `true` 才會接受金鑰。請將 `accept-new` 視為首次使用即信任（trust on first use），而非獨立驗證。無論是成功連線或 `SSHClient.probeHostKey`，都無法證明所觀測到指紋的真實性。`off` 僅適用於刻意不進行驗證的拋棄式測試裝置（fixture）。

預設信任檔案為 `~/.ssh/known_hosts`；設定 `knownHostsPath` 可使用應用程式自行管理的檔案。系統支援純文字與雜湊形式的 OpenSSH 主機項目、主機名稱模式、否定項目與 `@revoked` 項目。撤銷項目的優先權高於其他相符的允許項目。DNS 主機名稱在比對時不區分大小寫。主機憑證與 `@cert-authority` 不會被隱含信任。

每次驗證都會讀取目前的檔案。連線集區會在核發新的租借之前重新驗證連線。變更信任狀態不會從遠端終止既有操作；應用程式必須自行決定如何淘汰已經處於作用中狀態的工作階段。

### 首次使用寫入 {#first-use-writes}

`accept-new` 寫入端會擁有 `<knownHostsPath>.xec-lock`、重新讀取信任檔案、附加其決定並同步檔案至磁碟。當該更新處於進行中或未解決狀態時，其他驗證程式會拒絕信任。遺失寫入、同步或關閉結果時會保留該鎖定並回報 `EHOSTKEYSTORE`；不會依據 TTL 或 PID 啟發式規則強行竊取鎖定。

請保留未解決的檔案與鎖定作為證據。安全的復原途徑是另外準備一個包含獨立驗證金鑰的信任檔案，然後透過 `knownHostsPath` 明確選取它。若要重複使用原始檔案，必須先確認其寫入端已經停止，並先協調該不確定的項目，之後才能釋放該確切鎖定。函式庫不提供自動解鎖或協調 API。若其他軟體也會寫入同一個檔案，必須另外協調；Xec 的鎖定並非全檔案系統層級的交易。

## 金鑰與簽章 {#keys-and-signing}

私密金鑰會經過實際解碼，不會僅因文字外觀類似 PEM 就被接受。PEM 非對稱金鑰的解析、簽章與驗證採用原生的 `KeyObject` 密碼學。公開輸入支援未加密 PEM、OpenSSH 私密金鑰容器、OpenSSH 公開金鑰行以及二進位 SSH 公開金鑰 blob；任意 DER 輸入並非受支援的金鑰格式。OpenSSH 容器具有欄位長度上限且僅包含一把私密金鑰；其公開與私密部分必須一致。

已加密的 PKCS8 與舊版已加密 PEM 會在進入原生金鑰解析之前即被拒絕：它們內嵌的 KDF 運算量無法由執行階段 API 設限。請改用符合下方限制的已加密 OpenSSH 容器，或使用負責管理金鑰解鎖的 SSH 代理程式（agent）。PEM 僅接受單一相符的公開／私密金鑰信封，且絕不會將密碼片語（passphrase）轉交給原生解析。重新標記已加密資料並不會啟用原生解密。相同原則適用於驗證、金鑰檔案與身分驗證，包含自訂身分驗證處理常式。

支援的金鑰為 Ed25519、2048–8192 位元的 RSA，以及 ECDSA P-256/P-384/P-521。金鑰輸入大小限制為 1 MiB。已加密的 OpenSSH 容器還會額外限制密碼片語、鹽值（salt）與 bcrypt 運算回合數：分別為 1024 位元組、16–64 位元組以及最多 64 回合。超出這些限制的金鑰會明確失敗。OpenSSH bcrypt 金鑰衍生採用自有且保留歸屬標示的實作，搭配原生 SHA512 與公開測試向量：原生執行階段密碼學並未公開該容器原語。不會載入任何外部密碼學套件或 JavaScript SHA 實作。

ECDSA 簽章與驗證使用原生的 IEEE-P1363 簽章格式。已解析金鑰的 `sign`/`verify` 方法使用固定寬度的 `r || s`：P-256、P-384 與 P-521 分別為 64、96 或 132 位元組。協定層會將其與標準 SSH 整數進行單次雙向轉換。代理程式回應會使用宣告的 SSH 線路格式（wire format）；用戶端不會從簽章的第一個位元組去猜測格式。

代理程式通訊端（socket）與具型別的 `SSHAgent` 合約支援外部簽章。內建通訊端用戶端將框架（frame）限制為 1 MiB、身分數量限制為 256 個，且每次通訊端請求限時十秒；其傳回的簽章演算法必須符合請求。`SSHAgent` 是由應用程式實作的回呼介面，而非公開建構函式。自訂簽章者自行負責其回呼與請求的雜湊原則；代理程式轉發還額外需要實作選用的 `getStream` 方法。Pageant/Cygwin 橋接器與 PuTTY PPK 解析不屬於此用戶端的功能範圍。Windows 上的 POSIX 模式檢查無法證明 ACL 安全性；`checkKeyFilePermissions` 會回報該限制。

## 協商 {#negotiation}

| 層級 | 原則 |
| --- | --- |
| 金鑰交換 | Curve25519-SHA256；ECDH P-256/P-384/P-521；可用時支援固定 DH group14-SHA256/group16-SHA512 |
| 主機簽章 | Ed25519、ECDSA 與 RSA-SHA256/SHA512 |
| 封包加密 | AES-128-GCM 與 AES-256-GCM |
| 選用封包加密 | 僅在通過原生能力與已知答案檢查後才啟用 OpenSSH ChaCha20-Poly1305 |
| 壓縮 | `none` |

用戶端不會提供 SHA1 簽章、DSA、CBC、RC4、協商式 AES-CTR 或 zlib 壓縮。AES-CTR 仍可用於解碼已加密的金鑰容器，但不會作為傳輸密碼提供。雜湊形式的 OpenSSH `known_hosts` 項目會使用其規範的 HMAC-SHA1 格式進行本機主機名稱查詢，而非網路簽章。

OpenSSH ChaCha20-Poly1305 具有與 IETF ChaCha20-Poly1305 不同的框架與 nonce 規則。實作需要原生原始 ChaCha20 與 Poly1305；它不會以 IETF AEAD API 或 JavaScript 密碼學備援取代。因此其可用性會隨執行階段而異，AES-GCM 仍是常見路徑。

封包在遞送前會先經過驗證。計數器會在可能觸發巢狀寫入的回呼執行前先保留。接收視窗、通道封包大小與重新交換金鑰（rekey）佇列皆設有上限。用戶端會執行基於生命週期的重新交換金鑰，並在逾時時限內終止未獲確認的重新交換金鑰作業。

## 保證範圍 {#scope-of-the-guarantees}

加密並不會讓遠端輸出變得可信，也不會授權將其直接作為命令、路徑或部署決策使用。請在取用輸出的應用程式中強制執行授權檢查。SFTP 確認回執不提供多檔案交易保證。傳輸中斷並不能證明命令或寫入已被回復（roll back）。

原生協定迴歸測試與獨立對等端（independent-peer）測試涵蓋了受支援的路徑，但它們無法證明每個對等端、FIPS 提供者、作業系統或惡意輸入皆安全無虞。[比較頁面](./comparison.md)區分了繼承的功能、新增的原則、移除的相容性以及具體的迴歸檢查。

## 另請參閱 {#see-also}

- [連線與失敗處理](./connections.md)
- [與 ssh2 的比較](./comparison.md)
- [Node.js 密碼學](https://nodejs.org/api/crypto.html)
- [OpenSSH 協定擴充](https://www.openssh.com/specs.html)
