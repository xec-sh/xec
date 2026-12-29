---
title: "watch"
description: "Pantau direktori tertentu dan jalankan perintah, tugas, atau skrip"
slug: "/id/docs/commands/built-in/watch"
locale: "id"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Pantau berkas pada target lokal, SSH, Docker, atau Kubernetes dan jalankan tindakan saat perubahan teramati. Gunakan direktori sumber yang kecil alih-alih seluruh checkout ketika berkas hasil build dan dependensi tidak relevan.

## Sinopsis {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argumen {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name`, atau `pods.name`.
- `[paths...]`: direktori yang akan dipantau; default-nya adalah direktori saat ini.

## Opsi {#options}

| Opsi | Arti |
| --- | --- |
| `--command <command>` | Menjalankan perintah shell pada target yang dipilih. |
| `--task <task>` | Menjalankan tugas Xec yang telah dikonfigurasi. |
| `--script <script>` | Menjalankan skrip JavaScript atau TypeScript melalui Xec. |
| `--pattern <pattern>` | Menyertakan pola nama dasar (basename); dapat diulang. |
| `--exclude <pattern>` | Mengecualikan path; semantiknya bergantung pada target, di bawah ini. |
| `-d, --debounce <ms>` | Menunda tindakan setelah rentetan perubahan; default `300`. |
| `--initial` | Menjalankan sekali setelah pemantau siap. |
| `--poll` | Menggunakan polling sistem berkas untuk target **lokal**. |
| `--interval <ms>` | Interval polling lokal atau interval fallback jarak jauh; default `1000`. |
| `-p, --profile <profile>` | Memilih profil konfigurasi. |
| `-i, --interactive` | Meminta input target, path, dan tindakan secara interaktif. |
| `-c, --config <path>` | Memilih berkas konfigurasi. |
| `--dry-run` | Mencetak target, path, dan tindakan yang dipilih tanpa memulainya. |
| `--quiet`, `--verbose` | Mengontrol output diagnostik. |

Berikan satu tindakan: `--command`, `--task`, atau `--script`.

## Contoh {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Sintaks Pola {#pattern-syntax}

`--pattern` mencocokkan **nama dasar** (basename), bukan path relatif lengkap. Gunakan pola sederhana `*` dan `?`, misalnya `*.ts` atau `config?.json`. Ulangi opsi ini untuk beberapa jenis berkas. Ekspansi kurung kurawal dan glob path rekursif bukan merupakan kontrak pencocokan yang didukung.

Dalam kode sumber saat ini, semua tanda baca selain `*` dan `?` dicocokkan secara harfiah. Misalnya, pola `*.ts` cocok dengan `report.ts` dan melewatkan `reports`.

Path posisional lokal seperti `src/**/*.ts` memilih root pemantauan `src` dan mencocokkan segmen nama dasar akhirnya secara rekursif. Sebaiknya gunakan root eksplisit dan `--pattern '*.ts'`; cara ini juga memperjelas cakupan yang dipindai.

## Pola Pengecualian {#exclude-patterns}

Untuk pemantauan lokal, pengecualian berupa fragmen path literal. Gunakan `node_modules`, `.git`, `dist`, atau `.test.`; `**/*.test.*` bukanlah glob pengecualian lokal.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Pada target jarak jauh, pengecualian diteruskan ke `inotifywait --exclude`, yang pencocokannya berupa ekspresi reguler. Fallback jarak jauh berbasis stat tidak menyediakan peristiwa pengecualian per berkas.

## Jenis Tindakan {#action-types}

Perintah berjalan pada target yang dipilih. Skrip menggunakan loader skrip Xec dengan target yang dipilih dan mesin eksekusi di dalam konteksnya. Tugas menggunakan definisi tugas yang dikonfigurasi proyek. Tindakan yang gagal akan dilaporkan dan pemantauan tetap berlanjut.

## Debouncing {#debouncing}

Perubahan dalam interval tenang digabungkan menjadi satu tindakan terjadwal. Interval yang lebih lama mengurangi beban kerja saat menyimpan beberapa berkas:

```bash
xec watch local src --task build --debounce 1000
```

Debouncing bukanlah penjadwal build: perubahan berikutnya dapat memulai tindakan selagi tindakan sebelumnya masih berjalan. Alur kerja yang harus menserialisasikan atau mengoordinasikan build sebaiknya mengatur kebijakan tersebut melalui [API alur kerja Ops](../../ops/workflow.md).

## Polling vs Pemantau Bawaan {#polling-vs-native-watchers}

Pemantauan lokal bawaan menggunakan `fs.watch` milik Node dan bergantung pada notifikasi sistem operasi. Pilih `--poll` untuk sistem berkas yang notifikasinya tidak andal. Polling memindai root yang dipilih setiap interval dan mengamati identitas berkas, ukuran, serta metadata modifikasi; cara ini dapat mendeteksi penggantian atomik meskipun penulis berkas mempertahankan waktu modifikasinya.

Polling membutuhkan kerja sistem berkas yang sebanding dengan jumlah berkas yang dipilih. Polling tidak mengamati perubahan yang dibuat lalu dihapus seluruhnya di antara dua pemindaian. Kedua mode tersebut bukanlah jurnal peristiwa yang tahan lama (durable).

## Implementasi Pemantauan Jarak Jauh {#remote-watching-implementation}

Target SSH, Docker, dan Kubernetes menjalankan `inotifywait` melalui eksekusi perintah target masing-masing. Jika alat tersebut tidak tersedia, shell jarak jauh beralih ke perbandingan waktu modifikasi berkas maksimum. `--interval` dibulatkan ke detik penuh, dengan minimum satu detik. `stat` versi GNU dan BSD sama-sama didukung.

Fallback ini melaporkan perubahan tingkat direktori, bukan urutan penambahan dan penghapusan berkas yang tanpa kehilangan; perubahan yang tidak mengubah waktu modifikasi maksimum mungkin tidak terdeteksi. `--poll` memilih backend FileWatcher lokal dan tidak memaksa penggunaan transport jarak jauh yang berbeda. Tidak ada jaminan sambung ulang otomatis apabila proses pemantauan atau koneksi jarak jauh gagal.

## Penanganan Kesalahan {#error-handling}

Pemantau lokal menjadi siap hanya setelah seluruh root berhasil diterima. Root yang hilang atau tidak dapat dibaca akan gagal sebelum pesan kesiapan atau tindakan awal dijalankan. Kesalahan pemantau berikutnya atau penutupan tak terduga akan menggagalkan perintah latar depan dan melepaskan sumber daya pemantauannya. Kegagalan tindakan bersifat terpisah: kegagalan dicatat sementara pemantau tetap mengamati.

## Penanganan Sinyal {#signal-handling}

`SIGINT` atau `SIGTERM` pertama membatalkan perintah dan menunggu tindakan miliknya serta pembersihan pemantau selesai. Xec melaporkan waktu pembersihan yang telah berlalu. Sinyal terminasi kedua secara eksplisit memaksa keluar; hal ini dapat menyisakan pembersihan yang tidak lengkap. Tidak ada handler muat ulang konfigurasi `SIGUSR1`.

## Kode Keluar {#exit-codes}

Status keluar adalah `130` setelah `SIGINT` dan `143` setelah `SIGTERM`. Dry run yang berhasil mengembalikan `0`; kesalahan penyiapan pemantau atau runtime menggunakan [kode keluar CLI](../cli-reference.md#exit-codes) bersama, termasuk `10` untuk path yang hilang dan `11` untuk penolakan izin.

## Konfigurasi {#configuration}

Nilai default perintah ditempatkan di bawah `commands.watch` dalam `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Pemantauan Terprogram {#programmatic-watching}

Pemantau bersama tersedia dari `@xec-sh/loader/watch`. Nilai default-nya berbeda dari CLI: debounce `200` md, hanya ekstensi skrip, serta pengecualian untuk `node_modules`, `.git`, `dist`, `coverage`, dan `.turbo`. Atur `extensions: []` untuk mengamati setiap jenis berkas. `ignore` berisi fragmen path literal.

Dalam kode sumber saat ini, baik pemantau bawaan sistem maupun pemantau yang menggunakan polling mencocokkan fragmen ini dengan path relatif terhadap setiap direktori akar yang dipilih. Jika Anda memilih `dist/src` secara eksplisit, filter bawaan menyertakan `dist/src/index.ts` dan tetap mengecualikan `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Pasang listener sebelum memanggil `start()`. `ready` berarti setiap root yang dipilih telah dipantau; `error` menutup pemantau dan `close` melaporkan batas siklus hidup tersebut. Peristiwa memuat `path` absolut dan `relativePath` relatif terhadap root pemantauan. `persistent` bernilai default `true`; gunakan `false` hanya untuk pemantau latar belakang yang tidak boleh menahan proses tetap hidup. `close()` bersifat idempoten. Memulai pemantau yang sudah dimulai tidak membuat langganan ganda; pemantau yang sudah ditutup tidak dapat dimulai ulang.

Pemanggil bertanggung jawab atas build awal apa pun. Pemantau tidak mensintesis perubahan berkas awal atau menserialisasikan handler peristiwa asinkron.

## Perintah Terkait {#related-commands}

- [run](run.md): jalankan skrip dan tugas.
- [on](on.md): jalankan perintah pada host SSH.
- [in](in.md): jalankan perintah di dalam kontainer atau pod.
- [logs](logs.md): periksa log target.
