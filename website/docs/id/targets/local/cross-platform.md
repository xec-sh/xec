---
title: "Windows dan skrip lintas platform"
description: "Apa yang berperilaku identik di setiap sistem operasi, apa yang tidak bisa, dan cara menulis perintah yang bertahan di keduanya"
slug: "/id/docs/targets/local/cross-platform"
locale: "id"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows dan skrip lintas platform {#windows-and-cross-platform-scripts}

Xec berjalan di Linux, macOS, dan Windows, dan rangkaian pengujian unitnya berjalan di Windows pada CI. Halaman ini adalah garis pemisah antara apa yang dijamin oleh hal tersebut dan apa yang tidak bisa dijaminnya.

Versi singkatnya: **Xec menormalisasi hasil perintah, pengutipan, dan siklus hidup, sedangkan sintaks shell mengikuti shell yang dipilih.** Skrip yang memperlakukan perintah sebagai program beserta argumennya bersifat portabel. Skrip yang menulis sintaks shell hanya seportabel sintaks tersebut.

## Apa yang identik di setiap platform {#what-is-identical-on-every-platform}

Ini adalah perilaku Xec sendiri, dan tidak bervariasi:

| | |
|---|---|
| **Escaping** | Nilai yang diinterpolasi mencapai perintah sebagai tepat satu argumen, apa pun isinya — dikutip untuk shell yang akan mem-parsing-nya, apa pun shell itu. |
| **Path** | `cd`, `cwd`, dan setiap opsi path disusun melalui `path.resolve`, sehingga huruf drive muncul di tempat platform memilikinya. |
| **`glob`** | Mengembalikan path yang dipisahkan `/` di mana saja, sehingga hasilnya dapat dibandingkan dan dimasukkan kembali ke dalam pola. Satu `*` tidak pernah melintasi direktori. |
| **`lines()` dan iterasi baris** | Satu baris diakhiri dengan `\n` atau `\r\n`; pemisahnya tidak pernah menjadi bagian dari baris. |
| **Batas waktu dan `.kill()`** | Menghentikan proses dan segala sesuatu yang dimulainya — sebuah grup proses di POSIX, `taskkill /t` di Windows. |
| **Stream** | `stdout`, `stderr`, `buffer()`, dan iterasi asinkron mengirimkan byte yang sama. |
| **Kode keluar dan `ok`** | Proses yang dihentikan paksa atau gagal tidak pernah dilaporkan sebagai keberhasilan. |

## Apa yang ditentukan oleh platform {#what-the-platform-decides}

### Shell {#the-shell}

Dengan `shell: true` — nilai default — perintah berjalan melalui `/bin/sh` di POSIX dan `cmd.exe` di Windows. Escaping mengikutinya: nilai dikutip dalam dialek shell tersebut, sehingga perlindungannya selalu cocok dengan parser-nya.

Sebutkan shell lain secara eksplisit dan keduanya akan mengikutinya:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec tidak mencari bash di Windows. Memilih shell berdasarkan apa yang kebetulan terpasang akan membuat mesin yang sama berperilaku berbeda sebelum dan sesudah seseorang memasang Git — jadi default-nya adalah milik platform itu sendiri, dan pengalihannya harus eksplisit.

### Apa yang dilakukan shell terhadap perintah Anda {#what-the-shell-does-with-your-command}

Di sinilah portabilitas berakhir, dan tidak ada jumlah escaping yang mengubahnya:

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

Bit mode (`chmod`) dan sinyal POSIX berada dalam kategori yang sama. Windows tidak memiliki keduanya: `.kill('SIGKILL')` menghentikan proses dan melaporkan status keluar bukan nol biasa, tanpa kolom `signal`, karena memang tidak ada sinyal yang dapat dilaporkan.

## Menulis perintah yang bekerja di keduanya {#writing-commands-that-work-on-both}

### Teruskan nilai sebagai argumen, bukan sebagai teks shell {#pass-values-as-arguments-not-as-shell-text}

Inilah keseluruhan tekniknya. Program beserta argumennya bersifat portabel; ekspresi shell tidak.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Gunakan runtime alih-alih perintah bawaan shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Apa pun yang biasanya Anda tulis dengan `echo`, `cat`, `printf`, atau `test` memiliki padanan yang berperilaku identik di mana saja, karena programnya sama:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Sebagian besar waktu jawabannya adalah tidak perlu memanggil shell sama sekali: `node:fs`, `node:path`, dan [global skrip](../../scripting/basics/execution-context.md) sudah mencakup kegunaan perintah-perintah tersebut.

### Atau sebutkan sebuah shell dan tegaskan pilihan itu {#or-name-a-shell-and-mean-it}

Ketika sebuah skrip benar-benar membutuhkan sintaks POSIX, nyatakan hal itu sekali:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Di Windows ini mensyaratkan bash harus tersedia — Git for Windows atau WSL — dan gagal secara jelas jika tidak ada, yang jauh lebih baik daripada berbeda perilaku secara diam-diam.

## Target jarak jauh bukanlah target lokal {#remote-targets-are-not-local-ones}

Target SSH, Docker, atau Kubernetes menjalankan perintah di host *jarak jauh*, sehingga shell di sisi jarak jauhlah yang menentukan, bukan milik Anda. Menjalankan Xec dari Windows terhadap server Linux memberikan semantik POSIX, karena itulah yang ada di ujung sana.

## Lihat juga {#see-also}

- [Konfigurasi shell](./shell-config.md) — memilih dan menonaktifkan shell
- [Template literal](../../core/execution-engine/template-literals.md) — cara kerja interpolasi dan escaping
- [Skrip portabel](../../introduction/portable-scripts.md) — `$target` dan portabilitas lintas lingkungan alih-alih lintas sistem operasi
