---
title: "Komut Yapısı"
description: "Yerleşik CLI komutlarının nasıl yapılandırıldığı ve yönlendirildiği"
slug: "/tr/docs/commands/custom/command-structure"
locale: "tr"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Komut Yapısı {#command-structure}

CLI'nin yerleşik komutlarının nasıl bir araya getirildiği ve bir çağrının
bunlara nasıl ulaştığı. Bu belge iç yapı dokümantasyonudur — kendi
komutlarınızı yazmak için buradaki hiçbir bilgi gerekli değildir; bunun için
[Komut Oluşturma](./creating-commands.md) sayfasına bakın.

## Kaynak Düzeni {#source-layout}

- `apps/xec/src/main.ts` — program kurulumu ve çağrı yönlendirmesi
- `apps/xec/src/utils/command-manifest.ts` — yerleşik komutların adları,
  açıklamaları ve takma adları
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  seçenek bağlantıları
- `apps/xec/src/commands/*.ts` — her yerleşik komut için bir modül
- `apps/xec/src/utils/cli-command-manager.ts` — `.xec/commands/` dizininden
  dinamik komutların keşfi ve yüklenmesi

## Komut Manifestosu {#the-command-manifest}

`xec --help`, her komut için yalnızca bir ad ve tek satırlık bir açıklamaya
ihtiyaç duyar — gerçek uygulamalara değil. Manifesto, her uygulamayı ve
bağımlılıklarını önceden içe aktarmadan yardım çıktısının ihtiyaç duyduğu
üst veriyi taşır. Bir komutun modülü yalnızca o komut gerçekten çağrıldığında
içe aktarılır:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Manifesto ile gerçek modüller arasındaki sapmalar, her modülü yükleyen ve
ikisi uyuşmazsa başarısız olan `apps/xec/test/command-manifest.test.ts`
tarafından yakalanır.

Başlangıçta `registerBuiltInCommands()` (`main.ts` içinde), çözümlenen
komut sözcüğünün işaret ettiği tek modülü içe aktarır (`findCommand()` adları
ve takma adları çözümler — `xec cfg` komutu `config` modülünü yükler). Diğer
tüm komutlar yalnızca manifestodaki ad, açıklama ve takma adlarla birer taslak
(stub) olarak kaydedilir. Kök ayrıştırıcı, seçenek değerlerini komut
sözcüğünden ayırt eder: `xec --cwd /x config get` çağrısı `/x` yerine
`config` komutunu seçer. Açıklamalı bir taslak çağrılırsa, eylemi gerçek
yerel şemayı kaydeder ve çağrıyı ayrıştırır.

Dinamik komutlar da aynı işlemden geçer: adları, açıklamaları ve sabit
`.alias()` dizeleri dosya içe aktarılmadan kaynak metinden okunur ve modül
yalnızca çağrı sırasında içe aktarılır. Dinamik bir komutun açıklaması ve
takma adlarının dosya hiç çalıştırılmadan `--help` çıktısında görünmesinin
nedeni budur.

## BaseCommand {#basecommand}

Her yerleşik komut, `BaseCommand` (`apps/xec/src/utils/command-base.ts`)
sınıfından türetilen bir sınıftır. Yapıcı (constructor) bildirimsel bir
yapılandırma alır; `create()` bunu bir commander `Command` nesnesine
dönüştürür:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()`, bildirilen argümanlara, takma adlara ve özel seçeneklere ek
olarak her komuta üç seçenek ekler — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` ve `--dry-run`. Kısa `-v` ve
`-q` kök programa aittir; uzun `--verbose` ve `--quiet` komut üzerinde de
kaydedilir. Bildirilmiş bir bayrak, her komutun her çıktı biçimini veya
önizlemeyi desteklediğinin kanıtı değildir: ilgili eylem, etkilerden önce bu
kombinasyonları doğrular. Bildirilen örnekler `--help` çıktısının sonuna
eklenir.

### argv'den execute()'a {#from-argv-to-execute}

`create()` tarafından yüklenen eylem işleyicisi, commander'ın
`(...positionals, options, command)` çağrı biçimini açar, komut seçeneklerini
kök programın `verbose`/`quiet` ayarlarıyla birleştirir, Commander seçenek
kaynak bilgisini korur, bildirilmişse `validateOptions` kancasını çalıştırır,
çıktı biçimlendiricisini yapılandırır ve son olarak şunu çağırır:

`this.execute([...positionalArgs, this.options])`. Bu dahili bir çağrı biçimidir, tek başına bir betik değildir.

Bu nedenle `execute()` içinde birleştirilmiş seçenekler nesnesi **son**
öğedir ve konumsal argümanlar ondan önce gelir — her komutun izlediği örüntü
budur:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

`execute()` içinden fırlatılan her hata eylem işleyicisi tarafından yakalanır
ve `@xec-sh/ops` içindeki `handleError()` işlevine yönlendirilir; bu işlev
zenginleştirilmiş hatayı yazdırır ve `getExitCode()` eşlemesinden gelen kodla
çıkış yapar — tablo [CLI referansı](../cli-reference.md#exit-codes) sayfasındadır.

### Kayıt {#registration}

Bir komut modülü, kendisini kaydeden bir işlevi varsayılan olarak dışa aktarır:

Yerleşik kayıt işlevi komut sınıfını örnekler ve `cmd.create()` sonucunu
`program.addCommand(...)` çağrısına geçirir. Proje komutları
[Komut Oluşturma](./creating-commands.md) sayfasında gösterilen herkese açık
`command(program)` kaydını kullanır ve dahili `RunCommand` veya `BaseCommand`
sınıflarını içe aktarmaz.

### Yapılandırma farkındalıklı yardımcılar {#configuration-aware-helpers}

`BaseCommand`, bir komutun proje yapılandırmasıyla çalışması için gereken
mekanizmayı taşır; tümü `initializeConfig()` tarafından gerektiğinde başlatılır:

- `initializeConfig(options)` — bir `ConfigurationManager` (`--config` ve
  profili dikkate alarak), bir `TargetResolver` ve bir `TaskManager` oluşturur.
- `getCommandDefaults()` — yapılandırmanın `commands.<name>` bölümündeki
  komuta özel varsayılanlar; `applyDefaults()` yalnızca gerçek yerel şemaya
  göre doğrulandıktan sonra birleştirme yapar. Açıkça verilen değerler
  yapılandırılmış değerlere üstün gelir ve yapılandırma, ayrıştırıcı
  varsayılanlarını geçersiz kılar. Yalnızca yapılandırma varsayılanı
  desteğini bildiren komutlar buna katılır.
- `resolveTarget(spec)` / `findTargets(pattern)` — yapılandırılmış hedef
  araması (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — çözümlenmiş bir hedefi bir yürütme motoruna
  eşler: `local` genel `$` nesnesini döndürür, `ssh`/`docker`/`kubernetes` ise
  hedefin yapılandırmasından (SSH konak anahtarı politikası ve hedefe özel
  `env` dahil) oluşturulan `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`
  motorlarını döndürür.

### Çıktı ve etkileşim yardımcıları {#output-and-interaction-helpers}

Tutarlı kullanıcı deneyimi her komuttan ziyade temel sınıftan gelir:
`output()`/`table()` çağrıları `OutputFormatter` üzerinden geçer ve
`-o text|json|yaml|csv` seçeneğine uyar; `startSpinner()`/`stopSpinner()` ve
`log()` sessiz kip (`quiet`) farkındalığına sahiptir; etkileşimli eylemler
`@xec-sh/kit` kullanır ve iptal durumunu açıkça ele almalıdır;
`isDryRun()`/`isVerbose()`/`isQuiet()` birleştirilmiş seçenekleri okur.

### SubcommandBase {#subcommandbase}

Alt komut gruplarından oluşan komutlar (`docker` bunlardan biridir)
`SubcommandBase` sınıfını genişletir, `setupSubcommands(command)` yöntemini
uygular ve alt komut verilmediğinde yardım çıktısını yazdıran bir `execute()`
yöntemini miras alır.

`ConfigAwareCommand`, `BaseCommand` için geriye dönük uyumluluk takma adıdır —
bazı modüller hâlâ bu adla içe aktarır.

## Çağrı Yönlendirmesi {#invocation-routing}

`main.ts` içindeki `run()`, geçerli kaynakta bu sırayla yönlendirme yapar.
Açık yerel argv sınırı ve düzeltilmiş seçenek kapsamı npm 0.12.0 sürümünden
sonra eklenmiştir:

1. Tek başına `--version`/`-V` sürümü yazdırır ve çıkar — komut yüklemesi
   veya yapılandırma okuması yapılmaz.
2. Kök seçenekleri çözümler ve `--cwd` değerini uygular. Açık
   `-- <executable> [args]` biçimi, proje komutlarını, yapılandırmayı veya
   hedefleri yüklemeden yerel argv'yi çalıştırır.
3. Seçilen yerel komutu keşfeder. Kök `-e` / `--eval` ve `--repl` run
   komutuna yönlendirilir; bir komut sözcüğünden sonraki aynı yazılışlar o
   komuta veya betiğe aittir.
4. Bir betik yolu olan komut sözcüğü betik çalışma zamanı üzerinden çalışır.
5. Bir komutun sahip olmadığı yapılandırılmış bir görev adı, `xec run <task>`
   ile aynı adlandırılmış parametre dilbilgisiyle TaskManager üzerinden
   çalışır.
6. Diğer çalıştırılabilir adlar değişmez argv ile yerel olarak çalışır.
   Hedef ön ekli doğrudan biçimler yoktur; hedef seçimini `on`, `in` ve görev
   tanımları yönetir. PATH üzerinde bulunmayan olası bir yerleşik komut yazım
   hatası bir öneri alır ve `127` ile çıkış yapar.
7. Yerel Commander dağıtımı yerleşik ve proje komutlarını ad veya takma ada
   göre işler. Argüman verilmezse yardım gösterilir; geçersiz
   seçenekler/argümanlar ayrıştırıcı hatasıdır.

## İlgili Konular {#related-topics}

- [Komut Oluşturma](./creating-commands.md) — `.xec/commands/` içinde dinamik
  komutlar yazma
- [Komut Testi](./command-testing.md) — test stratejileri
- [CLI Referansı](../cli-reference.md) — bayraklar, ortam değişkenleri, çıkış
  kodları
