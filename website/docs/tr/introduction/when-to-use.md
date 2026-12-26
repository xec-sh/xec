---
sidebar_position: 4
sidebar_label: "Xec Ne Zaman Kullanılır"
title: "Xec Ne Zaman Kullanılır"
description: "Komut çalıştırma, betikler, proje görevleri ve operasyonel orkestrasyon arasında seçim yapın"
slug: "/tr/docs/introduction/when-to-use"
locale: "tr"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Xec Ne Zaman Kullanılır {#when-to-use-xec}

Operasyonel komutların yeniden kullanılabilir, incelenebilir bir arayüze ihtiyaç duyduğu durumlarda Xec'i seçin: yerel geliştirici araçları, uzak tanılamalar, kapsayıcı kontrolleri, sürüm teslimatı veya bunların bir birleşimi. İhtiyacınızın sahibi olan en küçük katmandan başlayın.

## Giriş noktanızı seçin {#choose-your-entry-point}

| İhtiyaç | Buradan başlayın | Sınır |
| --- | --- | --- |
| Tek bir uzak gözlem çalıştırma | [`xec on` / `xec in`](../commands/overview.md) | Hedef ve komut halihazırda anlamlı olmalıdır. |
| Çıktıyı ayrıştırma ve karar verme | [TypeScript betiği](./quick-start.md) | Girdiyi doğrulayın ve temizliği açıkça sahiplenin. |
| Bir hizmet/araç içinde komut çalıştırma | [`@xec-sh/core`](../core/execution-engine/overview.md) | CLI genelleri veya görev yapılandırması gerekmez. |
| Tekrarlanabilir proje eylemlerini adlandırma | [YAML görevleri](../configuration/tasks/overview.md) | Basit çalıştırma; kalıcı zamanlama veya otomatik geri alma değildir. |
| İnsanlara ve ajanlara yapılandırılmış seçenekler/yardım sunma | [Dinamik komutlar](../commands/custom/creating-commands.md) | Komut kodu politikayı ve doğrulamayı sahiplenir. |
| Bağımlılıkları veya matris çalıştırmalarını koordine etme | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Seçilen API'nin önbellekleme, iptal ve yeniden deneme sözleşmesini inceleyin. |
| Halihazırda kabul edilmiş npm yapıtlarını yayınlama | [Sürüm iş akışı](../ops/release.md) | Hazırlık, kabul ve yayınlama ayrı kalır. |
| Bir terminal arayüzü oluşturma | [Kit](../kit/index.md) | Arayüz, aynı temel işlem API'sine eşlik eder. |

## Yerel proje otomasyonu {#development-tooling}

Her geliştiriciye ve CI'a aynı komutları vermek için projeye sabitlenmiş bir CLI kullanın. Görevler bir derlemeyi veya kontrolü adlandırabilir; TypeScript yolları yönetebilir, JSON ayrıştırabilir veya sonuçları birleştirebilir. Yararlanmak için uzak altyapıya ihtiyacınız yoktur.

Turbo zaten bir paket grafiğine ve önbelleğe sahipse, onu orada bırakın. Bir Xec görevi Turbo'yu çağırabilir; alternatif bir paket bağımlılık zamanlayıcısı eklemek rakip doğruluk kaynakları (sources of truth) ortaya çıkaracaktır.

## Uzak tanılamalar ve bakım {#system-administration}

Açık hedefler, en az ayrıcalıklı hesaplar ve sınırlı eşzamanlılık kullanın. Değişiklik (mutation) eklemeden önce salt okunur bir inceleme, yararlı bir ilk iş akışıdır.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Bu örnek, o ana bilgisayarda Node ve POSIX `df` yardımcı programının bulunduğunu varsayar. SSH seçmek çalıştırma konumunu değiştirir; yerel yolları veya programları orada kullanılabilir hale getirmez.

## Kapsayıcılar ve test ortamları {#container-management}

Core, bir testin geçici (ephemeral) bir kapsayıcıya sahip olması veya mevcut bir kapsayıcı içinde çalışması gerektiğinde kullanışlıdır. Yardımcılarının uygun olduğu tek kullanımlık düzenekler (fixture) için [Test Etme](../guides/automation/testing.md) kılavuzunu kullanın. Kapsayıcının dosya sistemini ana bilgisayarınkinden ayırın ve uygulama komutlarını Docker arka plan programı (daemon) yönetimiyle karıştırmayın.

Canlı bir uygulama dağıtımı hala bir yaşam döngüsü sahibine, hazırlık ölçütlerine ve bir kurtarma politikasına ihtiyaç duyar. Başarılı bir `docker exec` yalnızca tek bir gözlemdir.

## CI, sürümler ve ajan iş akışları {#cicd-pipelines}

İnsanlara, CI'a ve ajanlara aynı proje komutunu sunun. Doğrulama ve durum kontrollerini, yapılandırılmış girdiler ve incelenebilir sonuçlarla birlikte işlemin kendi içinde tutun. Bir ajan, normal bir sürümü gerçekleştirmek için yayınlanmamış bir kabuk komutları dizisini yeniden kurgulamak zorunda kalmamalıdır.

Bir üretim iş akışı hazırlığı etkinleştirmeden ayırmalı, tam yapıtları tanımlamalı, geri alma girdilerini saklamalı ve yeniden denemeden önce belirsiz uzak etkileri uzlaştırmalıdır. Bu garantiler, rastgele komutları `deploy` adlı bir göreve sarmalamaktan değil, iş akışının uygulamasından gelir.

## Başka bir sahip gerektiğinde {#when-not-to-use-xec}

- **Altyapı istenen durumu:** bir sağlama/yapılandırma sistemi kullanın; yararlı olduğunda bunun herkese açık arayüzünü Xec'ten orkestre edin.
- **Uzun süreli uygulama gözetimi:** yeniden başlatma politikası ve kalıcı yaşam döngüsü sahipliği için Omnitron'u veya platformun hizmet yöneticisini kullanın.
- **Kalıcı dağıtılmış işler:** süreç/makine arızası boyunca işleri kaydeden ve kurtaran bir zamanlayıcı kullanın. YAML `schedule:` bunu 0.12.0 sürümünde sağlamaz.
- **Kesin gerçek zamanlı veya süreç içi hesaplama:** zamanlamaya duyarlı/veri yoğun işleri kendi uygun çalışma zamanında tutun. Xec bunları süreç sınırında koordine edebilir.
- **Sıradan tek seferlik bir kabuk komutu:** ek bir araca hiç ihtiyaç duymayabilir.

Bu sınırlar Xec'i yerel betiklerden veya bir uygulamanın arka ucundan dışlamaz. Core'u içe aktarmak, bir UI çerçevesi veya bir denetleyici (supervisor) seçmekten bağımsızdır.

## Performans ve güvenlik {#performance-considerations}

Başlangıcı, bağlantı kurulumunu, komut süresini ve temizliği ayrı ayrı ölçün. Bağlantıları sahipleri içinde yeniden kullanın, eşzamanlılığı sınırlandırın ve kabul edilmiş girdileri ile çıktıları değişmemiş derlemeleri tekrarlamaktan kaçının. Her ana bilgisayar ve hedef için geçerli evrensel bir gecikme veya bellek rakamı yoktur.

Etiketli şablon kaçışı (tagged-template escaping) yetkilendirmeyi değil bağımsız değişken oluşturmayı korur. Proje komut modüllerini ve YAML kabuk metnini kod olarak değerlendirin. Kimlik bilgilerini bağımsız değişkenlerden ve tanılamalardan uzak tutun, SSH ana bilgisayar anahtarlarını doğrulayın ve hedef hesabı kısıtlayın. Betik çalıştırmayı veya `--dry-run` seçeneğini bir güvenlik korumalı alanı (sandbox) olarak kullanmayın.

## Ayrıca bakınız {#see-also}

- [Bir proje iş akışı tasarlayın](../guides/automation/workflow-design.md).
- [Temel kavramlar](./core-concepts.md).
- [Diğer araçlarla karşılaştırma](./comparison.md).
- [Görev yetenekleri ve yayınlanan sınırlamalar](../configuration/tasks/overview.md).
