---
sidebar_position: 8
sidebar_label: "Konfigurasi"
title: "Manajemen Konfigurasi"
description: "Memuat, memvalidasi, dan menginterpolasi konfigurasi .xec"
slug: "/id/docs/ops/config"
locale: "id"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Manajemen Konfigurasi {#configuration-management}

Konfigurasi multi-sumber yang dapat dikustomisasi sepenuhnya dengan profil, interpolasi variabel, dan resolusi rahasia.

## Penggunaan Dasar {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Kustomisasi Penuh {#full-customization}

Setiap aspek pemuatan konfigurasi dapat dikustomisasi:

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

## Sumber Konfigurasi (Urutan Prioritas) {#config-sources-priority-order}

1. **Profil aktif** (misalnya, `.myapp/environments/staging.yaml`)
2. **Override lingkungan** (`MYAPP_*` atau `XEC_*`)
3. **Berkas yang dipilih oleh variabel lingkungan `CONFIG` berprefiks**
4. **Konfigurasi proyek** (misalnya, `.myapp/config.yaml`)
5. **Konfigurasi global** (misalnya, `/etc/myapp/config.yaml`)
6. **Nilai bawaan sistem dan yang diberikan pemanggil**

Sumber dengan prioritas lebih tinggi menimpa yang lebih rendah. Objek bersarang digabungkan secara mendalam (deep-merge). Penemuan proyek memuat berkas konfigurasi pertama yang cocok, termasuk nama berkas root apabila belum ada kandidat sebelumnya.

## Interpolasi Variabel {#variable-interpolation}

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

## Resolusi Rahasia {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Penyedia rahasia yang diimplementasikan adalah `local`, `env`, dan `git`. Nama penyedia di dalam union tipe bukanlah implementasi: Vault, AWS Secrets Manager, dan 1Password tidak tersedia melalui pengelola ini. Jangan mengganti rahasia yang hilang dengan nilai kosong. Lihat [penyimpanan rahasia](./secrets.md).

Gunakan `strict: true` dengan `configFilePath` eksplisit untuk pemeriksaan penerimaan. Loader non-ketat 0.13.0 dapat melewati YAML yang cacat dan melanjutkan dengan nilai bawaan; lihat [validasi](../configuration/advanced/validation.md).

## Menyimpan Konfigurasi {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
