---
sidebar_position: 2
title: "Kabuk Yapılandırması"
description: "Yerel yürütme için kabuk seçimi, tırnaklama ve platformlar arası komut kaçışı"
slug: "/tr/docs/targets/local/shell-config"
locale: "tr"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Kabuk Yapılandırması {#shell-configuration}

`shell` seçeneği bir komutun kabuk üzerinden çalışıp çalışmayacağını ve hangi kabuğun kullanılacağını denetler. Bir `` $`...` `` şablonuna yerleştirilen her değer bu kabuk için otomatik olarak tırnak içine alınır.

## `shell` seçeneği {#the-shell-option}

`shell` türü `boolean | string` şeklindedir:

- **`true` (varsayılan)** — Node'un yerleşik kabuk yönetimine devreder: POSIX üzerinde `/bin/sh -c "command"`, Windows üzerinde `cmd.exe`. `shell` ayarlanmadığında çalışan davranış budur.
- **bir dize** — `<shell> -c "command"` olarak çağrılan tek bir çalıştırılabilir dosyanın yolu veya yalın adı. Yalnızca çalıştırılabilir dosya olmalıdır: `'/bin/bash -i'` geçerli bir yol değildir ve başlatılması `ENOENT` ile başarısız olur — ek bayraklar için ayrı bir alan yoktur.
- **`false`** — kabuk yok. `command`, argümanları `args` olmak üzere `argv[0]` olarak yürütülür; borular (pipes), yönlendirme ve `$VAR` açılımı kullanılamaz.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` hem `$` üzerinde (döndürülen motorda kalıcı olur) hem de tek bir bekleyen komut üzerinde — başlamadan önce uygulanan `` $`cmd`.shell('/bin/zsh') `` şeklinde mevcuttur.

Bir dize kabuğu her zaman `-c` ile çağrılır; bir komut dizesi için bu bayrağı kabul eden kabuklarda (`bash`, `zsh`, `sh`, `dash` ve `fish` bunların arasındadır) bu nedenle çalışır. Windows üzerinde `cmd.exe` komutunu varsayılan olarak (`shell: true`) bırakın: açık bir `shell: 'cmd.exe'` yine `-c` ile çağrılır ki `cmd.exe` bunu anlamaz — `/c` gerektirir, bu nedenle bu şekilde bir dize kabuğu olarak seçilemez.

## Bir hedefin kabuğunu yapılandırma {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Bir `shellArgs` alanı yoktur — tüm yapılandırma `shell` alanından ibarettir ve tam olarak tek bir çalıştırılabilir dosya yolu alır.

## Başlangıç dosyaları {#startup-files}

Bir dize kabuğu `-c` aracılığıyla etkileşimsiz olarak çalışır, bu nedenle etkileşimli/oturum açma başlangıç dosyaları otomatik olarak yüklenmez (sourced):

| Kabuk | `-c` tarafından yüklenen |
|-------|------------------|
| bash  | Ayarlanmışsa `$BASH_ENV` — `.bashrc` veya `.bash_profile` değil |
| zsh   | `$ZDOTDIR/.zshenv` — `.zshrc` değil |
| sh    | hiçbiri |

İhtiyacınız olanı açıkça yükleyin:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Tırnaklama ve kaçış {#quoting-and-escaping}

Bir `` $`...` `` şablonuna yerleştirilen değerler, onları çalıştıracak kabuk için tırnaklanır. Lehçe (`'posix'`, `'cmd'` veya `'powershell'`), ana bilgisayar işletim sisteminden değil, o anda `.shell(...)` için ne ayarlandığından çözümlenir:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Tırnaklama yalnızca *değer* enjeksiyonunu önler. *Seçenek* enjeksiyonunu durduramaz — `-rf` değeri herhangi bir lehçede geçerli biçimli bir argümandır. Bir değer saldırgan tarafından kontrol edilebiliyor ve bayrak olarak okunabiliyorsa çağrı noktasında açık bir `--` ayırıcısı kullanın.

Kendiniz bir komut dizesine birleştirdiğiniz bir değeri — `$.exec()`, üretilen bir betik, bir günlük satırı için — otomatik kaçışlı şablon yerine manuel olarak tırnaklamak için:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Taşınabilirlik {#portability}

`sh` yalnızca POSIX uyumludur — dizi yok, `[[ ]]` yok, küme parantezi açılımı yok:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Bunların hiçbiri varsayılan kabuğu `cmd.exe` olan Windows'a ulaşmaz — onda `[` vardır. İşletim sistemleri arasında neyin taşınıp neyin taşınmadığını görmek için [Windows ve platformlar arası betikler](./cross-platform.md) sayfasına bakın.

## İlgili Belgeler {#related-documentation}

- [Yerel Genel Bakış](./overview.md) - yerel hedef temelleri
- [Windows ve platformlar arası betikler](./cross-platform.md) - her işletim sisteminde aynı davranan özellikler
- [Sorun Giderme](./troubleshooting.md) - yaygın kabuk sorunları
