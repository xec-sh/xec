---
title: "Windows ve platformlar arası betikler"
description: "Her işletim sisteminde neyin aynı davrandığı, neyin davranamadığı ve her ikisinde de ayakta kalan komutların nasıl yazılacağı"
slug: "/tr/docs/targets/local/cross-platform"
locale: "tr"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows ve platformlar arası betikler {#windows-and-cross-platform-scripts}

Xec; Linux, macOS ve Windows üzerinde çalışır ve birim test paketi CI'da Windows üzerinde koşar. Bu sayfa, bunun neyi garanti ettiği ile neyi garanti edemeyeceği arasındaki sınırı çizer.

Kısa özet: **Xec komut sonuçlarını, tırnaklamayı ve yaşam döngüsünü normalleştirirken, kabuk sözdizimi seçilen kabuğu izler.** Komutları argümanlı programlar olarak ele alan bir betik taşınabilirdir. Kabuk sözdizimi yazan bir betik ise ancak o sözdizimi kadar taşınabilirdir.

## Her platformda aynı olanlar {#what-is-identical-on-every-platform}

Bunlar Xec'in kendi davranışlarıdır ve değişmezler:

| | |
|---|---|
| **Kaçışlama** | Enterpole edilen bir değer, içeriği ne olursa olsun komuta tam olarak tek bir argüman olarak ulaşır — onu ayrıştıracak kabuk hangisiyse o kabuk için tırnaklanır. |
| **Yollar** | `cd`, `cwd` ve her yol seçeneği `path.resolve` üzerinden birleştirilir; bu nedenle platformun sahip olduğu yerlerde sürücü harfi görünür. |
| **`glob`** | Sonuçların karşılaştırılabilmesi ve kalıplara geri beslenebilmesi için her yerde `/`-ayrımlı yollar döndürür. Tek bir `*` hiçbir zaman bir dizini aşmaz. |
| **`lines()` ve satır yineleme** | Bir satır `\n` veya `\r\n` ile biter; satır sonlandırıcı hiçbir zaman satırın bir parçası değildir. |
| **Zaman aşımları ve `.kill()`** | İşlemi ve başlattığı her şeyi sonlandırır — POSIX'te bir işlem grubu, Windows'ta `taskkill /t`. |
| **Akışlar** | `stdout`, `stderr`, `buffer()` ve eşzamansız yineleme aynı baytları teslim eder. |
| **Çıkış kodları ve `ok`** | Sonlandırılmış veya başarısız olmuş bir işlem hiçbir zaman başarılı olarak bildirilmez. |

## Platformun belirledikleri {#what-the-platform-decides}

### Kabuk {#the-shell}

`shell: true` — varsayılan — ile komutlar POSIX'te `/bin/sh` ve Windows'ta `cmd.exe` üzerinden çalışır. Kaçışlama da bunu izler: değerler o kabuğun lehçesinde tırnaklanır, böylece koruma her zaman ayrıştırıcıyla eşleşir.

Farklı bir kabuk adlandırın; ikisi de onu izlesin:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec Windows'ta bash aramaya çıkmaz. O anda kurulu olan şeye göre bir kabuk seçmek, aynı makinenin birisi Git kurmadan önce ve sonra farklı davranması anlamına gelirdi — bu nedenle varsayılan, platformun kendi kabuğudur ve değiştirme işlemi açıktır.

### Kabuğun komutunuzla ne yaptığı {#what-the-shell-does-with-your-command}

Taşınabilirlik burada biter ve hiçbir kaçışlama bunu değiştirmez:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Mod bitleri (`chmod`) ve POSIX sinyalleri de aynı kategoridedir. Windows'ta ikisi de yoktur: `.kill('SIGKILL')` işlemi sonlandırır ve bildirecek bir sinyal olmadığı için `signal` alanı olmadan sıradan bir sıfır dışı çıkış bildirir.

## Her ikisinde de çalışan komutlar yazma {#writing-commands-that-work-on-both}

### Değerleri kabuk metni olarak değil, argüman olarak iletin {#pass-values-as-arguments-not-as-shell-text}

Tüm teknik bundan ibarettir. Bir program ve argümanları taşınabilirdir; bir kabuk ifadesi değildir.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Kabuk yerleşikleri yerine çalışma zamanına başvurun {#reach-for-the-runtime-instead-of-shell-built-ins}

`echo`, `cat`, `printf` veya `test` ile yazacağınız her şeyin her yerde aynı davranan bir eşdeğeri vardır, çünkü aynı programdır:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Çoğu zaman çözüm, hiç kabuk çağırmamaktır: `node:fs`, `node:path` ve [betik globalleri](../../scripting/basics/execution-context.md) bu komutların kullanıldığı işleri zaten karşılar.

### Veya bir kabuğu adlandırın ve gerçekten onu kast edin {#or-name-a-shell-and-mean-it}

Bir betik gerçekten POSIX sözdizimine ihtiyaç duyduğunda, bunu bir kez belirtin:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Windows'ta bu, bash'in mevcut olmasını gerektirir — Git for Windows veya WSL — ve mevcut değilse sessizce farklı davranmak yerine açıkça başarısız olur; ki bu çok daha iyidir.

## Uzak hedefler yerel olanlar değildir {#remote-targets-are-not-local-ones}

Bir SSH, Docker veya Kubernetes hedefi komutları *uzak* konakta çalıştırır; bu yüzden önemli olan sizin kabuğunuz değil, uzak taraftaki kabuktur. Xec'i Windows'tan bir Linux sunucusuna karşı çalıştırmak POSIX semantiği verir, çünkü diğer uçtaki budur.

## Ayrıca bakınız {#see-also}

- [Kabuk yapılandırması](./shell-config.md) — kabuğu seçme ve devre dışı bırakma
- [Şablon değişmezleri](../../core/execution-engine/template-literals.md) — enterpolasyon ve kaçışlamanın nasıl çalıştığı
- [Taşınabilir betikler](../../introduction/portable-scripts.md) — işletim sistemlerinden ziyade ortamlar arası taşınabilirlik ve `$target`
