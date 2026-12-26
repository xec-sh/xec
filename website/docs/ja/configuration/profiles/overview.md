---
title: "プロファイルの概要"
description: "プロファイルを使用した環境固有の設定管理"
slug: "/ja/docs/configuration/profiles/overview"
locale: "ja"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# プロファイルの概要 {#profiles-overview}

プロファイルを使用すると、さまざまな環境（開発、ステージング、本番）やシナリオに応じた異なる設定を管理できます。設定ファイル全体を複製することなく、ベース設定の値をクリーンに上書きする手段を提供します。

## プロファイルとは {#what-are-profiles}

プロファイルは、以下のことが可能な名前付きの設定セットです:
- グローバル変数の上書き
- ターゲット設定の変更
- 環境固有の値の設定
- 他のプロファイルからの継承
- コマンドラインまたは環境変数による有効化

## 基本的なプロファイル構造 {#basic-profile-structure}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
    
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
```

## プロファイルの有効化 {#profile-activation}

### 環境変数 {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### コマンドごとのフラグ {#per-command-flag}

一部のコマンド（`on`、`in`、`copy`、`logs`、`watch`、`forward`、`inspect`）では、プロファイルフラグを直接指定できます:

```bash
xec on -p production hosts.web "systemctl restart app"
```

グローバルな `--profile` フラグや `defaultProfile` 設定キーはありません。セッション全体でプロファイルを選択するには `XEC_PROFILE` を使用してください。

## 変数の上書き {#variable-overrides}

プロファイルでは、メイン設定で定義された任意の変数を上書きできます:

```yaml
# Base configuration
vars:
  appName: myapp
  version: "1.0.0"
  replicas: 1

profiles:
  production:
    vars:
      replicas: 3      # Override replicas
      version: stable  # Override version
      # appName inherited as "myapp"
```

## ターゲットの上書き {#target-overrides}

環境ごとにターゲット設定を変更します:

```yaml
# Base targets
targets:
  hosts:
    app-server:
      host: localhost
      port: 2222

profiles:
  production:
    targets:
      hosts:
        app-server:
          host: prod.example.com
          port: 22
          username: deploy
```

## プロファイルの継承 {#profile-inheritance}

プロファイルは他のプロファイルを継承（拡張）できます:

```yaml
profiles:
  base:
    vars:
      region: us-east-1
      monitoring: enabled
  
  staging:
    extends: base
    vars:
      environment: staging
      replicas: 2
  
  production:
    extends: base
    vars:
      environment: production
      replicas: 5
      highAvailability: true
```

## 継承チェーン {#inheritance-chains}

`extends` は単一の親プロファイルを受け付けます（複数親の継承はサポートされていません）。代わりにチェーンとして階層的な設定を構築してください:

```yaml
profiles:
  base:
    vars:
      encryption: true
      auditLog: enabled
  
  hardened:
    extends: base
    vars:
      caching: true
      compression: true
  
  production:
    extends: hardened
    vars:
      environment: production
```

## プロファイル内の環境変数 {#environment-variables-in-profiles}

コマンド実行用の環境変数を設定します:

```yaml
profiles:
  development:
    env:
      NODE_ENV: development
      DEBUG: "*"
      API_URL: http://localhost:3000
  
  production:
    env:
      NODE_ENV: production
      DEBUG: ""
      API_URL: https://api.example.com
```

## 条件付き設定 {#conditional-configuration}

### プロファイル固有のタスク {#profile-specific-tasks}

```yaml
tasks:
  deploy:
    command: |
      if [ "${profile}" = "production" ]; then
        ./deploy-prod.sh
      else
        ./deploy-dev.sh
      fi
```

### スクリプトでのプロファイル検出 {#profile-detection-in-scripts}

アクティブなプロファイルは環境変数を通じてスクリプトから参照できます:

```yaml
tasks:
  smart-deploy:
    script: |
      const profile = process.env.XEC_PROFILE;
      if (profile === 'production') {
        await $`./production-checks.sh`;
      }
      await $`./deploy.sh`;
```

## プロファイルファイル {#profile-files}

`config.yaml` 内にインライン定義されていないプロファイルは、`.xec/profiles/<name>.yaml` から自動的に検索されます:

```yaml
# .xec/profiles/prod.yaml
extends: base
vars:
  environment: production
  replicas: 5
targets:
  hosts:
    web:
      host: prod-web.example.com
```

```bash
# Activates .xec/profiles/prod.yaml
XEC_PROFILE=prod xec run deploy
```

## 動的なプロファイル選択 {#dynamic-profile-selection}

Xec を呼び出す前にシェル上でプロファイルを選択します:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## プロファイルの検証 {#profile-validation}

プロファイル設定が有効であることを確認します:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## 一般的なパターン {#common-patterns}

### 開発プロファイル {#development-profile}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
      replicas: 1
      cache: false
    
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
    
    env:
      NODE_ENV: development
      DEBUG: "*"
```

### ステージングプロファイル {#staging-profile}

```yaml
profiles:
  staging:
    extends: development
    vars:
      environment: staging
      debug: false
      logLevel: info
      replicas: 2
      cache: true
    
    targets:
      hosts:
        app:
          host: staging.example.com
          port: 22
```

### 本番プロファイル {#production-profile}

```yaml
profiles:
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
      replicas: 5
      cache: true
      monitoring: enabled
      alerting: enabled
    
    targets:
      hosts:
        app:
          host: prod.example.com
          username: deploy
          privateKey: ~/.ssh/prod_key
      
      kubernetes:
        context: production-cluster
        namespace: production
    
    env:
      NODE_ENV: production
      LOG_LEVEL: error
```

## リージョン固有のプロファイル {#region-specific-profiles}

```yaml
profiles:
  us-east:
    vars:
      region: us-east-1
      availability_zones:
        - us-east-1a
        - us-east-1b
    targets:
      hosts:
        api:
          host: api-us-east.example.com
  
  eu-west:
    vars:
      region: eu-west-1
      availability_zones:
        - eu-west-1a
        - eu-west-1b
    targets:
      hosts:
        api:
          host: api-eu-west.example.com
```

## フィーチャーフラグ {#feature-flags}

```yaml
profiles:
  feature-x-enabled:
    vars:
      features:
        x: true
        y: false
    
  feature-y-enabled:
    vars:
      features:
        x: false
        y: true
  
  all-features:
    vars:
      features:
        x: true
        y: true
```

## プロファイルの合成 {#profile-composition}

`extends` は単一の親のみを取るため、各レイヤーが前のレイヤーを継承するチェーンとしてベースラインを合成してください:

```yaml
profiles:
  # Security baseline
  secure:
    vars:
      tls: true
      authentication: required
      encryption: aes256
  
  # Performance layer on top of the security baseline
  secure-fast:
    extends: secure
    vars:
      caching: true
      compression: gzip
      connectionPool: 10
  
  # Final profile
  production:
    extends: secure-fast
    vars:
      environment: production
```

## プロファイルの優先順位 {#profile-priority}

設定ソースは次の順序でマージされます（後のものが前のものを上書きします）:

1. 組み込みのデフォルト値
2. グローバル設定（`~/.xec/config.yaml`）
3. プロジェクト設定（`.xec/config.yaml`）
4. `XEC_CONFIG` ファイルおよび `XEC_*` 環境変数
5. アクティブなプロファイル（継承チェーンは親から順に解決）

アクティブなプロファイルが最優先のソースとなり、その値が他のすべての設定より優先されます。

```yaml
# Base
vars:
  value: "base"

profiles:
  parent:
    vars:
      value: "parent"
  
  child:
    extends: parent
    vars:
      value: "child"  # This wins when child profile is active
```

## プロファイルを使用したテスト {#testing-with-profiles}

```yaml
profiles:
  test:
    vars:
      environment: test
      database: test_db
      mockServices: true
    
    targets:
      containers:
        test-db:
          image: postgres:15
          env:
            POSTGRES_DB: test_db
    
    env:
      NODE_ENV: test
      MOCK_EXTERNAL_APIS: true
```

## CI/CD プロファイル {#cicd-profiles}

```yaml
profiles:
  ci:
    vars:
      environment: ci
      parallel: true
      failFast: true
    
    env:
      CI: true
      TERM: dumb
      NO_COLOR: true
```

## ベストプラクティス {#best-practices}

### 1. わかりやすい名前を付ける {#1-use-descriptive-names}

```yaml
# Good
profiles:
  production-us-east:
  staging-eu-west:
  development-local:

# Bad
profiles:
  p1:
  s2:
  d3:
```

### 2. 共通設定を継承する {#2-inherit-common-settings}

```yaml
profiles:
  base:
    vars:
      company: acme
      team: platform
  
  production:
    extends: base
    vars:
      environment: production
```

### 3. シークレットを分離する {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. プロファイルを文書化する {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. プロファイル変更を検証する {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## トラブルシューティング {#troubleshooting}

### プロファイルが見つからない {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### 変数が上書きされない {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### 循環継承 {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## 関連項目 {#see-also}

- [config コマンド](../../commands/built-in/config.md) - プロファイルの管理
- [変数](../variables/overview.md) - 変数システム
- [環境変数](../variables/environment.md) - 環境変数の設定
