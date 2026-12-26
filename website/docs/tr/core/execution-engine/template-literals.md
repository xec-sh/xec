---
sidebar_label: "Şablon Dizgileri"
title: "Şablon Dizgisi (Template Literals) API"
description: "Güvenilir komut sözdizimini açık kabuk ve argv sözleşmeleriyle argüman verisinden ayrı tutun"
slug: "/tr/docs/core/execution-engine/template-literals"
locale: "tr"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# Şablon Dizgisi (Template Literals) API {#template-literals-api}

Etiketli bir şablon (tagged template), yazdığınız komutu çalışma zamanında alınan değerlerden ayırır. Değişmez kısımlar güvenilir program sözdizimidir; yerleştirilen değerler ise argümanlardır. Değerler bir kullanıcıdan, yapılandırmadan, dosyadan, API'den veya başka bir komuttan geldiğinde bu sınırı koruyun.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Bu örnek POSIX araçlarını kullanır. Yürütme hedefinde bulunan araçları seçin; güvenli değer yerleştirme, kabuk sözdizimini veya programları taşınabilir kılmaz.

## Temel Kullanım {#basic-usage}

Bir şablon bir kabuk programıdır. Değişmez metnindeki `|`, `&&` ve `>` gibi işleçler seçilen kabuk tarafından yorumlanır. Değer yerleştirilmiş bir ifadenin içindeki işleçler veri olarak kalır.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Çağrılan program desteklediğinde açık bir `--` ayırıcısı kullanın. Kaçış işlemi bir değerin kabuk kaynak koduna dönüşmesini engeller; ancak bir programın `--delete` gibi bir argümanı seçenek olarak ele almasını durduramaz.

## Otomatik Kaçış {#automatic-escaping}

Tırnaklama hedef kabuğu izler: POSIX tek tırnaklı sözcükler, PowerShell düz dizeleri veya desteklenen `cmd.exe` kodlaması. Kabuk, argümanın kendisinden çıkarım yapılarak değil, motor veya hedef yapılandırması aracılığıyla seçilir.

**Sürüm sınırı:** çevreleyen tırnak işleme ve aşağıdaki hata durumunda kapanma (fail-closed) kuralları yayımlanmış 0.12.0 sürümünde değil, **Xec 0.13.0** sürümündeki düzeltmelerdir. 0.12.0 sürümünde skaler yerleştirmeleri düz tırnakların dışına koyun; tam olarak rastgele veriler gerektiğinde açık `shell: false` argüman dizileri kullanın.

Xec 0.13.0 sürümünde normal POSIX ve PowerShell tırnaklı skaler değerler de desteklenir. Yalnızca bir argümanı kaçırmak amacıyla tırnak eklemeyin; Xec bunu zaten yapar.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Karmaşık kabuk açılımları, here-document blokları, ANSI-C tırnaklı sabitler ve bir kaçış karakterinden sonraki veya bir yorum içindeki değer yerleştirmeleri, bir şablon değer içerdiğinde reddedilir. Tırnak içine alınmış diziler reddedilir çünkü tek bir tırnaklı sözcük birden fazla argümanı temsil edemez. Bir işlemi ayrı olarak çözümleyin veya açık argüman dizileriyle bir betik kullanın; güvenilmeyen girdiler için reddi `.raw` ile aşmaya çalışmayın.

`cmd.exe` yüzde açılımı, gecikmeli açılım ve satır sonları, çağrı modları genelinde şapka (`^`) tırnaklamasıyla güvenilir şekilde etkisiz hale getirilemez. Sertleştirilmiş `main` dalı bu yerleştirilen değerleri ve düz `cmd` tırnakları içindeki değer yerleştirmeyi reddeder. Doğrudan `argv` yürütmesi uygun yoldur. İşletim sistemi argüman dizeleri NUL baytı içeremediği için NUL baytları reddedilir.

## Kabuk olmadan doğrudan argümanlar {#direct-arguments-without-a-shell}

Elinizde bir çalıştırılabilir dosya ve bir argüman dizisi olduğunda genel komut nesnesini kullanın:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Bu, bir kabuk ayrıştırıcısı olmadan argüman sınırlarını korur. Çağrılan program kendi seçeneklerini ve girdisini yine de yorumlar; bu anlambilimi ayrıca doğrulayın. Uzak bir bağdaştırıcının aktarımı için `argv` kodlaması yapması gerekebilir; bu nedenle her uzak protokolün yerel `argv` sunduğunu varsaymak yerine hedef sözleşmesine başvurun.

## Veri Türleri ve İşlenişleri {#data-types-and-their-handling}

| Değer | Temsil |
| --- | --- |
| Dize (String) | Tek bir kaçırılmış argüman |
| Sayı veya mantıksal değer | Metinsel değeri |
| Dizi (Array) | Ayrı kaçırılmış argümanlar; boş bir dizi hiç katkıda bulunmaz |
| Düz nesne | Tek bir argüman olarak JSON metni |
| `null` veya `undefined` | Konumunu koruyan tek bir boş argüman |
| Promise/thenable | İşlenmeden önce beklenir (await) |
| Yürütme sonucu | Kırpılmış metin çıktısı |

Dönüş değerini kullanmak için bir işlevi çağırın; bir işlev referansını yerleştirmek onu çağırmaz. Komut girdisi olarak serileştirilemeyen nesnelerden kaçının: döngüsel nesneler dize temsillerine geri dönebilir ki bu yararlı bir veri sözleşmesi değildir.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Bir bayrağı atlamak için `undefined` kullanmayın: boş bir argüman ekler. Yalnızca gerçekten gereken argümanlardan oluşan bir dizi oluşturun.

## Promise ve Eşzamansız Değerler {#promises-and-async-values}

Döndürülen bir komut sonucu, bir sonraki işlemde veri olarak kalır:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Promise değerleri komut başlamadan önce beklenir. Bir girdi Promise'i oluşturmanın kendisi işi başlatabilir; bu nedenle bir şablonun tembel (lazy) yapısı, girdilerini oluşturmak için kullanılan tüm kodların etkisiz bir önizlemesi değildir.

## Ham Mod - Kaçış Olmadan {#raw-mode---without-escaping}

`$.exec(command)` güvenilir tam bir komut dizesi kabul eder. `$.raw`, değerleri olduğu gibi ekleyen etiketli bir şablondur. Her ikisi de girdilerine kasıtlı olarak kabuk programı yetkisi verir.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Bu dizeleri kullanıcı parametreleri, API yanıtları, gizli bilgiler veya komut stdout çıktısıyla oluşturmayın. Yerel bir yapılandırma dosyası yalnızca diskte bulunduğu için otomatik olarak güvenilir değildir. Sertleştirilmiş `main` içindeki YAML görev komutları aynı Core sabit/veri sınırını kullanır; çözümlenen her değeri `.raw` kaynağına dönüştürmezler.

## Ortamla Çalışma {#working-with-environment}

Komut API'si üzerinden açık ortam değişkenleri geçirin:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Kimlik bilgileri için hedefin ortam/stdin sözleşmesini kullanın ve tanılama sansürlemesi (redaction) için gizli bilgileri kaydedin. Kaçış, sansürleme değildir: gizli bir bilgiyi bir argümana koymak, kabuk onu kod olarak çalıştıramasa bile süreç üst verileri aracılığıyla açığa çıkarabilir.

## Şablon Dizgilerinde Hata Yönetimi {#error-handling-in-template-literals}

Komutlar varsayılan olarak hata durumunda reddedilir (reject). `.nothrow()`, tamamlanmış bir komut sonucunu incelemenizi sağlar; `ok` veya `exitCode` alanlarını kontrol edin. Aktarım kaybını veya onaylanmamış iptali başarıya dönüştürmez.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Tamamlanması önemli olan komutu bekleyin (`await`). Kayıp bir onay, uzak bir işlemin hiçbir şey yapmadığının kanıtı değildir ve bir komutu tekrarlamak işleme özgü bir karar gerektirir.

## Şablon Dizgilerinde Hata Ayıklama {#debugging-template-literals}

Ayrıntılı (verbose) mod ve `command:start` olayları yürütmeyi açıklar. Bunlar kuru çalıştırma (dry-run) API'leri değildir. `ProcessPromise.toString()` çözümlenmiş bir komut planını ortaya koymaz. İncelenebilir otomasyon için saf girdi/plan doğrulamasını yürütmeden ayırın ve yan etkili sağlayıcıları önizleme yollarının dışında tutun.

## Ayrıca Bakınız {#see-also}

- [Yerel kabuk yapılandırması](../../targets/local/shell-config.md)
- [Taşınabilir betikler](../../introduction/portable-scripts.md)
- [Görev değeri ve önizleme sözleşmesi](../../configuration/tasks/overview.md)
- [Yürütme hataları](./features/error-handling.md)
