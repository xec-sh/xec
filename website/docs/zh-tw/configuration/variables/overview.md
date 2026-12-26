---
title: "變數概觀"
description: "了解 Xec 組態中的變數系統"
slug: "/zh-tw/docs/configuration/variables/overview"
locale: "zh-tw"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# 變數概觀 {#variables-overview}

變數提供可於整個 Xec 組態中重複使用的動態組態值，能讓組態具備高度彈性並遵循 DRY（Don't Repeat Yourself）原則，輕鬆適應不同的環境與執行情境。

## 變數類型 {#variable-types}

### 簡單變數 {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### 複合變數 {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## 變數插值 {#variable-interpolation}

### 基本插值 {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### 巢狀變數 {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### 陣列存取 {#array-access}

陣列元素使用點號索引表示法來存取（不支援如 `${servers[0]}` 的中括號語法）：

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## 變數來源 {#variable-sources}

### 1. 組態變數 {#1-configuration-variables}

定義於 `vars` 區段：

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. 環境變數 {#2-environment-variables}

存取系統環境變數：

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. 機密資訊 {#3-secrets}

存取機密值：

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. 任務參數 {#4-task-parameters}

存取任務參數：

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. 命令替換 {#5-command-substitution}

`${cmd:command}` 會在**組態載入時**執行 shell 命令，並以其移除前後空白（trim）後的標準輸出進行替換：

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

請確保這類命令能夠快速執行——每次載入組態時都會執行它們。若命令執行失敗，組態載入也會失敗並顯示詳細錯誤訊息。解析後的輸出在儲存組態時絕不會寫回磁碟。

:::danger 使用此功能的組態即是可執行程式碼

每當任何 xec 命令讀取該檔案時，命令都會以您的身分與您的憑證執行。組態檔通常會跟其他程式碼一樣透過 `git clone` 取得，因此若沒有安全閘門，只要進入目錄並執行 `xec` 就會執行該作者的命令。

因此，Xec 會拒絕載入包含 `${cmd:...}` 的組態，直到您明確核准為止，並會先向您顯示它將執行的內容：

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

核准紀錄會綁定該檔案的**內容**，因此一旦修改檔案內容就會再次詢問——已核准的組態無法被暗中竄改為其他內容。`xec config trust --revoke` 可撤銷核准；`--list` 則可列出所有已核准的項目。

在執行您自己擁有的組態管線中，設定 `XEC_TRUST_CONFIG=1` 可為該次執行暫時核准而不留下任何紀錄。請僅在組態確實屬於您時才設定此變數。

未使用命令替換的組態永遠不會觸發安全閘門，也絕不會跳出提示。
:::

## 變數作用域 {#variable-scope}

### 全域作用域 {#global-scope}

於所有地方皆可使用：

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### 設定檔作用域 {#profile-scope}

覆寫全域變數：

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### 任務作用域 {#task-scope}

任務本身沒有獨立的 `vars:` 區段——請使用帶有預設值的任務參數作為任務區域值：

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### 步驟作用域 {#step-scope}

步驟的輸出可以註冊為後續步驟使用的變數。註冊的值為該步驟**移除前後空白後的字串輸出**：

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## 預設值 {#default-values}

預設值使用單純的冒號——第一個 `:` 之後的所有內容即為預設值。**不**支援 Bash 風格的 `:-`（若寫成 `${env.PORT:-8080}`，其預設值字面上會變成 `-8080`）：

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

若參照未設定預設值且無法解析，將會導致組態載入失敗：

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## 插值的能力與限制 {#what-interpolation-can-and-cannot-do}

插值是**路徑查詢**，而非運算式語言。`${...}` 內部不支援方法呼叫、算術運算或三元運算子：

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

若需要動態計算的值，請在載入時搭配 `${cmd:...}` 執行 shell 命令：

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

條件判斷邏輯應寫在任務的 `when:` 子句（支援 `==`、`!=`、`<`、`<=`、`>`、`>=`、`&&`、`||`、`!` 以及括號）或指令碼步驟中。

## 變數解析順序 {#variable-resolution-order}

組態來源依下列順序合併——較後面的來源會覆寫較前面的來源：

1. **內建預設值** - 最低優先權
2. **全域組態** - `~/.xec/config.yaml`
3. **專案組態** - `.xec/config.yaml`（或 `xec.yaml`）
4. **`XEC_CONFIG` 檔案** - 由環境變數指定之額外檔案
5. **`XEC_*` 環境變數** - 例如 `XEC_VARS_PORT=9000` 會設定 `vars.port`
6. **作用中設定檔（Active profile）** - 透過 `XEC_PROFILE` 選取；最高優先權

任務參數（`${params.name}`）會在每次呼叫時提供，並於其獨立命名空間中解析，不參與上述合併順序。

## 跳脫變數 {#escaping-variables}

只有 `${...}` 序列會進行插值。若要輸出字面上的 `${...}`，請使用反斜線進行跳脫：

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## 最佳實務 {#best-practices}

### 1. 使用具描述性的名稱 {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. 將相關變數分組 {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. 提供預設值 {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. 為變數撰寫說明文件 {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. 及早驗證 {#5-validate-early}

沒有預設值的參照在無法解析時會立即讓組態載入失敗，讓缺少的必要值立刻顯現：

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## 常見問題 {#common-issues}

### 循環參照 {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### 未定義變數 {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### 型別不符 {#type-mismatches}

當變數本身構成整個值時，會保留其 YAML 型別（數字、布林值、物件）；當變數內嵌於較長的字串中時，則會被轉為字串：

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## 除錯變數 {#debugging-variables}

### 顯示解析後的值 {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## 下一步 {#next-steps}

- [環境變數](./environment.md) - 使用環境變數

## 延伸閱讀 {#see-also}

- [組態檔案](../config-file.md) - 變數定義
- [設定檔（Profiles）](../profiles/overview.md) - 特定設定檔的變數
- [最佳實務](../advanced/best-practices.md) - 變數使用模式
