---
sidebar_position: 2
sidebar_label: "Xec Nedir?"
title: "Xec Nedir?"
description: "Komut yürütme, proje CLI'ları ve operasyonel iş akışları için bir TypeScript araç takımı"
slug: "/tr/docs/introduction/what-is-xec"
locale: "tr"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Xec Nedir? {#what-is-xec}

Xec, bir uygulamanın etrafındaki işler için bir TypeScript araç takımıdır: betikler, proje
komutları, terminal arayüzleri, orkestrasyon ve sürümler. Core kütüphanesi tek bir API
üzerinden yerel olarak, SSH ile, Docker konteynerlerinde ve Kubernetes pod'larında
komutlar yürütür.

## Çözdüğü sorun {#the-problem-xec-solves}

Operasyonel bir iş akışı genellikle birkaç komut olarak başlar. Zamanla parametreler,
birden fazla hedef, çıktı ayrıştırma, kontroller ve kurtarma adımları eklenir. Ayrı
kabuk parçacıklarını, SSH istemcilerini ve CI uygulamalarını sürdürmek davranışı
incelemeyi ve yeniden kullanmayı zorlaştırır.

Xec bu iş akışının sıradan kod içinde yaşamasını sağlar ve ona herkese açık bir proje
arayüzü verir. Aynı fonksiyon, yalnızca ajana özgü bir prosedür yerine açık bir hedef
ve sonuçla hem bir komut satırı eylemine hem de otomatik bir çağırana hizmet edebilir.

## Projenin ihtiyaç duyduğu kadarını kullanın {#the-xec-solution}

| Katman | Sorumluluk |
| --- | --- |
| Core kütüphanesi | Komutlar oluşturur ve yürütür; çıktıyı ve hataları sunar. |
| CLI betikleri | Ayrı bir betik derleme adımı olmadan TypeScript otomasyonu çalıştırır. |
| Yapılandırma/görevler | Ortamları ve tekrarlanabilir proje eylemlerini adlandırır. |
| Dinamik komutlar | Argümanları, yardımı ve operatör kararlarını sunar. |
| Ops | Boru hatları, iş akışları, dağıtım ve sürüm işlemlerini birleştirir. |
| Kit | Tutarlı bir terminal kullanıcı arayüzü sağlar. |

Yalnızca yerel olan bir depo, Xec'in görev arayüzünden ve TypeScript betiklerinden
yararlanabilir. Birden fazla uzak hedef bir ön koşul değildir. Tersine, bir uygulama
Xec'in yapılandırmasını veya CLI'ını benimsemeden de Core'u kullanabilir.

## Paylaşılan API neyi garanti eder—ve neyi etmez {#core-concepts}

Etiketli komut şablonları (tagged command templates), araya eklenen değerleri seçilen
kabuk için kaçış karakterleriyle güvenli hale getirir. Yürütme sonuçları çıkış durumunu
ve yakalanan çıktıyı sunar. Hedef bağdaştırıcıları yerel, SSH, Docker ve Kubernetes
yürütmesini ortak bir arayüz arkasında tutar.

Kullanılabilir araçları, kabuk sözdizimini, yolları ve erişim haklarını hâlâ hedef
belirler. Tipler altyapı değişikliklerine yetki vermez. Yalnızca bir çıkış kodu,
uygulamanın hazır olduğunu veya kurtarılabilirliğini kanıtlamaz. YAML'dan yüklenen
kabuk dizeleri güvenilir yürütülebilir metinlerdir, etiketli şablon API'si değildir.

## Diğer araçlar nereye oturur {#when-should-you-use-xec}

Duruma zaten sahip olan araçları orkestre etmek için Xec'i kullanın: derleme grafiği
için bir paket derleme aracı, istenen altyapı için bir sağlama (provisioning) sistemi
ve uzun süre çalışan süreçler için Omnitron gibi bir servis yöneticisi. Xec'in görev
çalıştırıcısı kalıcı dağıtık bir zamanlayıcı veya bir uygulama denetleyicisi değildir.

[Kullanım senaryosu kılavuzu](./when-to-use.md) her senaryoya hangi katmanın uyduğunu
açıklar. [Hızlı başlangıç](./quick-start.md), üretim altyapısı varsaymadan yerel bir
betik ve eksiksiz bir görev yapılandırmasıyla başlar.

## Ayrıca bakınız {#see-also}

- [Hızlı başlangıç](./quick-start.md).
- [Temel kavramlar](./core-concepts.md).
- [Paket ekosistemi](./ecosystem.md).
- [Proje iş akışı tasarlama](../guides/automation/workflow-design.md).
