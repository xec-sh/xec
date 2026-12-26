---
title: "Bir proje iş akışı tasarlama"
description: "Bir görev veya komut seçin, oluşturulan siteyi Ops ile doğrulayın ve çalışma alanı derleme grafiğini yeniden kullanın."
slug: "/tr/docs/guides/automation/workflow-design"
locale: "tr"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Bir proje iş akışı tasarlama {#design-a-project-workflow}

Geliştiricinin ihtiyaç duyduğu sonuçla başlayın. [Katalog kontrolü](./first-automation.md) için bir test ve bir görev yeterlidir. Bir depo çalışma alanına dönüştüğünde, giriş noktası olarak `xec run check` komutunu koruyun ve hangi paketlerin test edileceğine çalışma alanı araçlarının karar vermesine izin verin.

## Bir giriş noktası seçin {#choose-an-entry-point}

| Projenin ihtiyacı olan | Ait olduğu yer |
| --- | --- |
| Zaman sınırı olan adlandırılmış bir komut | [`.xec/config.yaml`](../../configuration/overview.md) içinde bir görev |
| Mevcut bir uygulama veya test içinde bir alt süreç | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| Bir sonuçtan sonraki eylemi hesaplayan TypeScript | [`xec run`](../../commands/built-in/run.md) ile çalıştırılan bir betik |
| Projeye özgü seçenekler ve yardım | `.xec/commands/` içinde [özel bir komut](../../commands/custom/creating-commands.md) |
| Açık bağımlılıklara sahip birkaç işlem | Bir [ardışık düzen (pipeline)](../../ops/pipeline.md) veya [iş akışı (workflow)](../../ops/workflow.md) |
| Uçbirim girdisi ve ilerleme göstergeleri | [`@xec-sh/kit`](../../kit/index.md) |
| Paket yayımlama ve kurtarma | [Sürüm yayımlama iş akışı](../../ops/release.md) |

Her iş için bir giriş noktası seçin. Bir görev aracı doğrudan çağırabiliyorsa, argümanları ileten bir betik eklemek bunların bakımının yapılacağı fazladan bir yer ekler.

## Mevcut bir işleme proje komutu verin {#give-an-existing-operation-a-project-command}

Mağazanın bir ürün kılavuzu yayımladığını varsayalım. Editörler yerel bir derlemeyi önizler ve CI farklı bir çıktı dizinini denetler. Proje kendi etki alanını, gerekli dosyalarını ve belgelenmiş bölümlerini sağlar. Paylaşılan [Ops site doğrulayıcısı](../../ops/index.md#modules) HTML'yi nasıl ayrıştıracağını ve yerel bağlantıları nasıl izleyeceğini zaten bilir.

[Proje kayıt defteri](../../introduction/installation.md#project-installation) yapılandırılmışken `@xec-sh/ops@0.13.10` paketini tam geliştirme bağımlılığı olarak ekleyin. `@xec-sh/cli` paketini aynı sürümde tutun. Proje komutlarını tür denetiminden geçiriyorsanız tür içe aktarımı için `commander` bildirin. Bunu `.xec/commands/check-site.ts` olarak kaydedin.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Küçük bir prova için boş bir `preview/guide.css` oluşturun ve şunu `preview/index.html` olarak kaydedin.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

`{"pages":1,"anchors":1,"links":2}` çıktısını bekleyin. Yalnızca bağlantıyı `#missing` olarak değiştirin. Komut başarısız olmalı ve bu başvuruyu tanımlamalıdır. Bağlantıyı geri yükleyin, ardından `--output` seçeneğini gerçek derlemeye yönlendirin. Temel çizgi korunan bölümleri sayar. Bağlantı denetimi yeni sayfalar dahil işlenen her sayfayı kapsar. Farklı bir kökene (origin) sahip mutlak URL'ler atlanır. Aynı politikanın CI'da da uygulanması için kökeni ve gerekli rotaları komutta tutun.

Bir komutu kaydetmenin, arayüzünü bildirmenin ötesinde hiçbir etkisi olmamalıdır. Girdileri okuyun ve denetimleri eylem (action) içinde gerçekleştirin. Bu sayede `--help` yeni bir kopyalamada (checkout) çalışır. Bir iş birkaç sabit denetim gerektiriyorsa, derleme adımından sonra `command: xec check-site --output build` ile tek bir [görevden](./ci-cd-pipelines.md#simple-build-pipeline) komutu çağırın.

## Yürütmeyi hedeften ayırın {#separate-execution-from-destination}

CLI bir TypeScript betiğini yerel olarak çalıştırır. Hedef, bir Xec komutunun nerede çalışacağını seçer. Yerel bir dosya okuması yine de CLI ana makinesinin dosya sistemini kullanır.

| Hedef | Çalıştırmadan önce denetleyin |
| --- | --- |
| Yerel | Çalışma dizini, izinler ve kullanılabilir yürütülebilir dosyalar |
| SSH | Ana makine kimliği, kimlik bilgileri ve uzak girdilerin yolu |
| Docker | Arka plan programı (daemon) erişimi, görüntü içeriği ve bağlanmış dosyalar |
| Kubernetes | Bağlam (context), ad alanı (namespace), pod, kapsayıcı ve izinler |

Örneğin, bir kapsayıcıdaki bir testin yerel denetim tarafından kullanılan aynı kataloğun bir kopyasına veya bağlamasına (mount) ihtiyacı vardır. Farklı test sonuçlarını araştırmadan önce girdi revizyonunu karşılaştırın.

## Derleme grafiğini ait olduğu yerde tutun {#keep-the-build-graph-where-it-belongs}

Mağazanın zaten Turbo kullandığını varsayalım. `turbo.json` dosyası, hangi testlerin derlenmiş bağımlılıklara ihtiyaç duyduğu dahil olmak üzere `build` ve `test` görevlerini tanımlar. `.xec/config.yaml` içindeki tek projeli görevi bu çalışma alanı göreviyle değiştirin.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Önce kilit dosyasından yükleyin. Geliştiriciler ve CI ardından `pnpm exec xec run check` çalıştırır. Turbo paket çalışmasını zamanlar ve bildirilen girdilere göre çıktıları yeniden kullanır. `test` gibi paket betiklerini tekil pakete odaklanmış tutun. Bir paketin testinden kök denetimi çağırmak grafiği yeniden başlatır.

## Matrislerin ve önbelleklerin farklı işleri vardır {#matrices-and-caches-have-different-jobs}

Bir matris test edilecek birleşimleri adlandırır. `node: 24` etiketli bir satır, gerçekten Node 24 sağlayan bir çalıştırıcı veya görüntü gerektirir. CI'ın her çalışma zamanını seçmesini ve sonuçla birlikte `node --version` çıktısını kaydetmesini sağlayın.

Bir derleme önbelleği yapıtları geri yükler. Derleyici sürümü gibi çıktıyı değiştiren girdileri dahil edin. Tek başına önbelleğe alınmış bir süreç sonucu, eksik bir `dist/` dizinini geri yükleyemez.

## Dağıtımdan önce başarısızlığı tasarlayın {#design-failure-before-deployment}

1. Bir testi başarısız kılın ve dağıtımın asla başlamadığını doğrulayın.
2. Eşzamanlı çalışmaya bir sınır koyun. Paylaşılan dizinlerini temizlemeden önce başlatılan işlerin bitmesini veya durmasını bekleyin.
3. Uzak bir komut zaman aşımına uğrarsa hedefi inceleyin. İşlem bağlantı kapandıktan sonra tamamlanmış olabilir.
4. Yeniden denemeden veya geri almadan önce dağıtılan yapıtı gözden geçirilmiş revizyonla eşleştirin. Hangi revizyonun etkin olduğunu belirleyemiyorsanız durun ve belirsiz sonucu bildirin.
