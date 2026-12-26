---
title: "new"
description: "Çalıştırılabilir proje, betik, komut, görev ve profil başlangıç şablonları oluşturun"
slug: "/tr/docs/commands/built-in/new"
locale: "tr"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` sahip olduğunuz ve incelediğiniz küçük bir başlangıç noktası iskelesi oluşturur. Bir uygulamayı dağıtmaz veya bir uzantı çalışma zamanı kaydetmez.

:::note Xec 0.13.0 iskele oluşturma
Örnekler Xec 0.13.10 kullanır. Sürüm 0.12.0 daha eski proje, görev ve profil şablonlarına, etkisiz bir uzantı oluşturucuya ve vaat ettikleri davranışı uygulamayan seçeneklere sahiptir. Mevcut kaynak bu başlangıç şablonlarını düzeltir, desteklenmeyen önizlemeleri reddeder ve `--from` ile etkisiz `new --profile` seçeneğini kaldırır. 0.12.0 sürümünde açıkça gözden geçirilmiş yapılandırma kullanın.
:::

## Özeti {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argümanlar {#arguments}

Desteklenen türler `project`, `script`, `command`, `task` ve `profile` şeklindedir. Etkileşimli bir uçbirimde atlanan seçimler sorulur. Bir veri yolu (pipe) veya CI içinde türü ve adı açıkça belirtin; `new project` geçerli dizini başlatabilir.

## Seçenekler {#options}

| Seçenek | Kapsam |
| --- | --- |
| `-d, --desc <text>` | Yapıt açıklaması |
| `-f, --force` | Adlandırılmış mevcut yapıtı açıkça değiştir |
| `-m, --minimal` | Örnek betik ve belgeler olmadan proje |
| `--skip-git` | Proje için Git başlatma |
| `--advanced` | Genişletilmiş betik/komut veya çok adımlı görev/yerel hedef profili |
| `--js` | Betik/komut için TypeScript yerine JavaScript oluştur |
| `-c, --config <path>` | `new task` veya `new profile` tarafından düzenlenen açık dosya |

Şablon indirme veya profil etkinleştirme işlemi yoktur. Mevcut kaynak herhangi bir şey yazmadan önce `--dry-run` ve metin dışı `--output` seçeneklerini reddeder: gerçeğe uygun genel bir iskele önizlemesi veya yapılandırılmış çıktı üretemez. Benimsemeden önce bir başlangıç şablonunu incelemek için yalıtılmış bir dizinde oluşturun.

## Bir projeyi başlatın {#project-creation}

`pnpm add` öncesinde, oluşturulan projede [pnpm 12 kayıt defterini](../../introduction/installation.md#project-installation) yapılandırın.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

Mevcut bir Node projesinde komut, geçerli proje dizinini ve meta verilerini kullanır. Algılanan dizini gözden geçirin; `package.json` zaten mevcut olduğunda bir ad geçirmek iç içe bir proje oluşturmaya zorlamaz. `--force` o projenin Xec yapılandırmasının değiştirilmesine yetki verir.

Standart iskele çalıştırılabilir bir `hello` görevi ile Node'u inceleyen ve `hello` görevini çağıran bir `check` dizisi içerir. Minimal mod küçük yapılandırmayı korur. Komut sizin yerinize bağımlılıkları yüklemez.

:::filetree{title="Standart proje"}
- `.xec/`
  - `config.yaml` — Çalıştırılabilir görev tanımları
  - `.gitignore` — Oluşturulan yerel yapıt dışlamaları
  - `scripts/`
    - `example.ts` — Yerel betik örneği
  - `commands/` — Yerel proje komutları
- `package.json` — Yeni proje meta verileri ve komut türleri
- `README.md` — Kullanım; mevcut README içeriği korunur
:::

### Git başlatma {#git-integration}

Etkileşimli bir uçbirimde `--skip-git` sağlanmadığı sürece Git başlatma teklif edilir. Etkileşimsiz iskele oluşturma Git'i başlatmaz. Mevcut kaynak yalnızca onaylandıktan sonra `git init` çalıştırır; çalışma ağacını hazırlamaz (stage) veya bir commit oluşturmaz. Oluşturulan içeriği gözden geçirin ve kendiniz commit edin.

## Betikler {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Betik dosyaları {#file-permissions}

Betikler `.xec/scripts/` altına yazılır ve çalıştırılabilir olarak işaretlenir. Temel başlangıç şablonu yerel gözlemler gerçekleştirir. Gelişmiş başlangıç şablonu kendi `--env`, `--dry-run` ve `--verbose` argümanlarını ayrıştırır. Development yerel hedefi seçer; staging/production karşılık gelen yapılandırılmış SSH hedefini gerektirir ve asla yerel yürütmeye geri düşmez. Yeniden deneme yalnızca eşgüçlü (idempotent) çalışma zamanı kontrolünü kapsar.

Mevcut kaynakta önizlemesi yapılandırma komutu değerlendirmesine izin vermez ve çalışma zamanı kontrolünü yürütmez. Etki veya daha fazla yeniden deneme davranışı eklemeden önce incelemeniz gereken sıradan bir program olmaya devam eder.

## Yerleşik komutlar {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Komutlar `.xec/commands/` altına yazılır ve Commander üzerinden kaydedilir. Gelişmiş örnek, alt komutları ve açık onayı gösterir. Örnek oluşturma/silme eylemleri gösterim amaçlıdır; bir envanteri kalıcı hale getirmezler. Komutu bir uygulama API'si olarak sunmadan önce bunları gerçek sahip olunan işlemle değiştirin.

Hiçbir uzantı bildirimi, özel CLI temel sınıfı veya ikinci bir iletme ayrıştırıcısı gerekmez. Bkz. [yerleşik komut geliştirme](../custom/creating-commands.md).

## Görevler ve profiller {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Görevler ve profiller proje dosyasına veya açıkça seçilen `--config` dosyasına eklenir. Mevcut adlandırılmış girdilerin değiştirilmesi için `--force` gerekir. Oluşturulan yapılandırma kaydedilmeden önce doğrulanır ve açıklamalar noktalama işaretleri veya yeni satırlar içerse bile düz YAML verisi olarak kalır.

Gelişmiş görev bildirilmiş bir dize parametresine, bir görev ortamı eşlemine ve iki yerel komut adımına sahiptir. Zamanlama, olay kancaları (hooks), otomatik dağıtım veya geri alma icat etmez.

### Profiller {#profile-creation}

Gelişmiş profil yerel hedef `NODE_ENV` ekler; var olmayan bir temel profile veya uzak sunucuya başvurmaz. Son örnek POSIX ortam atama sözdizimini kullanır.

## Desteklenmeyen uzantılar {#extension-creation}

`new extension` artık Xec'in bir uzantı yükleyicisi olmadığı için dosya oluşturmadan önce başarısız olur. Eski bir `extensions` yapılandırma anahtarı da sağlayıcı başlatılmadan veya komut ikamesinden önce reddedilir. Bunun yerine yerleşik komutları, açık görevleri veya normal içe aktarılan paketleri kullanın.

## Doğrulama ve başarısızlıklar {#validation}

Adlar yol ayırıcıları içeremez. Proje adları harfler, rakamlar, kısa çizgiler ve alt çizgiler kullanır; betik adları ek olarak noktalara izin verir; komut/görev/profil adları ek olarak iki nokta üst üsteye izin verir. Geçerli dizin, keyfi bir yol kaçışı değil, açık bir proje başlatma durumudur.

### Başarısızlıklar {#error-handling}

Etkileşimsiz bir süreçte hiçbir istemin kabul edildiği varsayılmaz. Geçersiz girdi, desteklenmeyen özellikler ve reddedilen üzerine yazmalar başarısız bir durum üretir. [Paylaşılan çıkış kodu sözleşmesine](../cli-reference.md#exit-codes) bakın; yapıta özgü sayısal kodlar vaat edilmez.

## Ayrıca Bkz. {#see-also}

- [Run](./run.md)
- [Yapılandırma düzenleme](./config.md)
- [Yerleşik komut geliştirme](../custom/creating-commands.md)
- [Kurulum](../../introduction/installation.md)
