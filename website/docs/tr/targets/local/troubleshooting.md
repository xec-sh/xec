---
sidebar_position: 3
title: "Yerel Hedef Sorun Giderme"
description: "Yerel komut çalıştırmada yaygın sorunlar ve çözümleri"
slug: "/tr/docs/targets/local/troubleshooting"
locale: "tr"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Yerel Hedef Sorun Giderme {#local-target-troubleshooting}

## Komut bulunamadı {#command-not-found}

Varsayılan kabuk (`shell: true`) ile eksik bir komut JavaScript istisnası fırlatmaz — kabuk çalışır, komutu bulamaz ve 127 koduyla çıkar:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` yaygın çıkış kodlarını arar ve anlamlarını iletiye ekler; böylece sık karşılaşılanlar (127, 126, 137, 139, ...) için kendi arama tablonuzu tutmanıza gerek kalmaz (tam liste [aşağıdadır](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

macOS'ta `/opt/homebrew/bin` altındaki Homebrew ikili dosyaları, bu dizin henüz `PATH` içinde değilse aynı sorunun yaygın bir örneğidir. İndirilen bir betiğin çalışabilmesi için karantina özniteliğinin kaldırılması da gerekebilir: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## İzin reddedildi {#permission-denied}

126 çıkış kodu, dosyanın var olduğunu ancak çalıştırılabilir olmadığını gösterir:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Çalışma dizini mevcut değil {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Var olmayan bir `cwd`, işlem başlatıldığında (spawn) başarısız olur, daha önce değil — hata özel bir "hatalı dizin" hatası yerine başarısız bir işlem başlatma (spawn) hatası olarak ortaya çıkar.

## Kabuk sözdizimi hataları {#shell-syntax-errors}

Yalnızca Bash'e özgü sözdizimi (`[[ ]]`, diziler) `/bin/sh` altında başarısız olur. POSIX güvenli eşdeğerleri için bkz. [Taşınabilirlik](./shell-config.md#portability).

## Ortam değişkenleri {#environment-variables}

Komutlar her zaman `process.env` değerini miras alır; `env` bunun üzerine ek anahtarlar katmanlar — bir komutu tamamen boş bir ortamla başlatmanın yolu yoktur.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Beklediğiniz bir değişken ayarlanmamışsa kabuk başlangıcında korunup korunmadığını kontrol edin — bkz. [Başlangıç dosyaları](./shell-config.md#startup-files).

## Tampon ve kodlama {#buffer-and-encoding}

`maxBuffer` değerini süreç genelinde veya farklı bir sınır gerektiren komutlar için türetilmiş bir motor üzerinde ayarlayın:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` motor düzeyinde kalır: bunu `configure()` aracılığıyla ayarlayın.

`maxBuffer` (varsayılan 10MB) sınırının aşılması işlemi sonlandırır ve kesintiden önce toplanan çıktıyı taşıyan `MaxBufferExceededError` ile reddeder:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` her zaman kodu çözülmüş metindir ve rastgele baytlar için kayıplıdır. İkili (binary) çıktı için bunun yerine `await` edilmiş sonuç üzerinde `.buffer()` okuyun — yazılan baytları birebir döndürür:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Zaman aşımları {#timeouts}

Komutlar varsayılan olarak 30 saniye sonra zaman aşımına uğrar:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Bir zaman aşımı, motor oluşturulduğunda bir kez yapılandırılan bağdaştırıcının `killSignal` değerini (varsayılan `SIGTERM`) kullanarak tüm süreç ağacını (aşağıya bakın) sonlandırır; yerel yürütmenin başvurmadığı `.timeout(duration, signal)` içindeki ikinci argümanı kullanmaz.

## Bir komutu ve alt işlemlerini sonlandırma {#killing-a-command-and-its-children}

Yerel komutlar varsayılan olarak kendi işlem gruplarında çalışır. İster doğrudan, ister zaman aşımıyla, ister `maxBuffer` taşmasıyla çağrılsın `.kill()`, bu grubun tamamına ve gruptan kaçan tüm alt işlemlere sinyal gönderir; böylece bir kabuk sarmalayıcısı (`sh -c 'node server.js'`) başlattığı işlemleri sahipsiz (orphan) bırakamaz:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Çıkış kodları {#exit-codes}

`CommandError.exitCode` ham çıkış kodudur; hata iletisi yaygın olanları zaten açıklar:

| Kod | Anlam |
|-----|-------|
| 2 | kabuk yerleşik komutlarının yanlış kullanımı |
| 126 | bulundu ancak çalıştırılabilir değil |
| 127 | komut bulunamadı |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, genellikle bir OOM sonlandırması |
| 139 | bellek koruma hatası (segmentation fault) |
| 141 | SIGPIPE, okuyucu erken kapandı |
| 143 | SIGTERM |

## Hata türleri {#error-types}

| Sınıf | Ne zaman fırlatılır |
|-------|---------------------|
| `CommandError` | sıfırdan farklı çıkış kodu — `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` özelliklerine sahiptir |
| `TimeoutError` | `.timeout()` süresi dolduğunda |
| `MaxBufferExceededError` | stdout/stderr `maxBuffer` sınırını aştığında |
| `AdapterError` | işlem hiç başlatılamadığında (hatalı `cwd`, hatalı kabuk yolu, ...) |

Bunların tümü, ileti ifadelerine bağlı olmayan dallanmalar için kararlı bir `.kind` (ör. `'command-failed'`, `'timeout'`) ve bir `.recoverable` bayrağı taşıyan `ExecutionError` sınıfından türer.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

`.nothrow()` ile istisnaları tamamen atlayın:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Bir komutta hata ayıklama {#debugging-a-command}

Çalışan her komutu yankılayın:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall`, stdout ve stderr'i gerçekten ulaştıkları sırayla birleştirir — ayrı `stdout`/`stderr` dizgilerinin kaybettiği, hangi adımın hangi satırı günlüğe yazdığı bilgisi önemli olduğunda kullanışlıdır:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Örneğin bir betiğin çalıştırdığı her şeyi günlüğe kaydetmek için komut yaşam döngüsü olaylarını dinleyin:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Başarısız bir komutun hata iletisi zaten çağrıldığı yeri belirtir (`at file.ts:42`), bu nedenle kendi çağrı yığını takibinizi oluşturmanıza gerek yoktur.

Tamamlandıktan sonra değil de çalışırken izlemeniz gereken bir komut için bkz. [canlı işlem erişimi](./overview.md#live-process-access) — `.spawned`, `.child` ve `.pid` tamamlanmayı beklemeden gerçek stdout/stderr akışları ve bir pid sağlar.

## İlgili Belgeler {#related-documentation}

- [Yerel Hedefe Genel Bakış](./overview.md) - yerel çalıştırma temelleri
- [Kabuk Yapılandırması](./shell-config.md) - kabuk kurulumu ve tırnaklama
- [Hata İşleme](../../scripting/patterns/error-handling.md) - hata işleme desenleri
- [Hata Ayıklama Kılavuzu](../../guides/development/debugging.md) - gelişmiş hata ayıklama
