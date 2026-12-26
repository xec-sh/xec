---
title: "Instalasi"
description: "Pasang CLI proyek yang dapat direproduksi atau gunakan pustaka Xec secara langsung"
slug: "/id/docs/introduction/installation"
locale: "id"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Instalasi {#installation}

Untuk repositori bersama, pasang CLI sebagai dependensi pengembangan dengan versi eksak dan
commit lockfile pengelola paket. Engineer, CI, dan agen kemudian menggunakan rilis
terpublikasi yang sama. Instalasi global berguna untuk pekerjaan terminal ad hoc.

## Persyaratan sistem {#system-requirements}

- **CLI membutuhkan Node.js 22.18.0 atau lebih baru**. Core dan SSH membutuhkan
  Node.js 20.19.0 atau lebih baru; batas minimum pustaka lain tercantum di manifesnya masing-masing; mengimpor pustaka tidak menurunkan persyaratan CLI.
- Linux, macOS, dan Windows adalah target yang didukung. Alur kerja pengujian unit utama saat ini
  berjalan di Linux dan Windows; hal ini bukan klaim bahwa setiap target native
  diuji pada setiap OS di setiap eksekusi CI.
- Gunakan npm atau pnpm. Checkout untuk berkontribusi menggunakan versi pada `packageManager`.
- SSH membutuhkan server yang dapat dijangkau, kredensial, dan kebijakan host-key. Paket
  `@xec-sh/ssh` menangani koneksi tanpa klien OpenSSH sistem.
- Operasi Docker membutuhkan daemon Docker dan Docker CLI yang dapat dijangkau. Operasi Kubernetes
  membutuhkan `kubectl`, sebuah konteks, dan izin klaster yang sesuai.

CLI memuat TypeScript; menjalankannya tidak memerlukan instalasi global `tsx` atau
`ts-node`. Eksekusi bukanlah pemeriksaan tipe: gunakan pemeriksaan TypeScript proyek Anda
secara terpisah.

## Instalasi proyek {#project-installation}

Mulailah di direktori yang berisi `package.json`. Untuk proyek baru, buat
berkas tersebut dengan `npm init -y`. Pilih konfigurasi untuk pengelola paket Anda.

Registri Omnitron melayani `@xec-sh/*`, `@kysera/*`, dan `@omnitron-dev/*`
serta menjadi proksi dependensi pihak ketiga publik. Anda dapat membaca metadata paket
dan mengunduh arsip tanpa akun atau token.

Jika proyek Anda juga menggunakan paket privat, biarkan cakupan (*scope*) paket tersebut tetap ditetapkan ke
registri yang berwenang sebelum mengubah pengaturan default.

Untuk npm, atur registri default dan ketiga cakupan tersebut di `.npmrc` proyek.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Untuk pnpm 12, gabungkan entri ini ke dalam `pnpm-workspace.yaml` di akar proyek.
Entri `"@"` memilih registri default untuk dependensi lainnya.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Commit konfigurasi proyek bebas-token tersebut bersama manifes dan lockfile Anda.
Gunakan berkas yang sama di CI.

Contoh berikut memin CLI pada Xec 0.13.10. Pilih versi terpublikasi
yang memenuhi kebijakan dependensi proyek Anda. Pasang secara lokal dengan npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Atau gunakan pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Gunakan `npm ci` atau `pnpm install --frozen-lockfile` untuk mereproduksi instalasi.

Setelah mendefinisikan [pemeriksaan katalog](../guides/automation/first-automation.md),
Anda dapat mempertahankan titik masuk `npm run check` yang sudah ada. Berkas eksekusi lokal
sudah berada pada `PATH` di dalam skrip paket.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Pastikan tugas tersebut memanggil *test runner* secara langsung. Memanggil `npm run check` di dalam
tugas ini akan memulainya lagi secara berulang. Jika setiap pemanggil sudah menggunakan `xec run check`,
hilangkan alias tersebut. Gunakan `pnpm exec xec inspect tasks` untuk menemukan tugas yang dikonfigurasi
dan `pnpm exec xec --help` untuk perintah bawaan serta perintah proyek.

Untuk [CI dengan pnpm terkunci](../recipes/integration/github-actions.md#xec-action-setup),
commit juga `packageManager` yang eksak seperti `"pnpm@12.31.0"` di
`package.json`. Tinjau entri pengelola paket terkait dan hash arsip platform
di `pnpm-lock.yaml` sebelum menggunakan commit tersebut pada runner.

## Instalasi pustaka {#package-overview}

Gunakan [pengaturan registri proyek](#project-installation) yang sama untuk pustaka.
Pasang hanya paket yang digunakan aplikasi Anda.

| Paket | Tanggung Jawab |
| --- | --- |
| `@xec-sh/core` | Eksekusi perintah lokal, SSH, Docker, dan Kubernetes |
| `@xec-sh/ssh` | Koneksi SSH, saluran, SFTP, dan penerusan |
| `@xec-sh/linux-fs` | Publikasi berkas atomik tanpa menimpa dan verifikasi pohon Linux |
| `@xec-sh/ops` | Konfigurasi, tugas, pipeline, alur kerja, dan rilis |
| `@xec-sh/loader` | Pemuatan skrip/modul dan utilitas runtime |
| `@xec-sh/kit` | Prompt terminal, indikator progres, dan pemformatan |
| `@xec-sh/testing` | Fixture sekali pakai dan integrasi Vitest |
| `@xec-sh/cli` | Berkas eksekusi `xec` dan penemuan perintah proyek |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Untuk proyek ESM (`"type": "module"` di `package.json`), buat `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

Pustaka ini tidak menyuntikkan global skrip CLI. Impor API yang digunakan oleh
aplikasi Anda. Helper pengujian memerlukan instalasi Vitest yang kompatibel; periksa
peer dependency yang dideklarasikan paket tersebut sebelum menambahkannya.

## Instalasi global {#global-installation-recommended}

Instalasi npm global mengabaikan `.npmrc` proyek. Atur registri untuk perintah
ini tanpa mengubah default bagi proyek lain.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

CLI yang terpasang secara global dapat berbeda dari CLI yang dipin proyek. Gunakan
`npm exec -- xec` atau `pnpm exec xec` di dalam proyek ketika reproduksibilitas penting.

## Perilaku platform {#platform-specific-setup}

Sintaks shell tidak otomatis bersifat portabel hanya karena API eksekusinya sama.
Sebagai contoh, `cmd.exe` di Windows mendukung `&&` tetapi menggunakan `%NAME%` alih-alih ekspansi
`$NAME` POSIX. Utilitas POSIX tidak otomatis terpasang di Windows.
Gunakan API Node.js untuk operasi berkas yang portabel atau pilih shell secara eksplisit apabila
keberadaannya merupakan bagian dari kontrak lingkungan Anda. Lihat
[skrip portabel](./portable-scripts.md).

## Instalasi kontainer {#docker-installation}

Gunakan citra Node yang memenuhi persyaratan CLI. Contoh ini mengasumsikan lockfile proyek
yang sudah memin `@xec-sh/cli`, berkas `inspect.ts`, dan `.npmrc` proyek
yang hanya berisi pengaturan registri publik seperti ditunjukkan di atas.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Jauhkan profil pengguna dan kredensial dari konteks build. Jika dependensi privat terpisah
membutuhkan kredensial, pasang rahasia BuildKit khusus untuk
langkah instalasi.

Sebuah kontainer tidak otomatis mendapatkan akses daemon Docker atau klaster. Berikan
kapabilitas tersebut hanya jika alur kerja membutuhkannya.

## Instalasi kontributor {#development-installation}

Checkout Xec sudah menyertakan
[konfigurasi registrinya](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Anda dapat memasang dan memverifikasi kode sumber secara lokal tanpa kredensial.
Publikasi membutuhkan [peran publisher](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Pasang Bun untuk Kit. Build workspace penuh juga membutuhkan Zig 0.15.2 untuk membangun
helper Linux. Repositori pengembangan memin Xec terpublikasi untuk perintah proyek `.xec`
miliknya sendiri. Membangun paket kandidat menguji produk yang sedang dikembangkan; hal ini bukan
prasyarat agar CLI terpublikasi dapat mengelola repositori. Ikuti
[panduan kontribusi](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) repositori saat ini
untuk pemeriksaan terfokus.

## Verifikasi dan pemecahan masalah {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Jika instalasi publik meminta kredensial atau menghubungi registri lain, periksa
penimpaan cakupan (*scope override*), pengaturan lingkungan, dan URL arsip absolut di lockfile.
Sesi pengguna yang tersimpan juga dapat mengirimkan kredensial usang. Cobalah profil pengguna yang bersih.
Perintah berikut menampilkan daftar versi yang tersedia tanpa memasang apa pun.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Jika pnpm memblokir versi baru karena tanggal publikasinya, tunggu hingga
versi tersebut memenuhi kebijakan usia rilis proyek Anda. Pertahankan pemeriksaan integritas tetap aktif.

Jika startup gagal, periksa versi Node, berkas eksekusi yang diselesaikan, dan apakah
dependensi lokal dipasang dari lockfile. Modul proyek yang hilang
harus dipasang di proyek tersebut; membersihkan setiap cache atau menambahkan
transpiler global tidak akan memperbaiki deklarasi dependensinya.

Jika instalasi global membutuhkan hak akses tinggi, utamakan instalasi proyek
atau pengelola versi Node dengan direktori instalasi milik pengguna.

## Pembaruan dan pencopotan {#updating-xec}

Perbarui secara terencana, tinjau lockfile, dan jalankan pemeriksaan proyek yang terdampak:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Ganti `0.13.10` dengan rilis yang ingin Anda adopsi. Perbarui hanya paket yang benar-benar
digunakan proyek Anda. Untuk mencopot pemasangan, gunakan `npm uninstall @xec-sh/cli` atau
`npm uninstall --global @xec-sh/cli`; pertahankan konfigurasi proyek dan data
operasional kecuali Anda memang bermaksud menghapusnya secara terpisah.

## Lihat juga {#see-also}

- [Mulai cepat](./quick-start.md): alur kerja pertama yang lengkap.
- [Ekosistem paket](./ecosystem.md): batasan paket dan titik masuk.
- [Pemecahan masalah konfigurasi](../configuration/advanced/troubleshooting.md).
