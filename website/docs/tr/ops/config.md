---
sidebar_position: 8
sidebar_label: "Yapılandırma"
title: "Yapılandırma Yönetimi"
description: ".xec yapılandırmasını yükleme, doğrulama ve enterpolasyon"
slug: "/tr/docs/ops/config"
locale: "tr"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Yapılandırma Yönetimi {#configuration-management}

Profiller, değişken enterpolasyonu ve gizli bilgi çözümlemesiyle tamamen özelleştirilebilir çok kaynaklı yapılandırma.

## Temel Kullanım {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Tam Özelleştirme {#full-customization}

Yapılandırma yüklemenin her yönü özelleştirilebilir:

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

## Yapılandırma Kaynakları (Öncelik Sırası) {#config-sources-priority-order}

1. **Etkin profil** (ör. `.myapp/environments/staging.yaml`)
2. **Ortam geçersiz kılmaları** (`MYAPP_*` veya `XEC_*`)
3. **Ön ekli `CONFIG` ortam değişkeni tarafından seçilen dosya**
4. **Proje yapılandırması** (ör. `.myapp/config.yaml`)
5. **Genel yapılandırma** (ör. `/etc/myapp/config.yaml`)
6. **Yerleşik ve çağıran tarafından sağlanan varsayılanlar**

Daha yüksek öncelikli kaynaklar daha düşük olanları geçersiz kılar. İç içe geçmiş nesneler derinlemesine birleştirilir (deep-merged). Proje keşfi, daha önce bir aday olmadığında kök dosya adları da dahil olmak üzere ilk eşleşen yapılandırma dosyasını yükler.

## Değişken Enterpolasyonu {#variable-interpolation}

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

## Gizli Bilgi Çözümleme {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Uygulanan gizli bilgi sağlayıcıları `local`, `env` ve `git`'tir. Bir tür birleşimindeki sağlayıcı adı bir uygulama değildir: Vault, AWS Secrets Manager ve 1Password bu yönetici aracılığıyla kullanılamaz. Eksik bir gizli bilginin yerine boş bir değer koymayın. Bkz. [gizli bilgi depolama](./secrets.md).

Kabul kontrolleri için açık bir `configFilePath` ile `strict: true` kullanın. 0.13.0 sürümünün katı olmayan (non-strict) yükleyicisi hatalı biçimlendirilmiş YAML'ı atlayabilir ve varsayılanlarla devam edebilir; bkz. [doğrulama](../configuration/advanced/validation.md).

## Yapılandırmayı Kaydetme {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
