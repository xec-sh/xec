---
sidebar_position: 3
title: "Dağıtım Otomasyonu"
description: "Bir dağıtım hedefine bağlanmadan önce bir Xec canary dağıtımını yerel olarak prova edin, yapıtı doğrulayın ve geri almayı test edin."
slug: "/tr/docs/guides/automation/deployment"
locale: "tr"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Dağıtım Otomasyonu {#deployment-automation}

Yeniden üretilebilir bir [CI kontrolü](./ci-cd-pipelines.md) ve değişmez bir yapıtla başlayın. Hangi hedeflerin değişebileceğine, sonucun nasıl doğrulanacağına ve ne zaman durulacağına karar vermek için bir proje komutu kullanın. Komuta paylaşılan bir ortama erişim vermeden önce başarısızlık yolunu prova edin.

## Genel Bakış {#overview}

`.xec/config.yaml` içindeki bir görev, mevcut bir dağıtım aracını doğrudan çağırabilir. Projenin seçeneklere ve hedef bazlı kurtarmaya ihtiyacı olduğunda, uygulamayı `.xec/commands/` içine koyun ve `@xec-sh/ops/deploy` içinden [`Deployer`](../../ops/deploy.md) kullanın. Komutu doğrudan CI'den ve terminalden çağırın.

`Deployer`, hedefleri zamanlar ve kancalarınızı (hooks) çalıştırır. Bir hedef, bu kancalara geçirilen bir dizedir. Bir sunucuyu adlandırmak ona bağlantı açmaz. Kancalar aktarımı seçer, hedefin kimliğini denetler ve değişikliği uygular.

## Temel Dağıtım Desenleri {#basic-deployment-patterns}

### Basit Dosya Tabanlı Dağıtım {#simple-file-based-deployment}

Bunu yerel bir derlemeden boş olmayan bir `dist/index.html` ile deneyin. Örnek, projenizde `@xec-sh/cli`, `@xec-sh/ops` ve `commander` gerektirir. Bunu `.xec/commands/rehearse.ts` olarak kaydedin. Her iki hedef de yeni bir geçici dizindeki dosyalardır. Komut hiçbir zaman derlemenizi değiştirmez veya bir sunucuyla iletişim kurmaz.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Her durumu proje kökünden çalıştırın. İkinci çağrı kasıtlı olarak başarısız olur.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Durum | İlk hedef | İkinci hedef | Süreç |
| --- | --- | --- | --- |
| Geçerli derleme | Özet eşleşir | Özet eşleşir | Başarıyla çıkar |
| Bozuk ilk kopya | Doğrulama başarısız olur, `rolledBack: true` | `skipped: true` | Hata ile çıkar |

Makbuz, atlanan hedefleri `summary.failed` içinde sayar. Başarısız bir kontrolü hiç dokunulmamış bir hedeften ayırt etmek için `targets` alanını inceleyin. Proje komutu, başarısız bir sonucu CI için başarısız bir süreç çıkışına dönüştürür.

### Git Tabanlı Dağıtım {#git-based-deployment}

Kaynak işleme (commit) kimliğini derleme özetiyle birlikte kaydedin. Üretim için, herhangi bir yazma işleminden önce baytları onaylanan derlemenin özetiyle karşılaştırın. Yerel prova kendi özetini hesaplar ve yalnızca kopyalama hatalarını algılayabilir. Paket sürümleri için [sürüm API'sini](../../ops/release.md) kullanın.

## Sıfır Kesintili Dağıtımlar {#zero-downtime-deployments}

Bir aday gerçek bir hazırlık yoklamasını geçene kadar mevcut sürümü erişilebilir tutun. Trafiği yönlendirmeden önce kapasiteyi, veritabanı uyumluluğunu ve bağlantı boşaltmayı (connection draining) denetleyin. Hataları ve gecikmeyi hedefin dışından da ölçün.

### Mavi-Yeşil Dağıtım {#blue-green-deployment}

`blue-green` ve `all-at-once`, hedefleri eşzamanlı olarak başlatır. Uygulamanın yine de etkin olmayan ortamı hazırlaması, doğrulaması ve yalnızca etkin revizyon beklenen revizyon ise yönlendiriciyi değiştirmesi gerekir. Geri alma penceresi kapanana kadar önceki rotayı ve varlıklarını saklayın.

### Kademeli Dağıtım {#rolling-deployment}

Yalnızca bir kopyanın kullanılamaz durumda kalabildiği durumlarda `maxConcurrent: 1` ve `abortOnFirstFailure: true` ile `rolling` kullanın. Daha yüksek bir sınır, başka bir hedef başarısız olduktan sonra halihazırda devam eden işlerin bitmesine olanak tanır.

## Kapsayıcı Dağıtımları {#container-deployments}

Dağıtım kaydında bir görüntü özeti (image digest) kullanın. Bir hizmet içindeki zamanlamayı platformun yönetmesine izin verin ve bağımsız ortamları sıralamak için Xec kullanın.

### Docker Dağıtımı {#docker-deployment}

Çalışan kapsayıcının görüntü kimliğini ve sağlığını denetleyin. Durum (state) tutan herhangi bir kapsayıcıyı değiştirmeden önce kalıcı bağlamaları (mounts) doğrulayın.

### Docker Compose Dağıtımı {#docker-compose-deployment}

Çözümlenmiş projeyi ve etkilenen hizmetleri gözden geçirin. Veritabanı birimlerini ve paylaşılan ağları rutin bir uygulama geri almasının dışında tutun.

### Kubernetes Dağıtımı {#kubernetes-deployment}

Hedeflenen iş yükü neslinin hazır hale gelmesini bekleyin. Eski bir revizyondan kalan sağlıklı bir pod, adayın istekleri sunduğunu kanıtlayamaz.

## Bulut Platformu Dağıtımları {#cloud-platform-deployments}

Sağlayıcının revizyon kimliğini dağıtım işleminden doğrulamaya aktarın. Bir yanıt kaybolursa, başka bir yazma girişiminde bulunmadan önce o işlemi sorgulayın.

### AWS ECS Dağıtımı {#aws-ecs-deployment}

Aday görev tanımını belirleyin ve hizmet veren sağlıklı görevlerini önceki dağıtımdan ayrı olarak doğrulayın.

### Google Cloud Run Dağıtımı {#google-cloud-run-deployment}

Aday revizyonu denetleyin ve trafik tahsislerini değiştirmeden önce kaydedin. Yeni rota başarısız olursa kaydedilen tahsisi geri yükleyin.

### Azure App Service Dağıtımı {#azure-app-service-deployment}

Değiştirmeden (swap) önce hazırlık yuvasını (staging slot) ve yuvaya özgü ayarlarını doğrulayın. Ardından genel uç noktayı yoklayın ve hangi derlemeyi sunduğunu onaylayın.

## Dağıtım Stratejileri {#deployment-strategies}

### Canary Dağıtımı {#canary-deployment}

`canary`, `targets` dizisinin yalnızca ilk girdisini çalıştırır. Yalnızca başarılı bir sonuç geri kalanların kademeli dağıtımını başlatır. İlk girdiyi bilinçli seçin. Bir trafik yüzdesine veya gözlem penceresine ihtiyacınız varsa, bu politikayı yönlendirme ve doğrulama kancalarınızda uygulayın.

### Özellik Bayrağı Dağıtımı {#feature-flag-deployment}

Sürümü ve bayrak durumunu ayrı izleyin. Önceki bayrak değerini geri yüklemenin, yeni kod tarafından halihazırda yazılmış veriler için güvenli olduğunu test edin.

## Geri Alma Stratejileri {#rollback-strategies}

### Otomatik Geri Alma {#automated-rollback}

Bir hedefin kancası başarısız olursa Xec, ayrı kurtarma kapsamlarıyla yapılandırılmış `rollback` ve ardından `onError` kancalarını çağırır. Geri alma, `beforeDeploy` içindeki bir hatadan sonra da çalışabilir; bu nedenle bir şeyin değişip değişmediğini kontrol edin. Başka bir operatör tarafından yapılan daha sonraki bir dağıtımı asla geri almayın. Başarısız bir hedef, diğer hedeflerdeki daha önceki başarıları otomatik olarak geri çevirmez.

`deployer.rollback()`, aynı örnek üzerinden bilinen iyi bir sürümü yeniden dağıtır ve bir geri alma kancası gerektirir. Sürüm geçmişi bellekte tutulur. Daha sonraki bir CI işi için önceki sürümü, hedef kimliklerini ve dağıtım sonucunu erişim denetimli bir depoda kalıcı hale getirin. Otomatik geri almayı etkinleştirmeden önce gerçek veri uyumluluk kontrolleriyle geri yükleme alıştırması yapın.

## Dağıtım Yapılandırması {#deployment-configuration}

### Ortam Tabanlı Yapılandırma {#environment-based-config}

İncelenmiş bir ortam adını izin verilen bir hedef listesine çözümleyin. Gizli bilgileri dağıtım ortamında saklayın. Milisaniye cinsinden hedef başına `timeout` ayarlayın ve kancanın `signal` değerini iptali destekleyen işlemlere iletin.

## En İyi Uygulamalar {#best-practices}

### 1. Dağıtım Öncesi Kontroller {#1-pre-deployment-checks}

İlk değişiklikten önce hedeflenen kimliği, yapıt özetini, geçerli revizyonu, kapasiteyi ve kurtarma yolunu denetleyin. Bilinmeyen bir hedefte başarısız olun.

### 2. Dağıtım Bildirimleri {#2-deployment-notifications}

Kaydedilen sonucu kullanarak sahibini bilgilendirin. Dağıtım hatasını, geri alma hatasını ve bildirim hatasını ayrı ayrı raporlayın.

### 3. Dağıtım Günlüğü {#3-deployment-logging}

Sürümü, hedefi, süreyi ve sonucu saklayın. Prova, tüm yerel sonucu yazdırır. Üretim için herhangi bir raporu yayımlamadan önce hataları ve kimlik bilgilerini maskeleyin.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

| Gözlem | Kontrol |
| --- | --- |
| Her hedef hemen geçiyor | `verify` veya `healthCheck` olmadan varsayılan sağlık kontrolü başarılı olur. |
| Yapılandırılan yoklama hiç çalışmıyor | Özel bir `verify`, yerleşik kontrolün yerini alır. Bunu dahil etmek için o kanca içinde `await ctx.healthCheck()` çağrısı yapın. |
| Dağıtılmış bir yayım kısmen başarısız oldu | `skipped`, `rollbackError` ve `handlerError` dahil olmak üzere her hedefi inceleyin. Yeniden denemeden önce canlı durumu uzlaştırın. |
| Zaman aşımına uğrayan bir istek hedefi değiştirmiş olabilir | Etkin revizyonu ve işlem durumunu okuyun. Körlemesine yeniden denemelerden kaçının. |

## Sonraki Adımlar {#next-steps}

Komut kaydı için [özel komutlar](../../commands/custom/creating-commands.md) ve başarısızlık yollarını test etmek için [test otomasyonu](./testing.md) sayfalarına bakın.

## Özet {#summary}

Hem başarıyı hem de başarısızlığı prova etmek için aynı komutu kullanın. Üretimden önce geçici dosya işlemlerini doğrulanmış bir dağıtım mekanizmasıyla değiştirin ve başarısız bir adayın çalışan bir sürümü erişilebilir bıraktığını kanıtlayın.
