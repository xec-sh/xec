---
sidebar_position: 8
sidebar_label: "組態"
title: "組態管理"
description: "載入、驗證並插值處理 .xec 組態"
slug: "/zh-tw/docs/ops/config"
locale: "zh-tw"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# 組態管理 {#configuration-management}

具備高度可自訂性、支援多來源的組態系統，內含設定檔（profiles）、變數插值與機密資料解析。

## 基本用法 {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## 完整自訂 {#full-customization}

組態載入的每個層面皆可自訂：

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

## 組態來源（優先順序） {#config-sources-priority-order}

1. **作用中的設定檔（Active profile）**（例如 `.myapp/environments/staging.yaml`）
2. **環境變數覆寫**（`MYAPP_*` 或 `XEC_*`）
3. **由加上前綴之 `CONFIG` 環境變數所選取的檔案**
4. **專案組態**（例如 `.myapp/config.yaml`）
5. **全域組態**（例如 `/etc/myapp/config.yaml`）
6. **內建與呼叫端提供的預設值**

優先順序較高的來源會覆寫較低的來源。巢狀物件會進行深層合併（deep-merged）。專案探索會載入第一個符合的組態檔案，若先前沒有候選檔案存在，則會包含根檔案名稱。

## 變數插值 {#variable-interpolation}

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

## 機密解析 {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

目前已實作的機密提供者為 `local`、`env` 與 `git`。型別聯集（type union）中列出的提供者名稱並不代表實際已實作：本管理員目前不支援 Vault、AWS Secrets Manager 與 1Password。請勿以空值取代遺失的機密。請參閱[機密儲存](./secrets.md)。

在進行準入檢查時，請搭配明確的 `configFilePath` 使用 `strict: true`。0.13.0 版的非嚴格載入器可能會略過格式錯誤的 YAML 並繼續使用預設值；請參閱[驗證](../configuration/advanced/validation.md)。

## 儲存組態 {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
