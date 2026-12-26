---
title: "Özel Komutlar Oluşturma"
description: ".xec/commands altında projeye özgü komutlar ekleme"
slug: "/tr/docs/commands/custom/creating-commands"
locale: "tr"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Özel Komutlar Oluşturma {#creating-custom-commands}

Bir işlemin kendi argümanlarına, doğrulamasına ve yardım metnine ihtiyacı olduğunda proje komutu kullanın. Dosyayı `.xec/commands/` içine yerleştirin ve `xec <name>` olarak çağırın. Yapılandırılmış bir sıra için görev (task), yeniden kullanılabilir bir program için ise TypeScript betiği kullanın; özel bir komut ikinci bir CLI çalıştırıcısı gerektirmez.

## Komut Yapısı {#command-structure}

Bir komut dosyası, CLI'ın [Commander](https://github.com/tj/commander.js) programını alan ve kendisini kaydeden bir fonksiyon dışa aktarır:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Dışa aktarım `command`, `setup` adıyla veya varsayılan (default) dışa aktarım olarak yapılabilir — yükleyici üçünü de kabul eder. Kaydedilen ad, keşfedilen dosya adıyla (veya iç içe adıyla) eşleşmelidir. TypeScript isteğe bağlı olarak dönüştürülür; bir komutu içe aktarmak yalnızca şemasını kaydetmelidir. Yardım ve keşif işlemlerinin güvenli kalması için yan etkileri eylem (action) içine koyun. Bu örneklerde kullanılan `Command` tipi için `commander` paketini geliştirme bağımlılığı olarak yükleyin.

0.13.0 yükleyicisi, bir eylem tarafından daha sonra yapılan içe aktarmalar da dahil olmak üzere, iç içe TypeScript içe aktarmaları için orijinal dizini korur. Bu özellik, Node'un senkron modül kancalarını gerektirir (bu API'ye sahip Node 22.15 veya üzeri; CLI için Node 22.18 gerekir). npm 0.12.0 ise dönüştürülen bir girişi `.xec/.tmp/` altına taşır; bu nedenle göreli içe aktarmalar ve `import.meta.url` yanlış konuma işaret edebilir. Bu düzeltme 0.13.0 sürümünde mevcuttur.

## Bir Komut Neleri Kullanabilir {#what-a-command-can-use}

### Betik globalleri — içe aktarma gerektirmez {#script-globals--no-imports}

`xec run` betiklerinin kullanabildiği her global değer bir komut içinde de kullanılabilir:
`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml`
ve diğerleri. Tam liste için [Çalıştırma Bağlamı](../../scripting/basics/execution-context.md) sayfasına bakın.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Tipli içe aktarmalar — boş bir projede bile {#typed-imports--even-in-a-bare-project}

IntelliSense ve açık bağımlılıklar için paketleri statik olarak içe aktarın.
Desteklenen Node CLI üzerinde `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` ve
`@xec-sh/loader` taşınan (carried) bağımlılıklardır ve proje bunları yüklememiş olduğunda komutunuza sağlanır. Bir sürümü sabitlemek için bu paketlerden birini *yüklemiş olan* bir proje kendi kopyasını korur: normal çözümleme her zaman önceliklidir. Düzenleyici tiplerine veya sabitlenmiş bir çalışma zamanı sürümüne ihtiyaç duyduğunuzda paketleri projeye yükleyin. Diğer üçüncü taraf içe aktarmalar proje tarafından bildirilmeli ve yüklenmelidir.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Hedefler {#targets}

Uzak çalıştırma ve aktarım politikası motorun sorumluluğundadır. Motoru oluşturmadan veya herhangi bir komutu çalıştırmadan önce önizleme yapın; tek başına bir bayrak bir eylemi önizleme için güvenli hale getirmez. Bu salt okunur örnek, bağımsız olarak doğrulanmış bir ana bilgisayar anahtarı parmak izi (host-key fingerprint) ve bir SSH ajanı gerektirir:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Bir dağıtım (deployment) ek olarak uygulamanın yapıt (artifact), sahiplik ve kurtarma sözleşmesine ihtiyaç duyar. Bir dizini yükleyip bir süreci yeniden başlatmak işlemsel (transactional) bir dağıtım değildir. Bir CLI eyleminin içine ayrı bir sürüm protokolü gömmek yerine ilgili dağıtım API'sini yeniden kullanın.

### Proje yapılandırması {#project-configuration}

CLI'ın geri kalanının kullandığı yapılandırma tek bir içe aktarma uzağınızdadır:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Keşif {#discovery}

Xec komut dosyalarını şu konumlarda arar:

1. Geçerli dizindeki `.xec/commands/` ve `.xec/cli/`
2. Üst dizinlerdeki `.xec/commands/` (en fazla üç düzey yukarı)
3. Platform yol ayırıcısı ile ayrılmış `XEC_COMMANDS_PATH` içindeki dizinler
   (mevcut kaynakta Unix'te `:`, Windows'ta `;`; npm 0.12.0 yalnızca `:` ile ayırır)

`.js`, `.mjs`, `.ts`, `.tsx` uzantılı dosyalar kaydedilir; `.test.*`,
`.spec.*` ve nokta ile başlayan dosyalar atlanır. Yerleşik bir komutla aynı ada sahip dinamik bir komut onun yerini alır.

### İç içe komutlar {#nested-commands}

Alt dizinler iki nokta üst üste ile ayrılmış adlara dönüşür:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Çalıştırmadan Açıklamalar ve Takma Adlar {#descriptions-and-aliases-without-execution}

`xec --help`, her komut dosyasını çalıştırmadan komut başına bir satır yazdırmalıdır — hepsini yüklemek, tek bir cümle yazdırmak için bir TypeScript dönüşümü ve her dosyanın içe aktardığı her şeyi çalıştırırdı. Bu nedenle keşif dosyayı *okur* ve şunları alır:

1. İlk hazır (literal) `.description('...')` argümanı veya hazır
   `description: '...'` özelliği
2. Bu yoksa, dosyayı açan bir `/** ... */` yorumunun ilk satırı
3. Bu da yoksa, bir `// Description: ...` satır yorumu

Takma adlar (aliases) da aynı şekilde çalışır: hazır `.alias('...')` ve `.aliases([...])`
dizeleri dosya henüz yüklenmeden dikkate alınır; böylece `xec dep`, `deploy`
komutunuzu bulur. Çalışma zamanında *hesaplanan* bir açıklama veya takma ad, komut gerçekten çağrılana kadar görünmez olur — bunları sabit metin olarak tutun.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Gerçekten çağrılan komut her zaman tam olarak yüklenir, dolayısıyla kendi seçenekleri
ve `--help` çıktısı gerçektir.

## Hatalar ve Çıkış Kodları {#errors-and-exit-codes}

Bir eylemden hata fırlatılması raporlanır ve sıfır olmayan bir çıkış koduyla sonlanır — CI'da gözlemlenebilir sonuç budur. Başarısız olan bir komut halihazırda değişiklikler uygulamış olabilir;
yeniden denemeden önce nedenini koruyun ve hedefi inceleyin:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Komutları Test Etme {#testing-commands}

Bir komut dosyası bir modüldür; onu bir modül gibi test edin:

Bir Vitest test paketinde gerçek komut dosyanızdan dışa aktarılan `command` fonksiyonunu içe aktarın, ardından onu yeni bir Commander `Command` örneğine kaydedin. Kaydedilen adı, seçenekleri ve açıklamayı doğrulayın; gözlemlenebilir çalıştırma davranışı için ise gerçek CLI'ı çağırın. [Komut test kılavuzu](./command-testing.md#output-capture), kurulu CLI'a karşı eksiksiz bir test içerir.

Uçtan uca testte, test koşumunun (harness) kendisi CLI'dır:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Sorun Giderme {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

0.13.0 yükleyicisinde, yeri değiştirilmiş hiçbir TypeScript kaynağı yazılmaz.
`import.meta.url`, özel bir grafik sorgusuyla birlikte yazıldığı dosya URL'sini korur; dosya yolu için
`fileURLToPath(import.meta.url)` veya göreli veriler için `new URL('./asset', import.meta.url)`
kullanın. Her yükleme bağımsız yerel ESM durumu alır; yalın paketler ve
CommonJS, Node'un normal önbelleğini korur. CLI, eylem ve temizlik boyunca grafiği tutar,
ardından kancalarının kaydını kaldırır. Bu güvenilir yerel koddur, bir sanal alan (sandbox) değildir.

Kitaplık sahipleri 0.13.0'da `@xec-sh/loader` içinden `ModuleGraph` kullanabilir.
Ertelenmiş geri çağırmalar (callbacks) boyunca onu canlı tutun ve bunlar tamamlandıktan sonra elden çıkarın (`dispose`).
Elden çıkarma yan etkileri geri almaz veya Node'un ESM kayıt defterini boşaltmaz; sınırsız izleme/yeniden yükleme döngüleri için yeni bir süreç kullanın. npm 0.12.0 hâlâ geçici girişi yazar ve `XEC_DEBUG` etkinleştirildiğinde onu korur.

## Komutları Paylaşma {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` keşfe bir dizin ekler
- Bir üst dizinin `.xec/commands/` klasörü altındaki her projeye hizmet eder —
  bir monorepo kökü paylaşılan komutlar için doğal yuvadır
