---
title: "secrets"
description: "從 CLI 安全地管理機密資料"
slug: "/zh-tw/docs/commands/built-in/secrets"
locale: "zh-tw"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

安全地管理機密資訊與敏感組態資料。

## 概要 {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## 說明 {#description}

`secrets` 命令提供密碼、API 金鑰、權杖與憑證等敏感資料的安全儲存與管理功能。機密資料在靜態儲存時皆會經過加密，並可在組態檔與腳本中引用。

## 子命令 {#subcommands}

### set {#set}

設定機密值。在終端機中執行時，系統會透過遮罩提示輸入機密值；當透過標準輸入（stdin）管線傳入時，管線輸入內容即成為該機密值（會移除結尾的一個換行符）。

```bash
xec secrets set <key> [options]
```

**選項：**
- `--value <value>` - 機密值。命令執行期間會顯示於系統處理程序清單中——建議優先使用互動提示或 stdin 輸入。

**範例：**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

取得機密值。

```bash
xec secrets get <key>
```

**範例：**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

列出所有機密鍵名稱（絕不會顯示機密值）。

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` 會輸出 `{ "secrets": [...], "total": n }`，無論寫在子命令或群組命令上皆可運作——`secrets list -o json` 與 `secrets -o json list` 為相同的請求。（在 0.10.2 之前此處缺少所有標準旗標：該命令過去使用自建剖析器，並會對 `-o` 回應「unknown option」。）

**範例：**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

刪除機密。

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**選項：**
- `-f, --force` - 略過確認提示

**範例：**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

產生隨機機密值。

```bash
xec secrets generate <key> [options]
```

**選項：**
- `-l, --length <length>` - 機密長度（預設：32）
- `-f, --force` - 不經確認直接覆寫現有機密

**範例：**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

匯出機密（警告：會輸出純文字）。

```bash
xec secrets export [options]
```

**選項：**
- `-f, --format <format>` - 輸出格式：json、env（預設：json）
- `--force` - 略過確認警告

**範例：**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

從檔案或 stdin 匯入機密。

```bash
xec secrets import [options]
```

**選項：**
- `-f, --file <file>` - 輸入檔案（若未提供則使用 stdin）
- `--format <format>` - 輸入格式：json、env（預設：json）

**範例：**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## 互動模式 {#interactive-mode}

不帶參數呼叫時，`secrets` 命令會進入互動模式：

```bash
xec secrets
```

互動模式提供選單驅動的操作介面，支援所有機密操作並附帶強化安全性提示與驗證。此模式需要終端機環境；在管線或 CI 中執行時，會結束並顯示錯誤訊息，列出應改用的子命令。

## 非互動式使用 {#non-interactive-use}

當 stdout 不是終端機時（如管線、CI、`NO_COLOR`），輸出僅為純文字行——不包含旋轉指示器、框線或色彩——以便命令替換能擷取乾淨的值：

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

狀態訊息會輸出至 stderr。任何需要提示確認的操作——如 `delete` 與 `export` 的確認，或覆寫現有鍵的 `generate`——在未指定 `--force` 時會直接拒絕執行，而非卡住等待。

## 機密儲存 {#secret-storage}

### 加密機制 {#encryption}

機密資料採用業界標準加密技術進行加密：

- **演算法**：AES-256-GCM
- **金鑰衍生**：scrypt，具備記憶體消耗特性，可抵禦 PBKDF2 無法防範的 GPU 攻擊
- **Salt**：每個機密皆使用獨立的鹽值
- **IV**：每個機密皆使用獨立的初始向量

### 儲存位置 {#storage-location}

機密屬於其所屬的專案，儲存區位於組態檔旁邊：

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — 首次使用時寫入；排除整個目錄
- `.index.json` — 記錄存在哪些鍵，不包含其值
- `<sha256>.secret` — 每個鍵對應一個加密記錄檔案，權限為 0600
:::
刻意將 `.gitignore` 放在儲存區內部是有原因的。機密檔案就位於工作樹中，只要一次 `git add -A` 就可能被公開發布，而且一旦憑證進入儲存庫歷史紀錄，事後刪除檔案也無法消除——因此儲存區會自行排除，而不依賴使用者在首次提交前先想到這件事。如果您自行編輯了該檔案，系統會保留您的修改。

舊版位於 `~/.xec/secrets/` 下的儲存區不會被讀取或自動搬移。`xec secrets` 會提示一次並附上可用來複製所需內容的命令：

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### 提供者支援 {#provider-support}

目前已實作三種提供者：

- **local**（預設）：如上所述的加密檔案
- **env**：從處理程序環境變數讀取；適用於 CI 環境，因為平台本身已保存機密
- **git**：隨程式碼一同提交的加密記錄，適合以該方式共用機密的團隊

`vault`、`1password`、`aws-secrets` 與 `dotenv` 為已識別的名稱，但尚未實作。組態這些提供者將會回報錯誤，而非靜默退回使用 `local`——靜默退回會讓您誤以為機密值正儲存在其他位置。

## 使用機密 {#using-secrets}

### 在命令列中使用 {#on-the-command-line}

在 `--env` 中使用 `secret://name` 會在本地讀取該值，並透過遠端處理程序的環境傳遞：

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

若直接寫成字面值（例如 `-e PGPASSWORD=hunter2`），該機密值會留在您的 Shell 歷史紀錄、任何回顯呼叫內容的日誌，以及遠端的 `ps` 中。透過參照則完全不會出現在命令列上：SSH、Docker 與 kubectl 皆會透過帶外（out of band）方式傳遞環境變數。

該值在傳送前也會先向遮罩器註冊，因此即使命令將其印出，系統也會在命令回顯、串流輸出、事件與錯誤訊息中將其遮罩隱藏：

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

若參照到一個沒有任何提供者持有的鍵，在任何地方執行任何操作之前就會失敗，並明確指出該鍵名稱。

## 在組態中使用機密 {#using-secrets-in-configuration}

### 變數插值 {#variable-interpolation}

在組態檔中引用機密：

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### 任務參數 {#task-parameters}

在任務定義中使用機密：

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### 腳本存取 {#script-access}

在腳本中存取機密：

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## 機密驗證 {#secret-validation}

### 鍵名格式 {#key-format}

機密鍵名稱必須遵循特定規則：

- 以英文字母（A-Z、a-z）開頭
- 僅可包含字母、數字、連字號、點號與底線
- 範例：`API_KEY`、`database.password`、`jwt-secret`

### 值限制 {#value-constraints}

- 最小長度：1 個字元
- 最大長度：64KB
- 支援二進位資料（Base64 編碼）
- UTF-8 文字編碼

## 匯出格式 {#export-formats}

### JSON 格式 {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### 環境變數格式 {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

注意：環境變數格式會為鍵加上 `SECRET_` 前綴，並將其轉換為大寫搭配底線。

## 匯入格式 {#import-formats}

### JSON 匯入 {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### 環境變數匯入 {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## 安全性最佳實務 {#security-best-practices}

### 建立機密 {#secret-creation}

1. **使用互動模式**輸入機密（避免寫入 Shell 歷史紀錄）
2. **盡可能產生隨機機密**
3. **使用具意義的名稱**以表明用途
4. **定期輪替機密**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### 使用機密 {#secret-usage}

1. **絕不記錄機密值**
2. **在處理程序中使用環境變數**
3. **將機密範圍限制**於必要元件
4. **稽核機密存取紀錄**

### 儲存安全性 {#storage-security}

1. **定期備份**已加密的機密儲存區
2. **安全保管備份儲存**
3. **針對長期使用的機密進行金鑰輪替**
4. **監控存取行為**

## 備份與復原 {#backup-and-recovery}

### 手動備份 {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### 復原 {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## 跨系統遷移 {#migration-between-systems}

### 從來源系統匯出 {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### 匯入至目標系統 {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

**「Permission denied」錯誤：**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**「Secret not found」錯誤：**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**「Decryption failed」錯誤：**
- 表示機密儲存區已損毀或加密金鑰錯誤
- 若有備份請從備份還原
- 必要時重新建立機密

### 偵錯模式 {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## 效能考量 {#performance-considerations}

- **快取**：出於安全性考量，機密預設不會進行快取
- **批次操作**：對多個機密進行操作時請使用匯入／匯出功能
- **網路儲存**：避免將機密儲存於網路檔案系統上
- **金鑰衍生**：由於使用 PBKDF2，首次存取可能會較慢

## 相關命令 {#related-commands}

- [config](config.md) - 管理包含機密參照的組態
- [run](run.md) - 執行可存取機密的腳本
- [inspect](inspect.md) - 檢視組態（機密會經過遮罩處理）

## 組態 {#configuration}

可在 `.xec/config.yaml` 中組態機密行為：

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## 結束代碼 {#exit-codes}

- `0` - 成功
- `1` - 一般錯誤
- `2` - 無效參數
- `3` - 找不到機密
- `4` - 加密／解密錯誤
- `5` - 權限錯誤
