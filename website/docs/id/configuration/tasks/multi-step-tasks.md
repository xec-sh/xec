---
title: "Tugas Multi-Langkah"
description: "Susun tugas dengan urutan terprediksi, paralelisme terbatas, pembersihan eksplisit, dan hasil kegagalan"
slug: "/id/docs/configuration/tasks/multi-step-tasks"
locale: "id"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Tugas Multi-Langkah {#multi-step-tasks}

Pipeline mengoordinasikan perintah yang termasuk dalam satu operasi. Pipeline dapat menghentikan
pekerjaan yang mengantre setelah kegagalan dan menjalankan pembersihan eksplisit. Pipeline tidak
menyediakan transaksi tahan lama, rollback layanan otomatis, atau pengiriman tepat sekali (exactly-once).

Kontrak eksekusi yang diperbaiki di bawah ini tersedia di **Xec 0.13.0**. Rilis
0.12.0 kehilangan beberapa nilai bawaan yang diwariskan dan dapat melewati `alwaysRun` setelah fail-fast;
lihat [batasan versi](./overview.md#version-boundary).

## Struktur Dasar Multi-Langkah {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Langkah dijalankan secara berurutan secara bawaan. Perintah berikutnya dimulai hanya setelah perintah
sebelumnya selesai. `timeout` berlaku untuk setiap perintah, bukan untuk total pipeline.

## Tipe Langkah {#step-types}

Sebuah langkah memilih tepat satu di antara `command`, `task`, atau `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

File laporan adalah skrip milik proyek. Tugas bersarang mewarisi parameter, lalu
menerapkan nilai bawaannya sendiri untuk nilai yang tidak ada. Parameter wajib yang hilang, siklus,
dan penyarangan melebihi sepuluh tugas gagal secara eksplisit. Argumen skrip berupa string yang
diteruskan melalui konteks skrip Xec; tugas bersarang menerima parameter, bukan `args`.

## Cakupan eksekusi {#execution-scope}

Target, lingkungan, direktori kerja, dan batas waktu perintah milik tugas induk
mengalir ke langkah dan tugas bersarang. `step.target` memilih target yang berbeda untuk
langkah tersebut; `step.env` menimpa lingkungan tugas, dan lingkungan pemanggil memiliki
prioritas tertinggi. Sebuah langkah tidak mendefinisikan `workdir` atau `timeout` sendiri. Opsi
pemanggil yang diwariskan juga didahulukan atas nilai bawaan tugas bersarang. Gunakan tugas tingkat
atas terpisah atau handle eksekusi TypeScript eksplisit bila diperlukan cakupan yang berbeda.

`step.targets` mendukung fan-out perintah terbatas. Ini tidak dapat digabungkan dengan satu
target tunggal, langkah skrip/tugas bersarang, atau handler pemulihan objek. Susun
tugas per-target terpisah ketika pemulihan bergantung pada mesin yang mengalami kegagalan.

## Eksekusi Kondisional {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Sebuah kondisi dapat berupa boolean, angka, atau string ekspresi; angka nol bernilai salah.
Kondisi salah mencatat langkah yang dilewati. Ekspresi yang tidak valid atau nilai yang tidak
terselesaikan menjadi kesalahan, bukan pelompatan yang berhasil. Kondisi menggunakan evaluator
ekspresi konfigurasi; kondisi tidak mengeksekusi JavaScript atau perintah shell sembarang.

## Keluaran terdaftar {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` menyimpan stdout yang telah dipangkas di `vars` untuk langkah berurutan berikutnya. Ini bukan
pengurai JSON atau artifak persisten. Keluaran kosong dapat didaftarkan. Langkah yang gagal atau
dilewati tidak memberikan nilai baru. Teks yang disimpan tetap berupa data, bahkan ketika
mengandung `${cmd:...}`. Langkah paralel tidak dapat mendaftarkan keluaran yang saling bergantung.

## Kegagalan dan pembersihan {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Proyek harus menyediakan `report` dan `fixture:release`. Pembersihan hanya boleh menangani
sumber daya milik operasi ini dan harus aman ketika penyiapan belum selesai.

| Pengaturan | Efek |
| --- | --- |
| `failFast: true` (bawaan) | Berhenti memulai langkah biasa setelah kegagalan yang tidak ditangani |
| `failFast: false` | Lanjutkan langkah biasa sambil tetap mempertahankan kegagalan |
| `onFailure: continue` atau `ignore` | Secara eksplisit menerima langkah yang gagal ini untuk kelanjutan pipeline dan keberhasilan agregat; langkah tetap berstatus gagal di dalam hasil |
| `onFailure: abort` | Hentikan langkah biasa yang mengantre meskipun fail-fast dinonaktifkan |
| `onSuccess: abort` | Akhiri pekerjaan biasa setelah langkah yang berhasil ini |
| `alwaysRun: true` | Jalankan langkah ini bahkan ketika pekerjaan biasa telah berhenti |

Kesalahan evaluasi kondisi tidak dapat diterima sebagai kondisi berhasil oleh
handler kesalahan. Kegagalan pembersihan juga menggagalkan pipeline. Hasil tetap berada dalam urutan
sumber dengan indeks yang stabil dan alasan pelompatan, sehingga nama tampilan duplikat tidak
mengubah klasifikasi kegagalan.

## Percobaan ulang dan pemulihan {#retry-and-recovery}

Objek `onFailure` dapat menentukan `retry` dan `delay` untuk **satu perintah pada satu
target**. Hanya keluaran perintah bukan-nol yang terkonfirmasi yang dicoba ulang. Batas waktu, transpor
yang dibatalkan, atau hasil yang tidak diketahui tidak diulang secara membabi buta. Penulis tugas tetap
harus memastikan bahwa mengulang perintah yang selesai gagal adalah aman.

Setelah percobaan ulang habis, `onFailure.command` atau `onFailure.task` dapat menjalankan tindakan
pemulihan eksplisit. Pilih salah satu. Hasilnya dicatat secara terpisah sebagai `recovery`; bahkan
pembersihan yang berhasil tidak mengubah tindakan gagal aslinya menjadi berhasil. Jika pemulihan gagal juga,
kedua kesalahan tetap tersedia.

Untuk deployment, periksa keadaan operasi yang sebenarnya sebelum memutuskan untuk mencoba ulang.
Gunakan [Pipeline API](../../ops/pipeline.md) atau pemilik deployment asli sistem ketika kontrak
keadaan/rollback-nya diperlukan; penjadwalan YAML saja tidak menyediakan kontrak tersebut.

## Eksekusi Paralel {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Gunakan ini hanya untuk operasi yang independen. Batas paralel bawaan adalah 8.
Fail-fast menghentikan langkah yang mengantre tetapi menunggu langkah yang sudah dimulai. Langkah `alwaysRun`
membentuk fase pembersihan terurut setelah semua pekerjaan biasa yang dimulai selesai, mencegah
pembersihan berpacu dengan worker yang masih berjalan.

Skrip dalam-proses tidak dapat dijalankan dalam pipeline paralel, termasuk melalui tugas bersarang.
Efek proses/globalnya tidak dapat diisolasi oleh Promise. Gunakan langkah perintah untuk proses
program yang terisolasi, atau biarkan program TypeScript memiliki konkurensinya secara eksplisit.

## Lihat Juga {#see-also}

- [Kontrak tugas dan batasan rilis](./overview.md)
- [Tugas perintah dan skrip](./simple-tasks.md)
- [Parameter dan konfigurasi](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
