---
title: "Betik Yürütme Bağlamı"
description: "Komutların nerede çalışacağını seçin, betik argümanlarını okuyun ve yerel ile uzak etkileri açık tutun."
slug: "/tr/docs/scripting/basics/execution-context"
locale: "tr"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Betik Yürütme Bağlamı {#script-execution-context}

Bir betik yerel Xec işleminde çalışır. Komutları yerel olarak veya CLI tarafından seçilen SSH sunucusu, Docker konteyneri ya da Kubernetes pod'u üzerinde çalışabilir. Bu ayrım önemlidir: yerel bir dosyayı okumak ve bir sunucuda komut çalıştırmak birbirinden ayrı etkilerdir.

## `$target` ve `$` Arasındaki Farkı Anlama {#understanding-target-and-}

| Motor | Komutlarının çalıştığı yer |
| --- | --- |
| `$` | Xec'i çalıştıran yerel makine |
| `$target` | `xec run`, `xec on` veya `xec in` tarafından seçilen hedef |

`xec run inspect.ts`, `xec inspect.ts` ve `xec -e` her iki motoru da yerel makineye bağlar. `xec on hosts.staging inspect.ts`, `$target` motorunu yapılandırılmış SSH sunucusuna bağlar; `$` yerel kalır. Uzak bir hedef seçmek betiğin kendisini oraya taşımaz.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Başarısız olan uzak bir komut `$` üzerine geri düşmemelidir: bu, işlemi hangi makinenin alacağını değiştirir. Hatayı ele alın veya iş akışını durdurun.

## Genel Bağlam Değişkenleri {#global-context-variables}

Xec bir betiği yüklerken şu değerleri sağlar:

| Genel Değişken | Anlamı |
| --- | --- |
| `$` | Yerel çağrılabilir yürütme motoru |
| `$target` | Seçilen hedefe bağlı çağrılabilir yürütme motoru |
| `$targetInfo` | Hedef kimliği ve yapılandırması |
| `args` | Çalıştırılabilir dosya veya betik yolu olmadan betiğe iletilen argümanlar |
| `argv` | Yorumlayıcı, betik yolu, ardından betik argümanları |
| `__filename`, `__dirname` | Betiğin yerel dosyası ve dizini |

Bu genel değişkenler Xec çalıştırıcısına aittir. Düz `node inspect.ts` bunları sağlamaz. Her iki ortam için tasarlanan kütüphaneler, ortam genellerine bağımlı olmak yerine argüman olarak bir motor kabul etmelidir.

### Hedef Bilgileri {#target-information}

`$targetInfo.type` değeri `local`, `ssh`, `docker` veya `kubernetes` olur. `name` seçilen hedefi tanımlar; `host`, `container`, `pod` ve `namespace` ise ilgili hedef türü için isteğe bağlı meta verilerdir.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Bir betiğin önkoşullarını doğrulamak için kimliği kullanın. Tam `config` nesnesini günlüklemeyin: kimlik doğrulama ayarları içerebilir.

## Yardımcı Fonksiyonlar {#utility-functions}

Çalıştırıcı ayrıca `@xec-sh/ops` içinden `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` ve `csv` dahil olmak üzere yardımcı araçlar sağlar. Terminal yardımcıları arasında `log`, `echo`, `prism`, `kit` ve `spinner` bulunur.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Dosya sistemi yardımcıları, `$target` uzak olsa bile yerel makinede çalışır. `glob`, her platformda `/` ayırıcılarıyla çalışma dizinine göre göreceli yollar döndürür; `{ absolute: true }` yerel mutlak yollar döndürür. `*` bir dizin içinde eşleşir ve `**` dizinleri aşabilir. Eksiksiz genel bildirimler ve düzenleyici yapılandırması için [TypeScript kurulumu](./typescript-setup.md#type-definitions-for-global-context) sayfasına bakın.

## Birden Fazla Hedefle Çalışma {#working-with-multiple-targets}

Aynı betiği bildirilen bir hedefe karşı çalıştırın:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Betik içinde, bu seçim için amaçlanan komutlarda `$target` kullanın. Bir betik tek bir hedef türü gerektiriyorsa, değişiklik yapmadan önce uyumsuz bir seçimi reddedin:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Tek bir iş akışında bağımsız olarak yapılandırılmış birkaç hedef için [Core adaptörlerini](../../core/execution-engine/adapters/concept.md) veya bir [boru hattını](../../ops/pipeline.md) kullanın. Bir hedefi yeniden oluşturmak için başka bir CLI işlemi çağırmak yerine bunların bağlantı ve iptal sözleşmelerini yeniden kullanın.

## Parametre Ayrıştırma {#parameter-parsing}

Bir betik ham `args` alır. Sağlanan `parseArgs` basit bayrakları, `--key=value` çiftlerini ve konumsal argümanları işler:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Değerler dize veya mantıksal (boolean) olarak kalır. Etkilerden önce gerekli değerleri doğrulayın. Bir iş akışı tipli seçeneklere, yardım metnine veya tamamlamaya ihtiyaç duyduğunda, başka bir argüman ayrıştırıcı oluşturmak yerine Xec'in komut şemasıyla bir [proje komutu](../../commands/custom/creating-commands.md) tanımlayın.

`--watch` ve `--dry-run` gibi CLI'a ait bayraklar çalıştırıcı tarafından tüketilir. Bunları betiğe iletmek için `--` sonrasına yerleştirin: `xec run inspect.ts -- --dry-run`. Bu argümanı alan bir betik kendi prova (dry-run) davranışını uygulamalıdır.

## Bağlam Yalıtımı {#context-isolation}

Her CLI çağrısının kendi işlemi vardır. Xec, betik bittiğinde enjekte ettiği genel değişkenleri geri yükler. Betiği korumalı alana (sandbox) almaz veya `globalThis` üzerine atanan keyfi değerleri izlemez.

İzleme (watch) modu kodu aynı işlem içinde yeniden çalıştırır. Modül kapsamlı yardımcılar ve açık temizlik, çalıştırmalar arasında durum, zamanlayıcı veya kaynak sızmasını önler. Yalnızca güvendiğiniz betikleri ve içe aktarmaları çalıştırın.

## REPL Bağlamı {#repl-context}

Etkileşimli çalıştırıcıyı `xec run --repl` ile başlatın. Aynı yerel motorları ve yardımcı genel değişkenleri sağlar. `.help` ve `.clear` gibi Node REPL komutları JavaScript fonksiyonları değil, noktalı komutlardır.

```text
> await $`node --version`
> .help
> .clear
```

## Özel Bağlam Genişletme {#custom-context-extension}

Açık bir motor argümanı alan normal bir fonksiyonu tercih edin. Genel değişkenleri değiştirmeden içe aktarılabilir, test edilebilir ve yerel ya da uzaktan kullanılabilir:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Ortam Değişkenleri {#environment-variables}

Yerel komutlar yerel işlem ortamını miras alır. Uzak komut ortamını `.env()` ile açıkça bildirin; hedefin yerel değişkenlerinize veya araçlarınıza sahip olduğunu varsaymayın.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec bir yapılandırma dosyası seçmek için `XEC_CONFIG`, bir profil seçmek için `XEC_PROFILE` ve hata ayıklama çıktısı için `XEC_DEBUG` değişkenlerini okur. Yapılandırma geçersiz kılmaları `XEC_VARS_APP_NAME` gibi desteklenen veri yollarıyla sınırlıdır; bir ortam değişkeni bir görev komutunun yerini alamaz. Kesin yapılandırma sözleşmesi için [ortam değişkenleri](../../configuration/variables/environment.md) sayfasına bakın. Gizli bilgileri amaçlanan ortam veya gizli bilgi sağlayıcısı aracılığıyla iletin ve değerlerini komut dizelerinden ve günlüklerden uzak tutun.

## En İyi Uygulamalar {#best-practices}

- Değişiklik yapmadan önce hedefi ve argümanları doğrulayın.
- Yerel hazırlığı `$` üzerinde, seçilen hedef işlemlerini `$target` üzerinde tutun.
- Veriler için etiketli şablon enterpolasyonunu kullanın; kabuğa gerek olmadığında `args` ve `shell: false` ile `exec` kullanın.
- Hataları ve iptali koruyun. `.nothrow()` tamamlanmış bir komutun çıkış kodunu incelemeye izin verir; kayıp bir uzak işlemin hiçbir etkisi olmadığını kanıtlamaz.
- Oluşturduğunuz kaynakların sahipliğini üstlenin ve temizliklerini `finally` içinde `await` ile bekleyin.

## Tam Örnek {#complete-example}

Bu salt okunur inceleme seçilen hedefte Node gerektirir. Bir hedef hatası betiği sonlandırır; komutu asla yerel olarak yeniden denemez.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## İlgili kılavuzlar {#related-guides}

- [Taşınabilir betikler](../../introduction/portable-scripts.md)
- [TypeScript kurulumu](./typescript-setup.md)
- [Proje komutları](../../commands/custom/creating-commands.md)
- [Hata işleme](../../core/execution-engine/features/error-handling.md)
