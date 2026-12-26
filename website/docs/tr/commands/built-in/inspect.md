---
title: "inspect"
description: "Görevleri, hedefleri, değişkenleri, betikleri, komutları ve yerel çalışma zamanını inceleyin"
slug: "/tr/docs/commands/built-in/inspect"
locale: "tr"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect`, proje tanımlarını normal yapılandırma ve görev yöneticileri üzerinden okur. Seçilen kaynakları, çözümlenen değerleri ve yürütme planlarını görüntüler.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Kaynak türleri {#resource-types}

| Tür | İçerik | İsteğe bağlı ad |
| --- | --- | --- |
| `tasks` | Görev tanımları ve üstveriler | Görev adı |
| `targets` | Yapılandırılmış ana bilgisayarlar, kapsayıcılar, pod'lar ve yerel hedefler | Nitelikli veya yalın hedef adı |
| `vars` | Yapılandırma değişkenleri | Değişken adı |
| `scripts` | `.xec/scripts` altındaki dosyalar | Betik adı |
| `commands` | Yerleşik ve keşfedilen özel komutlar | Komut adı |
| `system` | Yerel çalışma zamanı ve ortam gözlemleri | Sistem kategorisi |
| `cache` | Modül önbelleği istatistikleri | `stats` veya `clear` |
| `all` | Proje kaynakları ve sistem gözlemleri | Kaynak adı filtresi |

`xec inspect` komutunu argümansız çalıştırmak bir Kit menüsü açar. Bunun için etkileşimli bir terminal gerekir. İptal işlemi geçerli incelemeyi kapatır. Boru hatları (pipes) ve CI için kaynak türünü açıkça seçin.

## Görevler ve yürütme planları {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain`, görev yöneticisinden adlandırılmış görevin yürütme planını ister ve bunu sonuç üstverilerine ekler. `--resolve`, özgün tanımın yanında ara değerleri (interpolated values) veya bir çözümleme hatasını da içerir.

## Hedefler {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Nitelikli bir tanımlayıcı, yapılandırılmış kapsamını seçer. Yalın bir ad, çeşitli hedef gruplarından girdiler görüntüleyebilir. Adlandırılmış hedef için `--validate`, tanımını çözümler ve herhangi bir çözümleme hatasını raporlar. Uzak bağlantıyı ölçmek için bir çalıştırma veya sağlık komutu kullanın.

## Değişkenler {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Değişken sonuçları saklanan değeri, türünü ve değer yerleştirme (interpolation) içerip içermediğini kapsar. `--resolve`, çözümlenen değeri veya hatasını üstverilere ekler.

## Betikler ve komutlar {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Betik incelemesi `.xec/scripts` dizinindeki yolları ve üstverileri raporlar. Komut incelemesi CLI'nin komut keşfini kullanır ve keşif hataları dahil olmak üzere hem yerleşik hem de özel tanımları raporlar.

## Yerel sistem {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Sistem kategorileri `runtime`, `os`, `hardware`, `environment`, `network`, `tools` ve `project` şeklindedir. Araç sürümleri, araçların gerçek yerel sürüm komutlarından alınır. Eksik araçlar kullanılamıyor olarak raporlanır. Aynı inceleme yolu geliştirme, test ve üretim ortamı ayarları altında çalışır.

`--explain`, metin modunda ayrıntılı sistem bilgilerini işler. Makine çıktısı yapılandırılmış sonucu korur.

## Modül önbelleği {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats`, bellek girdilerini, dosya sistemi girdilerini, boyutu ve önbellek dizinini raporlar. `clear`, modül yükleyici üzerinden önbelleğe alınmış modülleri açıkça kaldırır.

## Filtreleme ve çıktı {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter`, her kaynak adına ve verisine büyük/küçük harfe duyarsız bir JavaScript düzenli ifadesi uygular. `--format` seçeneği `table`, `tree`, `json` veya `yaml` seçer. Paylaşılan `--output` bayrağı, otomasyon için `text`, `json`, `yaml` veya `csv` seçer. JSON ve YAML çıktıları, üstveriler dahil olmak üzere eksiksiz kaynak kayıtlarını içerir.

| Seçenek | Etki |
| --- | --- |
| `-c, --config <path>` | Belirtilen yapılandırma dosyasını yükle |
| `-p, --profile <name>` | Bir yapılandırma profili seç |
| `-f, --filter <pattern>` | Adları ve verileri filtrele |
| `-r, --resolve` | Değer yerleştirme sonuçlarını dahil et |
| `-e, --explain` | Adlandırılmış görev planını veya ayrıntılı sistem görünümünü dahil et |
| `--validate` | Adlandırılmış hedef tanımlarını doğrula |
| `-v, --verbose` | Ek metin tanılamalarını dahil et |

## İlgili kılavuzlar {#related-guides}

- [Config](./config.md)
- [Görev yapılandırması](../../configuration/tasks/overview.md)
- [Özel komutlar](../custom/creating-commands.md)
