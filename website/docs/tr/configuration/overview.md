---
title: "Yapılandırma Genel Bakış"
description: "Yapılandırmada, betiklerde ve yerel proje komutlarında nelerin yer alacağını seçin"
slug: "/tr/docs/configuration/overview"
locale: "tr"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Yapılandırma Genel Bakış {#configuration-overview}

Yürütme hedeflerini adlandırmak, tekrarlanabilir görevler oluşturmak ve ortama
özgü değerleri seçmek için `.xec/config.yaml` kullanın. Dallanan uygulama mantığını
TypeScript betiklerinde tutun. Doğrulanmış seçeneklere, üretilmiş yardıma ve net
bir operatör arayüzüne ihtiyaç duyduğunda bir işleme kendi yerel proje komutunu verin.

Yapılandırma, yürütülecek komutları tanımlar. Altyapıyı sürekli olarak uzlaştırmaz,
bir geri alma prosedürü keşfetmez veya uzak bir dağıtımın tamamlandığını kanıtlamaz.
Bir dağıtım iş akışı bu işlemleri tanımlamalı ve sonuçlarını doğrulamalıdır. Omnitron
tarafından yönetilen uygulamaların yaşam döngüsü Omnitron'a aittir.

## Tek bir çalıştırılabilir görevle başlayın {#quick-start-example}

[Sabitlenmiş CLI](../introduction/installation.md) ile bir projede `.xec/config.yaml` oluşturun:

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

İlk iki görev bağımsız işlemlerdir. `check` bunları sırayla birleştirir; görev
açıkça başka bir ilke bildirmediği sürece bir hata diziyi durdurur. Mesaj bir
kabuk programı metni parçası değil, süreç verisidir.

## Her ilginin sahibini seçin {#key-concepts}

| İlgi | Yapılandırma veya API |
| --- | --- |
| Bir komutun nerede yürütüleceği | `targets` ve bir görevin `target` alanı |
| Tekrarlanan komut veya sıralı adımlar | `tasks` |
| Görevler tarafından paylaşılan değerler | `vars` |
| Adlandırılmış ortam geçersiz kılmaları | `profiles` |
| Kimlik bilgileri | Uygulanmış gizli bilgi sağlayıcısı ve gizli bilgi başvuruları |
| Mevcut bir CLI komutu için varsayılanlar | `commands.<canonical-name>` |
| Dallanma, tür denetimli veriler, özel kurtarma | `.xec/scripts/*.ts` ve Core/Ops API'ları |
| Projeye özgü bir operatör arayüzü | `.xec/commands/*.ts` veya `.js` |

Bir betik yerel olarak çalışır; `$` çağrıları yerel veya uzak yürütme motorlarını
seçer. Bir betiği yüklemek, tüm JavaScript çalışma zamanını bir hedefe yüklemekle
eşdeğer değildir. Xec, mevcut bir paket bağımlılık grafiğini ve derleme önbelleğini
kullanmak için Turbo'yu çağırabilir; YAML görevleri Turbo'nun paket grafiğinin
yerini almaz.

## Yapılandırma hiyerarşisi {#configuration-hierarchy}

Yönetici bu kaynakları en düşükten en yüksek önceliğe doğru birleştirir:

1. Paylaşılan yerleşik temel değerler.
2. Genel `~/.xec/config.yaml` veya `$XEC_HOME_DIR/config.yaml`.
3. Keşfedilen proje dosyası veya desteklenen bir `--config` seçeneğiyle açıkça seçilen dosya.
4. `XEC_CONFIG` ile adlandırılan ek bir dosya.
5. Yol tabanlı `XEC_*` ortam geçersiz kılmaları.
6. Kalıtımla aldığı değerler dahil olmak üzere seçilen profil.

Nesneler özyinelemeli olarak birleştirilir; diziler değiştirilir. Görev parametreleri
tek bir çağrı için sağlanır ve kendi `${params.name}` ad alanlarına sahiptir. Yedinci
bir yapılandırma katmanı değildirler.

Bir ortam geçersiz kılmasındaki her alt çizgi bir yol segmentini ayırır:
`XEC_VARS_APP_NAME=service`, `vars.app_name` yerine `vars.app.name` alanını ayarlar.
Bu kaynaktan gelen değerler dizedir. Bir profil bu ortam katmanından daha yüksek
önceliğe sahiptir, dolayısıyla değeri yeniden değiştirebilir.

## Bir projeyi düzenleme {#file-structure}

:::filetree{title="Proje otomasyonu"}
- `.xec/`
  - `config.yaml` — Hedefler, görevler ve yeniden kullanılabilir değerler
  - `profiles/`
    - `staging.yaml` — İsteğe bağlı ayrı bir profil
  - `scripts/`
    - `check.ts` — Tür denetimli orkestrasyon
  - `commands/`
    - `deploy.ts` — Yerel komut kaydı ve uygulaması
- `package.json` — Sabitlenmiş Xec bağımlılığı ve tanıdık görev takma adları
- `pnpm-lock.yaml` — Kesin bağımlılık çözümlemesi
:::

Yapılandırmayı ve kilit dosyasını commit edin. Kimlik bilgilerini örneklerde, görev
argümanlarında veya kaynak kontrolünde değil, gizli bilgi sağlayıcısında veya süreç
ortamında tutun.

## Yürütmeden önce doğrulama {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

Doğrulama, yapılandırma ve görev tanımı hatalarını tespit eder. Bildirilen her ana
bilgisayara bağlanmaz, uzak izinleri doğrulamaz veya her betiği çalıştırmaz.
Başarılı bir şema denetimi bir dağıtım belgesi değil, hazırlık kanıtıdır.

`${cmd:...}` yapılandırmayı yüklerken kod çalıştırır ve bu nedenle tam olarak
gözden geçirilmiş dosyaya güven gerektirir. Bir gözlem yavaş olabilecekse, başarısız
olabilecekse veya bir etkiye sahip olabilecekse sabit yapılandırma ile birlikte
açık bir görev tercih edin.

:::note Sürüm kapsamı
Bu kılavuzlar Xec 0.13.0 sürümünü açıklamaktadır. Komut varsayılanları kayıtlı
CLI şemasını kullanır, `doctor` önerilen değişiklikleri doğrular ve iskele oluşturma
desteklenen görevleri ve profilleri üretir. Kalan yükleyici sınırlaması ve açık katı
kontrol için [yapılandırma doğrulama](./advanced/validation.md) sayfasına bakın.
:::

## Ayrıca Bakınız {#see-also}

- [Yapılandırma dosyası başvurusu](./config-file.md)
- [Hedefler](./targets/overview.md)
- [Görevler](./tasks/simple-tasks.md)
- [Profiller](./profiles/overview.md)
- [Yerel proje komutları](../commands/custom/creating-commands.md)
