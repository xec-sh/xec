---
sidebar_position: 1
sidebar_label: "Genel Bakış"
title: "@xec-sh/ops — DevOps İşlemleri Kütüphanesi"
description: "Dağıtımlar, işlem hatları, iş akışları, sağlık denetimleri ve keşif — hepsi bir kütüphane olarak"
slug: "/tr/docs/ops"
locale: "tr"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Ops'u doğrudan bir Node.js programında kullanın veya aynı işlevleri bir [Xec proje komutunda](../guides/automation/workflow-design.md) içe aktarın. Proje girdilerini çağırana koyun ve uygulamayı depolar arasında paylaşın.

## Kurulum {#installation}

pnpm 12 için [proje kayıt defterini](../introduction/installation.md#project-installation) ayarlayın.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Modüller {#modules}

| Modül | Amaç | Giriş noktası |
|--------|---------|-----------|
| [Deploy](./deploy) | Stratejiler ve geri alma ile dağıtım | `Deployer` |
| [Pipeline](./pipeline) | Matris derlemeli CI/CD işlem hattı | `Pipeline` |
| [Workflow](./workflow) | DAG tabanlı görev orkestrasyonu | `Workflow` |
| [Health](./health) | HTTP/TCP/komut sağlık denetimleri | `HealthChecker` |
| [Discovery](./discovery) | Docker/K8s/SSH altyapı keşfi | `Discovery` |
| [Release](./release) | Değişmez paketler hazırlama ve yayımı uzlaştırma | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Derlenmiş bir siteyi rota sözleşmesine göre denetleme | `@xec-sh/ops/site` |
| [Bağımlılık denetimi](#design-principles) | Her pnpm kilit dosyasını OSV'ye göre denetleme | `@xec-sh/ops/audit` |
| [Retry](./retry) | Geri çekilmeli (backoff) yeniden deneme ilkeleri | `RetryPolicy` |
| [Config](./config) | Yapılandırma yönetimi | `ConfigurationManager` |
| [Secrets](./secrets) | Şifreli gizli bilgi depolama | `SecretManager` |

## Hızlı Örnek {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Uzak işlemler için bir SSH, Docker veya Kubernetes yürütücüsünü açıkça bağlayın. Dağıtım hedef adları etikettir; yerel bir yürütücüyü uzak bir bağlantıya dönüştürmezler. Bkz. [dağıtım hedefi bağlama](./deploy.md).

## Proje işlemlerini yeniden kullanma {#design-principles}

Sabit bir sıralama için bir [görev](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) kullanın. Birden fazla depo aynı doğrulamaya ihtiyaç duyduğunda, bunun genel API'sini bir proje komutundan çağırın. Örneğin bu çevrimiçi denetim, çalışma dizinindeki işlenmiş pnpm kilit dosyasını okur.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Denetim, geçerli makine bunları yüklememiş olsa bile paket yöneticisini ve platform paketlerini içerir. Paket adlarını ve sürümlerini OSV'ye gönderir. Özel paket adları için buna izin verildiğini doğrulayın. Bulgular, eksik bir yanıt veya bir ağ hatası işlemi reddeder. Xec deposunda bu denetimi `pnpm exec xec verify --audit` çalıştırır.

[Site örneği](../guides/automation/workflow-design.md), oluşturulan HTML'yi çevrimdışı denetler. Bir pnpm çalışma alanı sürümü için iş akışını ve arşiv ilkesini `@xec-sh/cli/release` içindeki [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) ile bir kez bildirin. Uygulaması aynı Ops sürüm API'lerini kullanır.

## Paylaşılan yerel derleme önbellekleri {#shared-local-build-caches}

`withKernelFileLock`, aynı yerel kilit dosyasını kullanan işlemleri sıraya koyar. `lockf` ile macOS'u ve `flock` ile Linux'u destekler. Diğer platformlar açık bir hata alır.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Üst dizin geçerli kullanıcıya ait olmalı ve özel izinlere sahip olmalıdır. Sembolik bağlantılar, sabit bağlantılı kilit dosyaları ve diğer kullanıcılar tarafından yazılabilen dosyalar reddedilir. Edinme zaman aşımı saniye cinsinden verilir. Sıfır, anında bir deneme ister.

Açık dosya tanımlayıcısı, geri çağırma (callback) tamamlanana kadar kilidi tutar. İşlem sonlanması kilidi çekirdekte serbest bırakır. Her katılımcının aynı düğümü (inode) edinmesi için işlemler arasında kilit dosyasını yerinde tutun. Geri çağırmanın sonucu ve hatası çağırana iletilir.

## Betik yardımcı programları {#script-utilities}

Xec betikleri, `@xec-sh/ops` tarafından sunulan aynı yardımcı programları alır.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

0.12.0 sürümünden itibaren `which` eşzamansızdır. Paylaşılan yürütme motorunu kullanır ve yalnızca doğrulanmış yokluk durumunda `null` döndürür. Yürütme ve aktarım hataları iletilir. `ps` de komut ve ayrıştırma hatalarını çağırana bildirir.

`parseArgs`, konumsal argümanları `_` içinde, `=` içeren değerleri, negatif sayısal değerleri ve `--` sonrasındaki argümanları korur. Sözlüğünün nesne prototipi yoktur. `_` seçenek adı konumsal argümanlar için ayrılmıştır. Bildirilmiş bir seçenek şeması ve kısa seçenek grupları için Node'un `util.parseArgs` işlevini kullanın.
