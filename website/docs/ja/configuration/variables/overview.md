---
title: "変数の概要"
description: "Xec 設定における変数システムの仕組みを理解する"
slug: "/ja/docs/configuration/variables/overview"
locale: "ja"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# 変数の概要 {#variables-overview}

変数は、Xec の設定全体で再利用できる動的な設定値を提供します。これにより、さまざまな環境やコンテキストに適応する、柔軟で DRY（Don't Repeat Yourself）な設定を実現できます。

## 変数の型 {#variable-types}

### 単純な変数 {#simple-variables}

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

### 複合的な変数 {#complex-variables}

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

## 変数の展開 {#variable-interpolation}

### 基本的な展開 {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### ネストされた変数 {#nested-variables}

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

### 配列へのアクセス {#array-access}

配列の要素はドットとインデックスを使った記法で指定します（`${servers[0]}` のようなブラケット構文はサポートされていません）：

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## 変数のソース {#variable-sources}

### 1. 設定変数 {#1-configuration-variables}

`vars` セクションで定義します：

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. 環境変数 {#2-environment-variables}

システムの環境変数にアクセスします：

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. シークレット {#3-secrets}

機密性の高い値にアクセスします：

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. タスクパラメータ {#4-task-parameters}

タスクのパラメータにアクセスします：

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

### 5. コマンド置換 {#5-command-substitution}

`${cmd:command}` は**設定の読み込み時**にシェルコマンドを実行し、末尾の空白や改行を取り除いた（trimmed）標準出力を展開します：

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

これらのコマンドは高速に実行されるようにしてください。設定を読み込むたびに実行されます。コマンドが失敗すると、設定の読み込みも詳細なエラーとともに失敗します。展開された出力が、設定保存時にディスクへ書き戻されることはありません。

:::danger これを使用する設定は実行可能なコードです

`xec` コマンドがファイルを読み込むたびに、そのコマンドはあなた自身の権限と認証情報を使って実行されます。設定ファイルも他のファイルと同じように `git clone` で取得されるため、ゲート（承認の仕組み）がなければ、ディレクトリに入って `xec` を実行しただけで作成者のコマンドが実行されてしまいます。

そのため Xec は、`${cmd:...}` を含む設定をあなたが承認するまで読み込みを拒否し、何が実行されるかを表示します：

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

承認はファイルの**内容**に対して記録されるため、ファイルを編集すると再度確認が求められます。承認済みの設定を気づかれないうちに別の内容へ書き換えることはできません。`xec config trust --revoke` で承認を取り消し、`--list` で承認済みのすべての設定を確認できます。

自分が所有する設定を実行するパイプラインでは、`XEC_TRUST_CONFIG=1` を設定することで記録を残さずにその実行のみを承認できます。この環境変数は、設定が間違いなく自分のものである場合にのみ設定してください。

コマンド置換を使用しない設定はゲートによる制限を受けず、確認プロンプトも表示されません。
:::

## 変数のスコープ {#variable-scope}

### グローバルスコープ {#global-scope}

どこからでも利用できます：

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

### プロファイルスコープ {#profile-scope}

グローバル変数を上書きします：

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

### タスクスコープ {#task-scope}

タスクには独自の `vars:` セクションがありません。タスク固有のローカルな値には、デフォルト値付きのタスクパラメータを使用してください：

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### ステップスコープ {#step-scope}

ステップの出力を変数として登録し、後続のステップで参照できます。登録される値は、そのステップの**前後の空白を除いた文字列としての出力**です：

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## デフォルト値 {#default-values}

デフォルト値の指定には単純なコロンを使用します。最初の `:` 以降のすべてがデフォルト値になります。Bash スタイルの `:-` は**サポートされていません**（`${env.PORT:-8080}` の場合、デフォルト値は文字通り `-8080` になります）：

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

デフォルト値のない参照が解決できない場合、設定の読み込みは失敗します：

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## 展開でできること・できないこと {#what-interpolation-can-and-cannot-do}

変数の展開は**パスの参照（lookup）**であり、式言語ではありません。`${...}` の内部でメソッド呼び出し、算術演算、三項演算子などは使用できません：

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

計算された値が必要な場合は、`${cmd:...}` を使って読み込み時にシェルコマンドを実行してください：

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

条件分岐ロジックは、タスクの `when:` 句（`==`、`!=`、`<`、`<=`、`>`、`>=`、`&&`、`||`、`!`、および括弧をサポート）またはスクリプトステップ内に記述します。

## 変数の解決順序 {#variable-resolution-order}

設定ソースは次の順序でマージされ、後のソースが前のソースを上書きします：

1. **組み込みのデフォルト** - 最も低い優先度
2. **グローバル設定** - `~/.xec/config.yaml`
3. **プロジェクト設定** - `.xec/config.yaml`（または `xec.yaml`）
4. **`XEC_CONFIG` ファイル** - 環境変数で参照される追加ファイル
5. **`XEC_*` 環境変数** - 例：`XEC_VARS_PORT=9000` は `vars.port` を設定します
6. **アクティブなプロファイル** - `XEC_PROFILE` で選択され、最も高い優先度を持ちます

タスクパラメータ（`${params.name}`）は呼び出しごとに渡され、このマージとは別の独自の名前空間で解決されます。

## 変数のエスケープ {#escaping-variables}

`${...}` のシーケンスのみが展開されます。文字通りの `${...}` を出力するには、バックスラッシュでエスケープします：

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## ベストプラクティス {#best-practices}

### 1. わかりやすい名前を付ける {#1-use-descriptive-names}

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

### 2. 関連する変数をグループ化する {#2-group-related-variables}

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

### 3. デフォルト値を提供する {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. 変数をドキュメント化する {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. 早期に検証する {#5-validate-early}

デフォルト値のない参照が解決できない場合、設定の読み込みが失敗するため、必須の値が欠けていると即座に検出できます：

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## よくある問題 {#common-issues}

### 循環参照 {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### 未定義の変数 {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### 型の不一致 {#type-mismatches}

値全体を変数だけで構成している場合は元の YAML の型（数値、真偽値、オブジェクト）が維持されますが、より長い文字列の中に変数が埋め込まれている場合は文字列化されます：

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## 変数のデバッグ {#debugging-variables}

### 解決された値を表示する {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## 次のステップ {#next-steps}

- [環境変数](./environment.md) - 環境変数の利用

## 関連項目 {#see-also}

- [設定ファイル](../config-file.md) - 変数の定義
- [プロファイル](../profiles/overview.md) - プロファイル固有の変数
- [ベストプラクティス](../advanced/best-practices.md) - 変数のパターン
