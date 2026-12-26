---
sidebar_position: 8
sidebar_label: "設定"
title: "設定管理"
description: ".xec 設定の読み込み、バリデーション、および変数展開"
slug: "/ja/docs/ops/config"
locale: "ja"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# 設定管理 {#configuration-management}

プロファイル、変数展開、シークレット解決を備えた、完全にカスタマイズ可能なマルチソース設定管理です。

## 基本的な使い方 {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## 完全なカスタマイズ {#full-customization}

設定読み込みのあらゆる側面をカスタマイズできます:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  // Where to look
  projectRoot: '/my/project',
  globalHomeDir: '/etc/myapp',

  // Config directory and file names
  configDirName: '.myapp',                         // Default: '.xec'
  configFileNames: ['config.yaml', 'config.yml'], // Default: ['config.yaml', 'config.yml']
  rootConfigFileNames: ['myapp.yaml'],              // Default: ['xec.yaml', 'xec.yml']

  // Profiles
  profile: 'staging',
  profilesDirName: 'environments',                  // Default: 'profiles'

  // Storage paths
  secretsDir: '/var/secrets/myapp',
  moduleCacheDir: '/tmp/myapp-cache',

  // Additional config search paths
  extraConfigPaths: ['/etc/myapp/global.yaml'],

  // Custom defaults
  defaults: {
    version: '1.0',
    commands: { run: { defaultTimeout: '60s' } },
  },

  // Environment variable prefix
  envPrefix: 'MYAPP_',                              // Default: 'XEC_'

  // Secrets
  secretProvider: {
    type: 'env',
  },
});
```

## 設定ソース（優先順位順） {#config-sources-priority-order}

1. **アクティブなプロファイル**（例: `.myapp/environments/staging.yaml`）
2. **環境変数によるオーバーライド**（`MYAPP_*` または `XEC_*`）
3. **プレフィックス付きの `CONFIG` 環境変数で選択されたファイル**
4. **プロジェクト設定**（例: `.myapp/config.yaml`）
5. **グローバル設定**（例: `/etc/myapp/config.yaml`）
6. **組み込みおよび呼び出し元から提供されたデフォルト値**

優先順位の高いソースが低いソースを上書きします。ネストされたオブジェクトはディープマージされます。プロジェクト検出では、最初に一致した設定ファイルを読み込みます（先行する候補が存在しない場合はルートファイル名も含みます）。

## 変数展開 {#variable-interpolation}

```yaml
# config.yaml
vars:
  app_name: myapp
  version: "1.0.0"

targets:
  hosts:
    production:
      host: "${env.PROD_HOST}"
      user: "${env.PROD_USER}"

tasks:
  deploy:
    command: "docker image inspect ${vars.app_name}:${vars.version}"
```

## シークレット解決 {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

実装されているシークレットプロバイダは `local`、`env`、および `git` です。型ユニオンにプロバイダ名が存在しても実装されているとは限りません。Vault、AWS Secrets Manager、および 1Password はこのマネージャからは利用できません。不足しているシークレットを空の値で代用しないでください。[シークレットストレージ](./secrets.md)を参照してください。

アドミッションチェックには、明示的な `configFilePath` とともに `strict: true` を使用してください。0.13.0 の非厳格（non-strict）ローダーは不正な YAML をスキップしてデフォルト値で続行する場合があります。[バリデーション](../configuration/advanced/validation.md)を参照してください。

## 設定の保存 {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
