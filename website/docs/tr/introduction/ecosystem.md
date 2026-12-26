---
sidebar_position: 5
sidebar_label: "Ekosistem"
title: "Xec Ekosistemi"
description: "Xec ekosistemine genel bakış — paketler, mimari ve entegrasyonlar"
slug: "/tr/docs/introduction/ecosystem"
locale: "tr"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Xec Ekosistemi {#the-xec-ecosystem}

Xec; komut yürütme, SSH bağlantıları, işlemler, betik yükleme, terminal arayüzü
ve test altyapısını açık sahiplere sahip paketlere ayırır. CLI, proje otomasyonu
için bu yetenekleri bir araya getirir. Bu örnekler Xec 0.13.10 sürümünü kullanır.
SSH paketi ilk kez 0.13.0 sürümünde yayınlanmıştır.

## Mimari {#architecture}

Paketler katmanlar oluşturur: işlemler kütüphanesinin üzerinde ince bir CLI, onun
altında ise yürütme motoru ve diğer temel paketler yer alır. Oklar her paketten
bağımlı olduğu pakete işaret eder; `@xec-sh/testing` tek başına durur — yalnızca
test paketleri tarafından kullanılır.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Paketler {#packages}

Bu örnekleri kullanmadan önce [pnpm 12 için proje kayıt defterini](./installation.md#project-installation)
yapılandırın. Aynı URL hem Xec'i hem de genel bağımlılıkları sunar.

### @xec-sh/core {#xec-shcore}
Kabuk yürütme motoru. Komutları yerel olarak, SSH üzerinden, Docker konteynerlerinde veya Kubernetes podlarında çalıştırmak için kullanın.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

Sahipli SSH istemcisi: ana bilgisayar güveni, kriptografi, bağlantı kiralamaları,
kanallar, SFTP ve yönlendirme. Core bu mekanikleri ona devreder. Terminaller ve
dosya yöneticileri gibi uygulamalar bunu komut yürütmeden bağımsız olarak
kullanabilir. SSH API'ı için [SSH kütüphanesi kılavuzuna](../ssh/overview.md) ve
[ssh2 ile karşılaştırma](../ssh/comparison.md) sayfasına bakın.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Bu isteğe bağlı paket, Linux x64 ve arm64 üzerinde senkronize edilmiş normal bir
dosya yayınlar. `renameNoReplace`, açık bir dizin tanıtıcısı ve o dizindeki iki
adı alır. Mevcut bir hedef `EEXIST` döndürür. Başarısız bir dizin eşitlemesi,
yayınlamanın zaten gerçekleştiğini bildirir. Çağırıcılar bir kesintiden sonra
bir kaydı uzlaştırmak için bu ayrımı kullanabilir.

`describeLinuxTree`, teslimattan önce güvenilir bir kaynak ağacını kaydeder.
`linuxTreeVerifierPath`, x64 veya arm64 için bağımsız statik doğrulayıcıyı bulur.
Alıcı bir yönetici, bir yükleyiciyi çalıştırmadan önce eksiksiz bir hazırlanmış
Linux ağacını doğrulayabilir. Doğrulayıcı sahipliği, izinleri, içeriği ve dahili
sembolik bağlantıları denetler. Doğrulayıcıyı aktarımın dışında tutun ve ayrıca
kimliğini doğrulayın.

### @xec-sh/ops {#xec-shops}
DevOps işlemleri kütüphanesi. Herhangi bir projede tek başına kullanın — CLI gerekmez.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
CLI arayüzleri oluşturmak için TUI bileşenleri — istemler, döndürücüler, tablolar, renkler.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Betik yükleme, modül çözümleme, REPL, TypeScript dönüştürme.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Docker/SSH/Kubernetes test ortamları için Vitest yardımcıları. Vitest 5.1 zorunlu
bir eş bağımlılıktır (peer); aşağıdakini bir `*.test.ts` dosyasında `pnpm exec vitest run`
ile çalıştırın.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
xec komut satırı aracı — `@xec-sh/ops` üzerinde ince bir sarmalayıcı.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Hangi Paket Ne Zaman Kullanılır {#when-to-use-which-package}

| Kullanım Durumu | Paket |
|----------|---------|
| SSH kanalları, dosya aktarımı ve bağlantı sahipliği | `@xec-sh/ssh` |
| TypeScript'te kabuk betikleme | `@xec-sh/core` |
| DevOps otomasyon kütüphanesi | `@xec-sh/ops` |
| CLI araçları oluşturma | `@xec-sh/kit` |
| Betik/modül yükleme | `@xec-sh/loader` |
| Test altyapısı | `@xec-sh/testing` |
| Kullanıma hazır CLI | `@xec-sh/cli` |

## Temel Tasarım İlkeleri {#key-design-principles}

1. **Önce kütüphane** — Tüm işlevsellik kütüphanelerdedir (`core`, `ops`), CLI yalnızca ince bir sarmalayıcıdır
2. **Sıfır satıcı bağımlılığı** — Her paketi bağımsız olarak kullanın
3. **Tür güvenli** — Katı modda tam TypeScript, genel API'larda `any` yok
4. **Çapraz çalışma zamanı** — Node.js, Bun ve Deno üzerinde çalışır
5. **Birleştirilebilir** — Paketleri gerektiği gibi karıştırıp eşleştirin
6. **Üretime hazır** — Bağlantı havuzlama, yeniden deneme ilkeleri, sağlık kontrolleri, gizli bilgi yönetimi
