---
title: "run"
description: "Menjalankan tugas proyek, program JavaScript atau TypeScript lokal, atau evaluasi interaktif"
slug: "/id/docs/commands/built-in/run"
locale: "id"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` memilih tugas bernama atau memuat berkas JavaScript/TypeScript lokal. Gunakan
[perintah proyek](../custom/creating-commands.md) ketika suatu operasi memerlukan opsi,
bantuan, dan antarmuka CLI-nya sendiri yang dapat digunakan kembali.

## Sinopsis {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Gunakan `pnpm exec xec` untuk CLI yang dipasangkan ke proyek saat ini. `run` dijalankan di bawah
runtime yang memulai Xec; perintah ini tidak memilih Node, Bun, atau Deno melalui
flag runtime per perintah.

## Memilih berkas atau tugas {#choosing-a-file-or-task}

Nama yang mengandung `.`, `/` atau `\` diperlakukan sebagai jalur berkas. Jika tidak, Xec mencari
tugas yang dikonfigurasi, lalu berkas tanpa ekstensi yang ada. Gunakan `./script` untuk
memilih berkas secara eksplisit. Berkas JavaScript dan TypeScript diproses melalui pemuat
skrip; ini bukan pelaksana shebang serbaguna atau biner sembarang.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Bidang `script:` dalam konfigurasi tugas juga berupa jalur berkas, bukan kode sumber sebaris.

## Opsi {#options}

| Opsi | Perilaku |
| --- | --- |
| `-e, --eval <code>` | Mengevaluasi JavaScript lokal dengan konteks skrip Xec |
| `--typescript` | Mengaktifkan transformasi TypeScript untuk evaluasi sebaris/REPL; berkas `.ts` ditangani oleh pemuat |
| `--repl` | Memulai evaluator interaktif |
| `--watch` | Memantau berkas skrip dan menjalankannya ulang dalam proses baru saat ada perubahan |
| `-p, --param <key=value>` | Parameter tugas bernama; ulangi untuk beberapa parameter |
| `-c, --config <path>` | Memilih berkas konfigurasi tugas eksplisit alih-alih penemuan berkas proyek |
| `--dry-run` | `main` yang diperketat: pratinjau tanpa memuat/mengevaluasi program atau nilai konfigurasi yang dapat dieksekusi |
| `--verbose`, `--quiet` | Mengontrol diagnostik perintah |

Mode pantau berlaku untuk eksekusi berkas, bukan tugas bernama atau `--eval`. Mode ini menjalankan ulang
program; ia tidak menyediakan kepemilikan aplikasi, pemeriksaan kesehatan, atau rollback.
Gunakan pemilik runtime aplikasi ketika jaminan tersebut penting.

Flag format keluaran umum tidak mengonversi keluaran `console.log` skrip sembarang
menjadi JSON terstruktur. Program yang ditujukan untuk otomatisasi harus memancarkan
hasil yang dapat dibaca mesinnya sendiri yang stabil dan menggunakan kode keluar bukan nol atau kesalahan yang dilempar untuk kegagalan.

## Argumen skrip {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Pemisah `--` menjaga agar flag khusus skrip tidak dikonsumsi oleh Xec. Skrip
menerima string yang tersisa melalui `args` dan konteks skripnya;
Xec tidak menyimpulkan skema argumen aplikasi.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Skrip berjalan secara lokal bahkan saat memilih target perintah SSH/kontainer/pod.
Hanya perintah yang dipanggil melalui target tersebut yang berjalan di sana. Operasi sistem berkas dan
HTTP sembarang tetap berada di proses JavaScript lokal.

## Parameter tugas {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Nilai mengenali boolean, angka, dan JSON yang valid. Pengutipan shell tetap berlaku;
string JSON memerlukan tanda kutip ganda di dalam argumen yang dikutip shell. Nama bertitik
tetap menjadi kunci literal alih-alih membuat objek bersarang. Pasangan `-p` eksplisit mendapat
prioritas lebih tinggi daripada parameter yang diurai dari token tugas di belakang. Argumen tugas
tanpa nama ditolak.

Definisi parameter tugas mengontrol nilai yang diperlukan, nilai bawaan, tipe, dan
batasannya. Parameter yang diteruskan bukan merupakan izin untuk memperlakukan isinya sebagai sumber shell.
Lihat [parameter tugas](../../configuration/tasks/simple-tasks.md#parameters).

## Batasan pratinjau dan rilis {#preview-and-release-boundary}

Versi terbit **0.12.0** tidak mematuhi dry-run untuk eksekusi skrip/eval dan memiliki
interpolasi perintah YAML mentah yang tidak aman. Jangan gunakan dry-run rilis tersebut sebagai jaminan
tanpa efek atau meneruskan input tidak tepercaya ke perintah YAML-nya.

Pada **Xec 0.13.0**, `--dry-run` tidak memuat skrip, mengevaluasi kode sebaris,
memulai REPL, menyelesaikan target tugas, menjalankan kondisi, atau menginisialisasi penyedia rahasia.
Jika konfigurasi memerlukan `${cmd:...}` atau nilai penyedia rahasia, pratinjau gagal dengan
alasan nilai tidak diketahui yang eksplisit, bahkan ketika konfigurasi tersebut dipercaya sebelumnya.
Pratinjau tugas menampilkan operasi yang ditulis dengan nilai yang belum dievaluasi. Pratinjau bukanlah
tanda terima eksekusi, pemeriksaan kesiapan target, atau simulasi rollback.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Pastikan rilis yang berisi perbaikan tersebut sudah terinstal sebelum mengandalkan
perilaku baru tersebut.

## Kesalahan dan hasil {#errors-and-results}

Tugas yang gagal menyebabkan CLI gagal. Kode keluar bukan nol dari perintah yang selesai tetap
dipertahankan. Pembatalan atau pengakuan yang hilang dapat meninggalkan hasil yang tidak diketahui;
periksa operasi yang mendasarinya sebelum mencoba ulang efek samping.

Pemanggil pustaka menggunakan `TaskManager.run()` dan memeriksa `TaskResult.success`. Kegagalan
tugas dapat dikembalikan sebagai hasil alih-alih ditolak sebagai Promise. Skrip
yang menangkap kegagalan dan keluar secara normal telah menyatakan keberhasilan kepada pemanggilnya.

`run` diimplementasikan oleh `RunCommand`, `TaskManager`, `TaskExecutor`, dan adapter
`ScriptLoader` bersama. Konfigurasi dan tugas berada di `@xec-sh/ops`; tidak ada
`ScriptRunner` terpisah atau mesin konfigurasi duplikat khusus CLI.

## Lihat Juga {#see-also}

- [Tugas](../../configuration/tasks/overview.md)
- [CLI, skrip, dan API pustaka](../../introduction/when-to-use.md)
- [Perintah proyek](../custom/creating-commands.md)
- [Referensi perintah](../cli-reference.md)
