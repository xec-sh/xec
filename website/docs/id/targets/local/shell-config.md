---
sidebar_position: 2
title: "Konfigurasi Shell"
description: "Pemilihan shell, pengutipan, dan escaping perintah lintas platform untuk eksekusi lokal"
slug: "/id/docs/targets/local/shell-config"
locale: "id"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Konfigurasi Shell {#shell-configuration}

Opsi `shell` mengendalikan apakah suatu perintah dijalankan melalui shell, dan shell mana yang digunakan. Setiap nilai yang diinterpolasi ke dalam templat `` $`...` `` dikutip secara otomatis untuk shell tersebut.

## Opsi `shell` {#the-shell-option}

`shell` bertipe `boolean | string`:

- **`true` (default)** — mendelegasikan ke penanganan shell bawaan Node: `/bin/sh -c "command"` di POSIX, `cmd.exe` di Windows. Ini yang berjalan ketika `shell` dibiarkan tidak diatur.
- **string** — path atau nama dasar dari satu executable, dipanggil sebagai `<shell> -c "command"`. Nilainya harus hanya executable tersebut: `'/bin/bash -i'` bukan path yang valid dan menjalankannya akan gagal dengan `ENOENT` — tidak ada field terpisah untuk flag tambahan.
- **`false`** — tanpa shell. `command` dieksekusi sebagai `argv[0]` dengan `args` sebagai argumennya; pipe, pengalihan (redirection), dan ekspansi `$VAR` tidak tersedia.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` tersedia baik pada `$` (bertahan pada engine yang dikembalikan) maupun pada satu perintah yang tertunda — `` $`cmd`.shell('/bin/zsh') ``, diterapkan sebelum perintah dimulai.

Shell bertipe string selalu dipanggil dengan `-c`, itulah sebabnya opsi ini bekerja untuk shell yang menerima flag tersebut untuk string perintah — `bash`, `zsh`, `sh`, `dash`, dan `fish` semuanya mendukungnya. Di Windows, biarkan `cmd.exe` sebagai default (`shell: true`): nilai eksplisit `shell: 'cmd.exe'` tetap akan dipanggil dengan `-c`, yang tidak dimengerti oleh `cmd.exe` — ia memerlukan `/c`, sehingga tidak dapat dipilih sebagai shell string dengan cara ini.

## Mengonfigurasi shell target {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Tidak ada field `shellArgs` — `shell` adalah satu-satunya pengaturan, dan ia menerima tepat satu path executable.

## Berkas startup {#startup-files}

Shell bertipe string berjalan secara non-interaktif melalui `-c`, sehingga berkas startup interaktif/login tidak dijalankan secara otomatis:

| Shell | Dijalankan oleh `-c` |
|-------|----------------------|
| bash  | `$BASH_ENV`, jika diatur — bukan `.bashrc` atau `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — bukan `.zshrc` |
| sh    | tidak ada |

Muat apa yang Anda butuhkan secara eksplisit:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Pengutipan dan escaping {#quoting-and-escaping}

Nilai yang diinterpolasi ke dalam templat `` $`...` `` dikutip untuk shell yang akan menjalankannya. Dialek (`'posix'`, `'cmd'`, atau `'powershell'`) diselesaikan dari apa pun yang saat ini ditetapkan pada `.shell(...)` — bukan dari OS host:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Pengutipan hanya mencegah injeksi *nilai*. Ia tidak dapat menghentikan injeksi *opsi* — nilai `-rf` merupakan argumen yang valid di dialek mana pun. Gunakan pemisah `--` eksplisit di titik pemanggilan jika suatu nilai mungkin dikendalikan oleh penyerang dan terbaca sebagai flag.

Untuk mengutip nilai yang Anda susun sendiri ke dalam string perintah — untuk `$.exec()`, skrip yang dihasilkan, atau baris log — alih-alih melalui templat auto-escaping:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilitas {#portability}

`sh` hanya tersedia di POSIX — tidak ada array, tidak ada `[[ ]]`, tidak ada ekspansi kurung kurawal:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Tak satu pun dari fitur tersebut berlaku di Windows, yang shell bawaannya adalah `cmd.exe` — ia memiliki
`[`. Lihat
[Skrip Windows dan lintas platform](./cross-platform.md) untuk mengetahui apa yang
berlaku lintas sistem operasi dan apa yang tidak.

## Dokumentasi Terkait {#related-documentation}

- [Ringkasan Lokal](./overview.md) - dasar-dasar target lokal
- [Skrip Windows dan lintas platform](./cross-platform.md) - apa yang berperilaku identik di setiap OS
- [Pemecahan Masalah](./troubleshooting.md) - masalah shell yang umum terjadi
