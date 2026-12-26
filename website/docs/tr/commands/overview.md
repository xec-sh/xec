---
title: "Komut Sistemine Genel Bakış"
description: "Yerleşik komutlar, betikler, görevler veya yerel proje komutları arasından seçim yapın"
slug: "/tr/docs/commands/overview"
locale: "tr"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Komut Sistemine Genel Bakış {#command-system-overview}

Xec, bir projeye yerel ve uzak yürütme için tek bir operatör arayüzü sunar.
Tek bir işlem için yerleşik bir komutla başlayın. Yeniden kullanılabilir
orkestrasyonu TypeScript'te veya yapılandırmada tutun ve kendi argümanlarına,
seçeneklerine ve yardım metnine ihtiyaç duyduğunda yerel bir komut tanımlayın.

## Arayüz seçimi {#command-types}

| İhtiyaç | Arayüz | Örnek |
| --- | --- | --- |
| Yapılandırılmış bir SSH ana bilgisayarını incelemek | Yerleşik komut | `xec on hosts.staging node --version` |
| Adlandırılmış bir adımlar dizisini yeniden kullanmak | Yapılandırma görevi | `xec run check` |
| Tiplenmiş sonuçlara göre dallanmak veya kurtarma uygulamak | TypeScript betiği | `xec run .xec/scripts/check.ts` |
| Doğrulanmış bir proje işlemi sunmak | Yerel proje komutu | Tanımladıktan sonra `xec deploy --help` |
| Yürütmeyi başka bir uygulamaya gömmek | Core/Ops kütüphanesi | API'yi o uygulamada içe aktarmak |

Projeler `deploy`, `build`, `test` ve `release` komutlarını tanımlar. Yerel
seçeneklere ve kurtarma mekanizmasına sahip bir pnpm sürüm yayını için
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
işlevini yeniden kullanın. Mevcut derleme araçları kendi paket grafiklerini ve
önbelleklerini koruyabilir.

## Yerleşik komutlar {#1-built-in-commands}

| Komut | Amaç |
| --- | --- |
| [run](built-in/run.md) | Bir betik, görev, satır içi program veya REPL çalıştırır |
| [on](built-in/on.md) | SSH ana bilgisayarlarında yürütür |
| [in](built-in/in.md) | Bir konteyner veya Kubernetes podu içinde yürütür |
| [copy](built-in/copy.md) | Kaynak ve hedef yollar arasında aktarım yapar |
| [forward](built-in/forward.md) | Bir portu yönlendirir |
| [logs](built-in/logs.md) | Hedef günlüklerini okur veya takip eder |
| [watch](built-in/watch.md) | Dosya değişikliklerinden sonra tanımlanmış bir eylemi çalıştırır |
| `docker` | Paylaşılan Docker API üzerinden Docker kaynaklarını yönetir |
| [config](built-in/config.md) | Yapılandırmayı inceler ve düzenler |
| [inspect](built-in/inspect.md) | Hedefleri, görevleri ve proje üst verilerini inceler |
| [secrets](built-in/secrets.md) | Bir gizli bilgi sağlayıcısı aracılığıyla değerleri yönetir |
| [new](built-in/new.md) | Bir proje, betik, komut, görev veya profil taslağı oluşturur |
| [doctor](built-in/doctor.md) | Yerel yürütme ortamını inceler |
| [completion](built-in/completion.md) | Kabuk otomatik tamamlama çıktısı üretir |

Yerel terminalin, CI'ın ve yapay zeka ajanlarının aynı sürümü kullanması için
sabitlenmiş kurulumu (örneğin `pnpm exec xec`) kullanın. Kurulu komutun `--help`
çıktısı o sürüm için seçenek referansıdır.

## Komut yapısı {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Kök bayraklar komuttan önce gelir. `--config`, `--profile` ve `--dry-run` evrensel
kök kontrolleri değil, komuta özgü seçeneklerdir. `--`, bir betiğin kendi
argümanlarını Xec seçeneklerinden ayırır.

### Komut çözümleme {#command-resolution}

Kayıtlı bir komut o ada sahip değilse, bir görev kendi adıyla (`xec check`) da
çağrılabilir. `xec run check` ise görev niyetini açıkça belirtir. Yerleşik ve
dinamik komutlar, görev kısayoluna göre önceliklidir. Yerel bir çalıştırılabilir
dosyayı belirsizlik olmadan çalıştırmak için `xec -- <executable> [arguments]`
biçimini kullanın. Güncel kaynak kod bu biçim için harfiyen argv değerini korur
ve proje keşfini atlar; uzak yürütme ise açık bir `on`, `in` veya görev hedefi
gerektirir.

## Yerel proje komutları {#command-development}

`.xec/commands/` dizini altına JavaScript veya TypeScript dosyaları yerleştirin.
`command(program)`, `setup(program)` veya varsayılan bir kayıt işlevi dışa
aktarın. Sağlanan Commander programı ile argümanları, seçenekleri, alt komutları
ve eylemleri kaydedin. Bu şema ayrıştırmayı ve otomatik üretilen yardım metnini
sağlar; arkasına bir yönlendirme komutu ve ikinci bir ayrıştırıcı eklemeyin.

Proje kodu Xec betik globallerini ve genel Core/Ops API'lerini kullanabilir. Xec'in
özel CLI temel sınıflarını içe aktarmayın. Kayıt ve keşif için
[özel komutlar](custom/creating-commands.md) sayfasına bakın.

## Hedefler ve eşzamanlılık {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Paralel yürütme {#parallel-execution}

`on` varsayılan olarak sıralıdır; bağımsız işlemler için sınırlı paralellik talep
edin. Çağıran kabuğun hedef kalıplarını genişletmemesi için bunları tırnak içine
alın. `hosts.staging`, `containers.worker` ve `pods.api` gibi tam nitelikli adlar
belirsizliği önler. Kopyalama komutu üç ayrı argüman olarak kaynak, hedef ve varış
noktası değil, iki uç nokta alır.

## Planlar, çıktı ve hata {#error-handling}

### Önizleme {#dry-run-mode}

Uygun olduğunda bir etkiden önce komutun desteklenen `--dry-run` seçeneğini
kullanın. Bu, rastgele kodlar için bir korumalı alan değil, o komutun sahip olduğu
bir önizleme sözleşmesidir. Güncel kaynak kod, desteklenen deneme çalıştırmaları
sırasında yükleme zamanı komut değerlendirmesini reddeder; yayınlanmış 0.12.0
sürümü bu korumaların tümünü içermez.

### Çıktı ve çıkış durumu {#exit-codes}

Makine tarafından okunabilir çıktı da komuta özgüdür. Örneğin,
`xec config --output json validate` tek bir doğrulama belgesi döndürür. Genel bir
çıktı bayrağı, bir betiğin rastgele stdout çıktısını yapılandırılmış bir makbuza
dönüştüremez.

Kaybolan bir SSH yanıtı veya yerel zaman aşımı, uzak etkinin hiç gerçekleşmediğini
kanıtlamaz. Yeniden denemeden önce aynı işlemi ve hedef durumunu inceleyin.
İşlenen hatalar ve iptal durumu için [çıkış kodları](cli-reference.md#exit-codes)
bölümüne bakın.

## Ayrıca Bakınız {#see-also}

- [CLI referansı](./cli-reference.md)
- [Yapılandırma](../configuration/overview.md)
- [Özel komutlar oluşturma](./custom/creating-commands.md)
- [Taşınabilir betikler](../introduction/portable-scripts.md)
