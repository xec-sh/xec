---
sidebar_position: 8
sidebar_label: "配置管理"
title: "配置管理"
description: "加载、校验与插值 .xec 配置"
slug: "/zh/docs/ops/config"
locale: "zh"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# 配置管理 {#configuration-management}

全面支持多来源的自定义配置，涵盖环境 Profile、变量插值以及密钥解析。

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

## 完整自定义 {#full-customization}

配置加载的每一个环节均可自定义：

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

## 配置来源（优先级顺序） {#config-sources-priority-order}

1. **当前激活的 Profile**（例如 `.myapp/environments/staging.yaml`）
2. **环境变量覆盖**（`MYAPP_*` 或 `XEC_*`）
3. **由带前缀的 `CONFIG` 环境变量指定的文件**
4. **项目配置**（例如 `.myapp/config.yaml`）
5. **全局配置**（例如 `/etc/myapp/config.yaml`）
6. **内置默认配置与调用方传入的默认值**

高优先级来源会覆盖低优先级来源。嵌套对象会进行深度合并（deep-merge）。项目配置发现机制会加载第一个匹配的配置文件，若此前不存在更早的候选文件，也会包含根目录下的配置文件名。

## 变量插值 {#variable-interpolation}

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

## 密钥解析 {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

目前已实现的密钥提供方为 `local`、`env` 和 `git`。类型联合中出现某个提供方名称并不代表它已经实现：Vault、AWS Secrets Manager 和 1Password 均无法通过该管理器使用。切勿用空值代替缺失的密钥。参见[密钥存储](./secrets.md)。

对于准入检查，请搭配显式的 `configFilePath` 并启用 `strict: true`。0.13.0 中的非严格加载器可能会跳过格式错误的 YAML 并继续使用默认值；参见[配置校验](../configuration/advanced/validation.md)。

## 保存配置 {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
