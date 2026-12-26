---
sidebar_position: 1
title: "Giriş"
description: "İş akışınız için Xec CLI, TypeScript çalıştırma API'si, görevler veya orkestrasyon arasından seçim yapın"
slug: "/tr/docs/introduction"
locale: "tr"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec, operasyonel komutları yeniden kullanılabilir TypeScript iş akışlarına dönüştürür. Yerel bir kontrol çalıştırın, birkaç SSH ana bilgisayarını inceleyin, bir konteyner içinde yürütün veya bir projeye kendi CLI'ını kazandırın. Aynı çalıştırma API'si bu hedefler genelinde çıktıyı, çıkış durumunu ve hataları taşır; hedefin kabuğu, izinleri ve kurulu araçları yine de önemlidir.

## Bir giriş noktası seçin {#choose-an-entry-point}

| Göreviniz | Kullanın | Neden |
| --- | --- | --- |
| Bir ana bilgisayar, konteyner veya pod üzerinde komut çalıştırma | [Yerleşik CLI komutları](../commands/overview.md) | Bir program yazmadan hedef seçin. |
| Komutları ayrıştırma, koşullar veya temizlikle birleştirme | [TypeScript betikleri](./quick-start.md) | Normal kontrol akışı ve tipli çalıştırma sonuçları kullanın. |
| Mevcut bir uygulama içinde komut çalıştırma | [`@xec-sh/core`](../core/execution-engine/overview.md) | CLI'ı benimsemeden kitaplığı içe aktarın. |
| Bir depoya adlandırılmış yinelenebilir eylemler verme | [YAML görevleri](../configuration/tasks/overview.md) | Komutları ve parametrelerini proje yapılandırmasında tutun. |
| Seçenekler, yardım ve bilinçli bir operatör arayüzü sunma | [Dinamik proje komutları](../commands/custom/creating-commands.md) | Komutları `.xec/commands/` içine kaydedin. |
| Bir bağımlılık grafiğini, matrisi veya sürümü koordine etme | [Ops](./ecosystem.md) | Çalıştırma motorunu ilgili orkestrasyon API'si aracılığıyla birleştirin. |
| Bir terminal uygulaması oluşturma | [Kit](../kit/index.md) | İsteme (prompt), ilerleme, biçimlendirme ve klavye etkileşimini yeniden kullanın. |

Bunlar birleştirilebilir katmanlardır. Bir proje komutu, adımları Core kullanan bir Ops iş hattını (pipeline) çağırabilir. Bir görev mevcut bir paket derleme aracını çağırabilir. Terminal, CI ve bir yapay zeka ajanı için ayrı bir uygulamaya ihtiyacınız yoktur.

## Gözlemlenebilir bir işlemle başlayın {#your-first-script}

`@xec-sh/core` kurulu bir projede, bu ESM betiği geçerli Git revizyonunu ve işlenmemiş değişiklikleri raporlar:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Bir TypeScript dosyasını `xec run inspect.ts` ile çalıştırın veya mevcut bir TypeScript uygulamasında Core'u içe aktarın. [Hızlı başlangıç](./quick-start.md) eksiksiz kurulum, dosya ve komut sırasını sağlar.

## Bir komutun nerede çalışacağını seçin {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Docker yürütmesi bir konteynerin içinde çalışır; Kubernetes yürütmesi bir pod'un içinde çalışır. `kubectl rollout` gibi komutlar normalde bir uygulama pod'unun içinde değil, küme kimlik bilgileriyle operatörün makinesinde çalışır. Bu sınırlar için [hedefler](../configuration/targets/overview.md) sayfasına bakın.

## Xec'in sorumluluk alanı {#-architecture}

Xec komut oluşturmanın, hedef adaptörlerinin ve kullanmayı seçtiğiniz iş akışı mekanizmalarının sahibidir. Kabuk komutlarından bir uygulamanın dağıtım politikasını çıkarsamaz. Başarılı bir komut tek başına bir servisin hazır olduğunu, bir yedeğin geri yüklenebilir olduğunu veya bir dağıtımın geri alınabileceğini kanıtlamaz.

Sorumluluğu doğru bileşende tutun:

- Turbo veya başka bir derleme aracı paket bağımlılık grafiğinin ve derleme önbelleğinin sahibi olabilir.
- Omnitron veya bir servis yöneticisi uzun süreli uygulama yaşam döngüsünün sahibi olabilir.
- Bir sağlama (provisioning) sistemi istenen altyapı durumunun sahibi olabilir.
- Xec bu araçları orkestre edebilir ve sonuçlarını tek bir proje arayüzü üzerinden görünür kılabilir.

Kritik bir değişiklik için hedefini, beklenen önceki durumunu, kabul kontrolünü ve kurtarma davranışını iş akışında tanımlayın. Etkiyi tekrarlamadan önce belirsiz bir uzak sonucu uzlaştırın (reconcile). TypeScript tipleri ve kaçış karakterli argümanlar yardımcı olur; ancak yetkilendirmenin veya durum doğrulamasının yerini almaz.

## Hedefe göre dokümantasyonu okuyun {#-next-steps}

- [Kurulum](./installation.md) ve [hızlı başlangıç](./quick-start.md): ilk projeyi çalıştırın.
- [Temel kavramlar](./core-concepts.md): çalıştırma, hedefler ve sonuçları anlayın.
- [Xec ne zaman kullanılır](./when-to-use.md): uygun katmanı ve sınırları seçin.
- [Bir proje iş akışı tasarlama](../guides/automation/workflow-design.md): bir betikten bir proje arayüzüne büyütün.
- [Paket ekosistemi](./ecosystem.md): uygulamanızın ihtiyaç duyduğu API'leri seçin.
