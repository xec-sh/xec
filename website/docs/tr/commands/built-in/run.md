---
title: "run"
description: "Bir proje görevini, yerel bir JavaScript veya TypeScript programını ya da etkileşimli bir değerlendirmeyi çalıştırın"
slug: "/tr/docs/commands/built-in/run"
locale: "tr"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run`, adlandırılmış bir görevi seçer veya yerel bir JavaScript/TypeScript dosyasını yükler. Bir işlemin kendi seçeneklerine, yardım metnine ve yeniden kullanılabilir bir CLI arayüzüne ihtiyacı olduğunda bir [proje komutu](../custom/creating-commands.md) kullanın.

## Özet {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Geçerli projeye sabitlenmiş bir CLI için `pnpm exec xec` kullanın. `run`, Xec'i başlatan çalışma zamanı altında yürütülür; komut başına bir çalışma zamanı bayrağı üzerinden Node, Bun veya Deno seçmez.

## Bir dosya veya görev seçme {#choosing-a-file-or-task}

İçinde `.`, `/` veya `\` bulunan bir ad dosya yolu olarak ele alınır. Aksi takdirde Xec yapılandırılmış bir görev arar, ardından uzantısız mevcut bir dosyayı kontrol eder. Açıkça bir dosya seçmek için `./script` kullanın. JavaScript ve TypeScript dosyaları betik yükleyicisinden geçer; bu, genel amaçlı bir shebang veya rastgele ikili dosya yürütücüsü değildir.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Görev yapılandırmasındaki `script:` alanı da satır içi kaynak kodu değil, bir dosya yoludur.

## Seçenekler {#options}

| Seçenek | Davranış |
| --- | --- |
| `-e, --eval <code>` | Yerel JavaScript kodunu Xec'in betik bağlamıyla değerlendir |
| `--typescript` | Satır içi değerlendirme/REPL için TypeScript dönüştürmeyi etkinleştir; `.ts` dosyaları yükleyici tarafından işlenir |
| `--repl` | Etkileşimli değerlendiriciyi başlat |
| `--watch` | Bir betik dosyasını izle ve değişiklikte yeni bir süreçte yeniden çalıştır |
| `-p, --param <key=value>` | Adlandırılmış görev parametresi; birden çok parametre için tekrarlayın |
| `-c, --config <path>` | Proje dosyası keşfi yerine açık bir görev yapılandırma dosyası seç |
| `--dry-run` | Güçlendirilmiş `main`: programları veya yürütülebilir yapılandırma değerlerini yüklemeden/değerlendirmeden önizle |
| `--verbose`, `--quiet` | Komut tanılamalarını kontrol et |

İzleme modu, adlandırılmış görevlere veya `--eval` seçeneğine değil, dosya yürütmeye uygulanır. Programı yeniden çalıştırır; uygulama sahipliği, sağlık kontrolleri veya geri alma sağlamaz. Bu güvenceler önemli olduğunda uygulamanın çalışma zamanı sahibini kullanın.

Genel çıktı biçimi bayrakları, rastgele betik `console.log` çıktısını yapılandırılmış JSON'a dönüştürmez. Otomasyon için tasarlanan bir program kendi kararlı, makine tarafından okunabilir sonucunu üretmeli ve başarısızlık için sıfır olmayan bir çıkış kodu kullanmalı veya hata fırlatmalıdır.

## Betik argümanları {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

`--` ayırıcısı, betiğe özgü bayrakların Xec tarafından tüketilmesini önler. Betik, kalan dizeleri `args` ve betik bağlamı aracılığıyla alır; Xec bir uygulama argüman şeması çıkarmaz.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Betikler, bir SSH/kapsayıcı/pod komut hedefi seçtiklerinde bile yerel olarak çalışır. Yalnızca o hedef üzerinden çağrılan komutlar orada yürütülür. Rastgele dosya sistemi ve HTTP işlemleri yerel JavaScript sürecinde kalır.

## Görev parametreleri {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Değerler mantıksal ifadeleri (boolean), sayıları ve geçerli JSON'u tanır. Kabuk tırnaklama kuralları hâlâ geçerlidir; JSON dizeleri, kabuk tarafından tırnaklanmış argümanın içinde çift tırnak gerektirir. Noktalı adlar iç içe nesneler oluşturmak yerine değişmez anahtarlar olarak kalır. Açık `-p` çiftleri, sondaki görev belirteçlerinden ayrıştırılan parametrelere göre önceliklidir. Adlandırılmamış görev argümanları reddedilir.

Görevin parametre tanımı gerekli değerleri, varsayılanları, türleri ve sınırları denetler. İletilen bir parametre, içeriğinin kabuk kaynağı olarak ele alınması için izin vermez. Bkz. [görev parametreleri](../../configuration/tasks/simple-tasks.md#parameters).

## Önizleme ve sürüm sınırı {#preview-and-release-boundary}

Yayımlanan **0.12.0** sürümü betik/eval yürütme için dry-run'a uymaz ve güvenli olmayan ham YAML komut değer yerleştirmesine sahiptir. Bu sürümün dry-run özelliğini etkisiz garantisi olarak kullanmayın veya YAML komutlarına güvenilmeyen girdi geçirmeyin.

**Xec 0.13.0** sürümünde `--dry-run`; betikleri yüklemez, satır içi kodu değerlendirmez, REPL başlatmaz, görev hedeflerini çözümlemez, koşulları çalıştırmaz veya gizli bilgi sağlayıcılarını başlatmaz. Yapılandırma `${cmd:...}` veya bir gizli bilgi sağlayıcı değeri gerektiriyorsa, bu yapılandırma daha önce güvenilir kabul edilmiş olsa bile önizleme açık bir bilinmeyen değer nedeniyle başarısız olur. Görev önizlemeleri, değerleri değerlendirilmemiş olarak yazılmış işlemleri gösterir. Bunlar yürütme makbuzları, hedef hazırlık kontrolleri veya simüle edilmiş bir geri alma değildir.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Yeni davranışa güvenmeden önce bu düzeltmeleri içeren sürümün kurulu olduğunu doğrulayın.

## Hatalar ve sonuçlar {#errors-and-results}

Başarısız bir görev CLI'nin başarısız olmasına neden olur. Tamamlanan bir komutun sıfır olmayan çıkış kodu korunur. İptal veya kaybolan bildirim bilinmeyen bir sonuç bırakabilir; bir yan etkiyi yeniden denemeden önce altta yatan işlemi inceleyin.

Kütüphane çağrıcıları `TaskManager.run()` kullanır ve `TaskResult.success` değerini inceler. Görev hatası, bir Promise olarak reddedilmek yerine sonuç olarak döndürülebilir. Bir hatayı yakalayıp normal şekilde çıkan bir betik, çağrıcısına başarı bildirmiş olur.

`run`, `RunCommand`, `TaskManager`, `TaskExecutor` ve paylaşılan `ScriptLoader` bağdaştırıcısı tarafından uygulanır. Yapılandırma ve görevler `@xec-sh/ops` içinde yer alır; ayrı bir `ScriptRunner` veya CLI'ye özgü yinelenen bir yapılandırma motoru yoktur.

## Ayrıca Bkz. {#see-also}

- [Görevler](../../configuration/tasks/overview.md)
- [CLI, betikler ve kütüphane API'leri](../../introduction/when-to-use.md)
- [Proje komutları](../custom/creating-commands.md)
- [Komut referansı](../cli-reference.md)
