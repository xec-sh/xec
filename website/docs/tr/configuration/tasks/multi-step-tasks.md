---
title: "Çok Adımlı Görevler"
description: "Görevleri öngörülebilir sıralama, sınırlı paralellik, açık temizlik ve başarısızlık sonuçlarıyla birleştirin"
slug: "/tr/docs/configuration/tasks/multi-step-tasks"
locale: "tr"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Çok Adımlı Görevler {#multi-step-tasks}

Bir ardışık düzen (pipeline), tek bir işleme ait komutları koordine eder. Bir başarısızlıktan sonra sıradaki işleri durdurabilir ve açık temizlik adımlarını çalıştırabilir. Kalıcı bir işlem (transaction), otomatik servis geri alma (rollback) veya tam olarak bir kez teslimat (exactly-once delivery) sağlamaz.

Aşağıdaki düzeltilmiş yürütme sözleşmesi **Xec 0.13.0** sürümünde yer almaktadır. Yayımlanan 0.12.0 sürümü devralınan bazı varsayılanları kaybeder ve fail-fast sonrası `alwaysRun` adımlarını atlayabilir; bkz. [sürüm sınırı](./overview.md#version-boundary).

## Temel Çok Adımlı Yapı {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Adımlar varsayılan olarak sırayla çalışır. Bir sonraki komut yalnızca önceki komut tamamlandıktan sonra başlar. `timeout` toplam ardışık düzene değil, her bir komuta ayrı ayrı uygulanır.

## Adım Türleri {#step-types}

Bir adım `command`, `task` veya `script` seçeneklerinden tam olarak birini seçer:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Rapor dosyası projeye ait bir betiktir. İç içe geçmiş görevler parametreleri devralır, ardından eksik değerler için kendi varsayılanlarını uygular. Eksik zorunlu parametreler, döngüler ve on görevi aşan iç içe geçmeler açıkça başarısız olur. Betik argümanları Xec'in betik bağlamı üzerinden iletilen dizelerdir; iç içe geçmiş bir görev ise `args` değil parametreler alır.

## Yürütme kapsamı {#execution-scope}

Kapsayan görevin hedefi, ortam değişkenleri, çalışma dizini ve komut zaman aşımı adımlara ve iç içe görevlere aktarılır. `step.target` o adım için farklı bir hedef seçer; `step.env` görev ortamını geçersiz kılar ve çağıranın ortamı en yüksek önceliğe sahiptir. Bir adım kendi `workdir` veya `timeout` değerini tanımlamaz. Devralınan çağıran seçenekleri de iç içe görevin varsayılanlarına göre önceliklidir. Ayrı bir kapsam gerektiğinde ayrı bir üst düzey görev veya açık bir TypeScript yürütme tutamacı (handle) kullanın.

`step.targets` sınırlı komut dağıtımını (fan-out) destekler. Tek bir hedef, bir betik/iç içe görev adımı veya nesne tabanlı kurtarma işleyicileri ile birleştirilemez. Kurtarma işlemi başarısız olan makineye bağlı olduğunda hedef başına ayrı görevler oluşturun.

## Koşullu Yürütme {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Bir koşul mantıksal (boolean), sayı veya ifade dizesi olabilir; sayısal sıfır yanlıştır (false). Yanlış bir koşul, adımı atlandı olarak kaydeder. Hatalı biçimlendirilmiş bir ifade veya çözümlenemeyen bir değer başarılı bir atlama değil, hatadır. Koşullar yapılandırma ifade değerlendiricisini kullanır; rastgele JavaScript veya kabuk komutları çalıştırmaz.

## Kayıtlı çıktı {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register`, kırpılmış (trimmed) stdout çıktısını sonraki sıralı adımlar için `vars` içinde saklar. Bir JSON ayrıştırıcısı veya kalıcı bir yapay nesne (artifact) değildir. Boş çıktı da kaydedilebilir. Başarısız olan veya atlanan adımlar yeni bir değer sağlamaz. Saklanan metin `${cmd:...}` içerse bile veri olarak kalır. Paralel adımlar bağımlı çıktıları kaydedemez.

## Başarısızlık ve temizlik {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Proje `report` ve `fixture:release` görevlerini sağlamalıdır. Temizlik yalnızca bu işleme ait kaynakları hedeflemeli ve kurulum tamamlanmadığında da güvenli olmalıdır.

| Ayar | Etki |
| --- | --- |
| `failFast: true` (varsayılan) | İşlenmemiş bir başarısızlıktan sonra normal adımları başlatmayı durdurur |
| `failFast: false` | Başarısızlığı korurken normal adımlara devam eder |
| `onFailure: continue` veya `ignore` | Ardışık düzenin devam etmesi ve toplu başarı için bu başarısız adımı açıkça kabul eder; adım sonuçlarda başarısız olarak kalır |
| `onFailure: abort` | Fail-fast devre dışı olsa bile sıradaki normal adımları durdurur |
| `onSuccess: abort` | Bu başarılı adımdan sonra normal çalışmayı sonlandırır |
| `alwaysRun: true` | Normal çalışma durmuş olsa bile bu adımı çalıştırır |

Bir koşul değerlendirme hatası, bir hata işleyicisi tarafından başarılı bir koşul olarak kabul edilemez. Temizlik başarısızlığı da ardışık düzeni başarısız kılar. Sonuçlar kaynak sırasında, kararlı dizinler ve atlanma nedenleriyle korunur; böylece yinelenen görünen adlar başarısızlık sınıflandırmasını değiştirmez.

## Yeniden deneme ve kurtarma {#retry-and-recovery}

Bir `onFailure` nesnesi, **tek bir hedefteki tek bir komut** için `retry` ve `delay` belirtebilir. Yalnızca doğrulanmış sıfır dışı bir komut çıkışı yeniden denenir. Zaman aşımı, iptal edilmiş aktarım veya bilinmeyen sonuç körü körüne tekrarlanmaz. Görev yazarı yine de tamamlanmış başarısız bir komutu tekrarlamanın güvenli olduğundan emin olmalıdır.

Yeniden denemeler tükendikten sonra `onFailure.command` veya `onFailure.task` açık bir kurtarma eylemi çalıştırabilir. Bunlardan birini seçin. Sonucu ayrı olarak `recovery` şeklinde kaydedilir; başarılı bir temizlik bile özgün başarısız eylemi başarıya dönüştürmez. Kurtarma da başarısız olursa her iki hata da kullanılabilir kalır.

Bir dağıtım (deployment) için yeniden denemeye karar vermeden önce gerçek işlem durumunu inceleyin. Durum/geri alma sözleşmesi gerektiğinde [Pipeline API](../../ops/pipeline.md) veya sistemin yerel dağıtım sahibini kullanın; YAML zamanlaması tek başına bu sözleşmeyi sağlamaz.

## Paralel Yürütme {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Bunu yalnızca bağımsız işlemler için kullanın. Varsayılan paralellik sınırı 8'dir. Fail-fast sıradaki adımları durdurur ancak halihazırda başlatılmış olanları bekler. `alwaysRun` adımları, başlatılmış tüm normal işler tamamlandıktan sonra sıralı bir temizlik aşaması oluşturur ve temizliğin hâlâ çalışan bir işçiyle yarışmasını önler.

Süreç içi (in-process) betikler, iç içe bir görev aracılığıyla bile paralel bir ardışık düzende çalışamaz. Süreç/genel yan etkileri bir Promise ile izole edilemez. İzole program süreçleri için komut adımlarını kullanın veya eşzamanlılığın sahipliğini açıkça bir TypeScript programına bırakın.

## Ayrıca Bkz. {#see-also}

- [Görev sözleşmesi ve sürüm sınırı](./overview.md)
- [Komut ve betik görevleri](./simple-tasks.md)
- [Parametreler ve yapılandırma](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
