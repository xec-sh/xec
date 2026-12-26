---
title: "Görevlere Genel Bakış"
description: "Açık çalıştırma ve hata sözleşmelerine sahip adlandırılmış komutlar ve sınırlı işlem hatları"
slug: "/tr/docs/configuration/tasks/overview"
locale: "tr"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Görevlere Genel Bakış {#tasks-overview}

Bir işlemin kararlı bir proje komutuna sahip olması gerektiğinde görev kullanın: `xec run check`, `xec run build` veya `xec run report --format json`. Bir görev mevcut araçları adlandırır ve çalıştırılmalarını koordine eder. Onların derleme grafiğinin, önbelleğinin, şema taşıma kurallarının veya hizmet yaşam döngüsünün yerini almaz.

Örneğin Xec bu depoyu `.xec` komutları ve görevleri aracılığıyla yönetir; Turbo ise hâlâ paket derleme/test grafiğinin ve önbelleğinin sahibidir. Omnitron yönettiği uygulamaların sahibidir. Kendi otomasyonunuzu yazarken bu ayrımı koruyun.

## Sürüm sınırı {#version-boundary}

Yayımlanan **0.12.0** CLI sürümü görevleri destekler ancak yürütücüsünde önemli kusurlar vardır: YAML komut değerleri ham kabuk metni olarak eklenir, betik görevleri dry-run'ı yok sayar, fail-fast `alwaysRun` adımlarını atlayabilir ve işlem hattı (pipeline) varsayılanları kaybolabilir. Güvenilmeyen görev parametrelerini kabul etmek veya yan etkileri olan bir işlemi önizlemek için bu sürümü kullanmayın. Bu sürümde güvenilmeyen girdiler için uygun sınır, açık Core argüman dizileri kullanan bir TypeScript programıdır.

Aşağıdaki sözleşme **Xec 0.13.0** sürümünde mevcuttur. Bu parametre, önizleme ve temizleme garantilerine güvenmeden önce eski kurulumları yükseltin.

## Temel Görev Yapısı {#basic-task-structure}

Görevleri `.xec/config.yaml` içine yerleştirin:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Bu komutlar, CLI'ın projenin bağımlılıklarında sabitlendiğini ve paketin `typecheck` ile `test` betiklerini sağladığını varsayar. CLI dağıtıcısı aracılığıyla yalın bir görev adı da kullanılabilir; bir görev adının yerleşik veya proje komutuyla çakışabileceği durumlarda `xec run <name>` belirsizliği ortadan kaldırır.

## Görev Türleri {#task-types}

Bir görev tam olarak bir çalıştırma biçimi tanımlar:

| Biçim | Anlam |
| --- | --- |
| `command: string` | Yapılandırılmış değerlerin Core'un kaçış (escaping) sınırından geçirildiği güvenilir kabuk programı |
| `script: path` | Xec üzerinden yüklenen yerel JavaScript/TypeScript dosyası; değer satır içi kod değil, bir dosya yoludur |
| `steps: [...]` | Komutların, iç içe görevlerin ve betik dosyalarının sıralı veya sınırlı paralel işlem hattı |

Dallanma, tipli veri işleme, harici API'ler veya kesinti sonrasında durumunun uzlaştırılması gereken bir işlem için TypeScript betiği kullanın. Kendi seçeneklerine ve yardım metnine sahip özel bir CLI için dinamik bir [proje komutu](../../commands/custom/creating-commands.md) kullanın. YAML görevleri bilinçli olarak bu API'lerden daha küçüktür.

## Parametreler ve veri {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Sertleştirilmiş yürütücüde parametreler, ortam değerleri, gizli veriler, komut çıktısı ve kaydedilen adım çıktısı veri olarak kalır. `${cmd:...}` içeren bir değer yeniden çalıştırılmaz. Yalnızca yapılandırmada yazılmış değişken şablonları özyinelemeli olarak diğer bildirilen değişkenlere başvurabilir. Bu durum, güvenilmeyen bir yapılandırmayı güvenli hâle getirmez: içindeki düz komutlar ve betikler çalıştırılabilir koddur.

`XEC_VARS_NAME` gibi ortam geçersiz kılmaları, değişken referansları ve kaydetme/yeniden yükleme boyunca bile düz veri olarak kalır. Bunlar görev, profil veya eklenti tanımları ekleyemez. Ayrı bir profil YAML dosyası da ana yapılandırmayla aynı komut ikamesi güven kapısına (command-substitution trust gate) tabidir. Bu korumalar 0.13.0 sürümünde yer almaktadır.

Diziler ayrı argümanlara genişletilir ve düz tırnak işaretlerinin dışında yer almalıdır. Normal POSIX/PowerShell tırnaklı skaler değerler desteklenir. Karmaşık kabuk genişletmeleri, here-document'lar ve kaçışlı enterpolasyon konumları açıkça başarısız olur; bu mantığı bir betiğe taşıyın ve açık bir argüman dizisi kullanın.

## Çalıştırma kapsamı {#execution-scope}

Bir işlem hattı `target`, `workdir`, `env` ve komut `timeout` değerlerini adımlarına ve iç içe görevlerine aktarır. Açık bir adım hedefi miras alınan hedefi geçersiz kılar; çağıranın seçenekleri görev varsayılanlarını geçersiz kılar. Ortam iletimi yalnızca açık hedef/görev/adım/çağıran yapılandırmasını içerir. Yerel komutlar, yerel bağdaştırıcıda hâlâ yerel işlem ortamını miras alır.

Bir komut görevi, dağıtım (fan-out) için farklı `targets` sağlayabilir. Komutlar başlamadan önce her hedef çözümlenir; varsayılan eşzamanlılık sınırı 8'dir. Daha küçük veya daha büyük bir sınırlı dağıtım uygun olduğunda `maxConcurrent` değerini ayarlayın. `target` ve `targets` birbirini dışlar. Betik veya işlem hattı tanımlarında birden fazla hedef reddedilir; bunun yerine açık hedef bazlı görevleri çağırın.

Bir betik yerel olarak çalışır. Miras alınan komut varsayılanları betiğin `$target` tutamacını yapılandırır; `process.cwd()` değerini değiştirmez, `process.env` üzerinde değişiklik yapmaz, JavaScript'i uzak sunucuya taşımaz veya rastgele JavaScript koduna bir süre sınırı uygulamaz. İç içe betik görevleri de dahil olmak üzere işlem içi betik adımları paralel bir işlem hattında çalıştırılamaz.

## Tamamlanma ve hata {#completion-and-failure}

CLI, başarısız bir görev için sıfırdan farklı bir çıkış koduyla sonlanır. `TaskManager` API'si bir `TaskResult` döndürür; çağıranlar, çözümlenen bir promise'in başarıyı kanıtladığını varsaymak yerine `success` alanını incelemelidir.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

İşlem hattı sonuçları, adlar tekrarlansa veya adımlar eşzamanlı tamamlansa bile kaynak sırasını ve dizinlerini korur. Atlanan adımlar bir neden içerir. `alwaysRun`, bir hatadan sonra temizlik yapar; paralel bir işlem hattında hâlihazırda başlatılmış her adımın bitmesini bekler. Başarılı bir temizlik, başarısız işlemi başarıya dönüştürmez.

`failFast` kuyruktaki işleri durdurur; hâlihazırda çalışan işleri iptal etmez. Otomatik yeniden deneme, doğrulanmış sıfırdan farklı çıkış koduna sahip tek bir komutla sınırlıdır. Zaman aşımı veya kaybolan bir yanıt, bir etkinin gerçekleşmediğinin kanıtı değildir. Kritik işlemler için kurtarma, işleme özgü bir durum/sahiplik sözleşmesi gerektirir; genel bir görev işlem hattı kalıcı işlemler (transactions) veya otomatik geri alma sağlamaz.

## Önizleme {#preview}

Xec 0.13.0 sürümünde `xec run <task> --dry-run` görev biçimini doğrular ve betikleri yüklemeden, hedefleri çözümlemeden, koşulları değerlendirmeden veya çalıştırılabilir değer sağlayıcılarını yürütmeden yazılmış işlemleri gösterir. Yapılandırma yüklemesi sırasında komut veya gizli veri sağlayıcısı değerlendirmesi gerektiren değerler açık bir redde yol açar. Bunlar bilinmeyen olarak ele alınır, uydurma değerlerle değiştirilmez.

Önizlemenin başarılı olması, önizlemenin tamamlandığı anlamına gelir. Bu bir çalıştırma makbuzu veya bir hedefin erişilebilir olduğunun kanıtı değildir. Bu önizleme sözleşmesi için 0.13.0 veya sonraki bir sürümü kullanın.

## Kasıtlı sınırlar {#deliberate-limits}

Görev yürütücüsü `hooks`, `emits`, `on` üzerinden olay abonelikleri, `cache`, `schedule`, `template` veya `dependsOn` özelliklerini uygulamaz. Xec 0.13.0 bu anahtarları sessizce yok saymak yerine reddeder ve genel `TaskDefinition` tipi bunları duyurmaz (`@xec-sh/ops/config/types`). `TaskStep.parallel` da reddedilir; eşzamanlılık kapsayan göreve aittir. Uygulanmış olan `register`, adım `onSuccess` ve görev `onSuccess`/`onError` işleyicileri kullanılabilir durumdadır. Uygun olan yerlerde açık adımları, sahip olan işlem API'sini, harici bir zamanlayıcıyı ve derleme aracının önbelleğini kullanın.

`private` bir görevi normal listelemeden gizler. Bu bir yetkilendirme değildir: adını bilen bir çağıran görevi yine de çalıştırabilir.

## Ayrıca Bakınız {#see-also}

- [Komut ve betik görevleri](./simple-tasks.md)
- [İşlem hattı yürütme ve kurtarma](./multi-step-tasks.md)
- [`run` komutu](../../commands/built-in/run.md)
- [CLI, betikler, görevler veya kütüphane API'leri arasında seçim yapma](../../introduction/when-to-use.md)
