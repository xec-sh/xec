---
title: "Rilis paket terverifikasi"
description: "Deklarasikan kebijakan rilis sekali. Siapkan arsip tersegel, konfirmasi byte registri, dan rekonsiliasi GitHub dari tag Git yang sama."
slug: "/id/docs/ops/release"
locale: "id"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Rilis paket terverifikasi {#verified-package-releases}

Satu workspace memiliki satu perintah rilis. Inputnya adalah versi yang dimaksud, commit yang bersih, dan sebuah kebijakan. Rilis yang selesai memiliki dua output yang diperiksa secara independen: inventaris paket yang diterbitkan dan rilis GitHub publik untuk tag yang sama. Tag yang didorong (pushed) saja tidak membuktikan keduanya.

Untuk proyek baru, [daftarkan perintah workspace](#use-the-library-in-another-workspace) terlebih dahulu. Jalankan dari root repositori, di samping lockfile proyek.

## Merilis Xec {#release-xec}

Gunakan driver terpasang yang diterbitkan dari root workspace. CLI menemukan `.xec/commands/release.ts`. Pertahankan graf paket di pnpm dan build di dalam tugas proyek yang sudah ada. Git, npm, pnpm, tar, dan CLI GitHub yang terautentikasi harus tersedia. Xec sendiri juga di-build dengan Bun dan Zig 0.15.2.

### Menerbitkan ke registri Omnitron {#private-registry}

Proyek menetapkan tujuannya dalam resep. Adaptor Omnitron menggunakan pembacaan publik dan publisher lokal untuk penulisan yang disetujui. Registri menerima ketiga cakupan proyek untuk pembacaan tanpa token. Gunakan [petunjuk pemasangan](../introduction/installation.md#project-installation) untuk konsumen.

Untuk rilis terkelola (managed) yang stabil, teruskan `--managed-registry` pada langkah penerbitan. Pengendali lokal menyediakan kredensial berumur pendek hanya untuk unggahan yang disetujui. Jauhkan publisher dari CI, repositori, dan build paket.

### Menyelesaikan rilis GitHub dan registri {#full-release}

Pilih versi yang belum digunakan dan tinjau inventaris serta rencananya. Perintah ini mengasumsikan proyek menggunakan registri Omnitron. Ganti VERSION dengan versi persisnya, tanpa huruf v di depan.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Persiapan meng-commit pembaruan versi dan changelog. Proses ini memasang snapshot beku dengan skrip instalasi dinonaktifkan, menjalankan build yang dipilih, dan memeriksa arsip sebelum menandai tag. Teruskan `--offline` ke persiapan jika store pnpm sudah memiliki setiap dependensi. Tinjau commit dan digest yang dihasilkan sebelum mendorong (push). Dorongan mengirim cabang dan tag persisnya secara atomik. Tunggu hingga alur kerja push yang dikonfigurasi pada commit tersebut lulus.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Dry run melaporkan bukti lokal. Ini tidak dapat memprediksi izin jarak jauh, status CI, atau status registri. Pengiriman (shipping) memeriksa hal-hal tersebut secara terpisah, mengunggah paket yang belum ada, memverifikasi arsip, dan merekonsiliasi rilis di GitHub. Tanda terima akhir mencatat kedua sumber, versi, commit, jumlah paket, dan URL.

Untuk Xec, Rilis GitHub stabil terbaru juga meminta deployment Pages terpisah. Periksa job **verify** di dalam eksekusi **Deploy Website** pada `main` untuk memastikan situs aktif. Untuk percobaan ulang atau pembaruan dokumentasi, ikuti [panduan deployment situs web](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog dan catatan rilis {#changelog-and-release-notes}

Commit perubahan di bawah judul `## Unreleased` pertama di setiap `CHANGELOG.md` yang berlaku. Saat versi berubah, persiapan memindahkan entri tersebut ke bagian bertanggal. Tinjau hasilnya di commit versi.

Catatan GitHub berasal dari riwayat Git dan inventaris paket. Tanpa baseline, catatan mencakup riwayat yang di-commit. Untuk delta rilis, teruskan `--notes-from` dengan ID commit lengkap dari rilis terbit sebelumnya saat mengirim atau memulihkan. Pertahankan baseline yang sama untuk percobaan ulang. Isi yang berbeda pada rilis GitHub yang sudah ada akan menghentikan operasi.

## Driver terbit dan penggunaan ulang produsen {#published-driver}

Pertahankan driver tetap disematkan secara independen dari paket yang sedang di-build. Pertahankan `.release-artifacts/VERSION/COMMIT` dan jurnalnya hingga verifikasi selesai. Pemulihan menggunakan arsip asli. Proyek yang memerlukan penggunaan ulang produsen yang mahal di berbagai upaya penerimaan dapat menggunakan opsi `prepareReleaseArtifacts` tingkat rendah `retainProducer`. Opsi ini memerlukan digest dari semua input eksternal dan fungsi penerimaan terpisah dalam snapshot khusus sumber.

## Kegagalan dan pemulihan {#failure-and-recovery}

| Bukti | Tindakan |
| --- | --- |
| Persiapan gagal sebelum penyegelan | Perbaiki penyebabnya, periksa commit versi, dan ulangi persiapan. |
| Kandidat yang didorong gagal pada CI wajibnya | Perbaiki penyebabnya. Gunakan versi baru untuk sumber yang diubah dan pertahankan tag lama tetap tidak berubah (immutable). |
| Respons unggahan atau GitHub hilang | Ulangi perintah pengiriman yang identik atau gunakan `--resume` sebagai pengganti `--ship`. Pertahankan flag registri dan rentang catatan. |
| Semua paket registri sudah ada, tetapi GitHub belum ada | Gunakan `--github-only --yes` dengan batch tersegel asli. Setiap artefak registri harus terverifikasi sebelum GitHub dapat ditulis. |

Gunakan `--github-only` hanya ketika semua unggahan sudah berhasil. Operasi ini memeriksa tag persisnya dan semua byte registri sebelum merekonsiliasi GitHub. Operasi ini melewati pemeriksaan alur kerja push dan tidak pernah meminta publisher registri. Hilangkan `--managed-registry` bahkan untuk registri Omnitron.

Untuk pemulihan historis, jalankan driver terpasang dengan `--workspace` yang menunjuk ke checkout bertag bersih yang berisi bukti rilis asli.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Pratinjau yang berhasil tetap memerlukan arsip tersegel, tag jarak jauh yang tepat, dan pembacaan ulang registri saat Anda mengonfirmasi.

### Unggahan masih menunggu registri {#an-upload-is-still-awaiting-the-registry}

Simpan jurnalnya. Bandingkan integritas dan byte unduhan registri dengan arsip tersegel. Batas waktu jaringan meninggalkan hasil yang tidak diketahui. Rekonsiliasi sebelum mencoba penulisan lain. Jangan pernah mengganti versi yang sudah ada dengan byte yang berbeda.

Jika paket yang dikirimkan masih belum ada setelah batas waktu, `--resume` dapat berhenti dengan `Upload outcome unknown`. Tunggu hingga registri mengekspos arsip dan coba lagi perintah yang sama. Paket yang tidak ada saja tidak dapat mengotorisasi unggahan lain. Hanya penolakan otorisasi yang cocok (`E401`, `ENEEDAUTH`, `E403`, atau `EOTP`) yang mengizinkan percobaan baru. Jika jurnal berisi hasil yang saling bertentangan, simpan jurnal dan arsip aslinya untuk investigasi. Jangan pernah menghapus entri untuk memaksa percobaan ulang.

### Melanjutkan saat GitHub menolak kunci SSH {#resume-when-github-rejects-the-ssh-key}

Periksa `git ls-remote --tags origin` dan `gh auth status` secara terpisah. Transportasi Git dan akses API GitHub bersifat independen. Pulihkan identitas yang disetujui dan ulangi tahap yang terganggu dengan input asli.

## Menggunakan pustaka di workspace lain {#use-the-library-in-another-workspace}

Misalkan workspace pnpm menerbitkan `@example/catalog` ke npm. Tandai root-nya sebagai `private` jika hanya mengelola workspace. Beri setiap paket publik sebuah versi dan skrip `build`. Jauhkan bukti yang dihasilkan dari Git dengan menambahkan `node_modules/`, `.release-artifacts/`, `.xec/cache/`, dan `.xec/.tmp/` ke `.gitignore`. Simpan arsip yang diterima dan jurnal tetap tersedia untuk percobaan ulang.

[Konfigurasikan pembacaan paket](../introduction/installation.md#project-installation) dan sematkan driver di root workspace.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Simpan kode berikut sebagai `.xec/commands/release.ts`. Ganti cakupan, paket wajib, dan repositori GitHub secara bersamaan. Pilih alur kerja yang berjalan pada push ke cabang rilis. Alur kerja yang hanya dipicu oleh tag atau pull request tidak dapat memenuhi pemeriksaan ini.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Build default menjalankan workspace publik dalam urutan dependensi. Berikan `build` hanya untuk mengganti build tersebut. Untuk memeriksa berkas terkemas aktual sebelum penyegelan, gunakan [pemverifikasi arsip bertipe](../scripting/basics/typescript-setup.md#complete-typescript-example) sebagai `verifyArtifact`.

Tujuan rilis secara default adalah npm bahkan ketika pnpm memasang dependensi dari mirror. Untuk cakupan Omnitron yang disetujui, atur `registry` ke `https://registry.omnitron.dev/` dan ikuti langkah [rilis terkelola](#full-release). Penerbitan terkelola memerlukan versi stabil dan berjalan di luar CI.

## Menjalankan resep melalui Xec {#run-the-recipe-through-xec}

Commit perintah, manifes, lockfile, dan aturan abaikan (ignore). Jalankan pemeriksaan lokal berikut dari checkout yang bersih. Ganti `1.2.0` dengan versi yang Anda usulkan.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Periksa inventaris, repositori, registri, dan alur kerja. Daftar menampilkan semua workspace publik. Rencana juga memeriksa cakupan dan paket wajib. Konfirmasikan setiap langkah secara terpisah. Untuk tujuan npm pada contoh, gunakan perintah ini dengan publisher npm yang terkonfigurasi dan CLI GitHub yang terautentikasi.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Memilih API publik {#public-release-api}

| Kebutuhan | API Publik |
| --- | --- |
| Mendaftarkan alur kerja pnpm lengkap dengan bantuan dan opsi asli | `workspaceRelease` dari `@xec-sh/cli/release` |
| Memeriksa bukti Git dan paket lokal secara terprogram | `planRelease(root, version)` dari `@xec-sh/ops/release`. Periksa `blockers` pada hasilnya. |
| Menerima arsip khusus proyek | `PrepareReleaseOptions['verifyArtifact']` dari `@xec-sh/ops/release` |
| Mengintegrasikan produsen yang ada di bawah kunci rilisnya sendiri | `shipRelease` dari `@xec-sh/ops/release` |

Untuk kasus terakhir, berikan inventaris yang diterima, commit persisnya, repositori, catatan, dan kebijakan CI. Callback `publish` pemanggil merekonsiliasi unggahan yang belum ada. Callback `verifyRegistry` terpisah harus memeriksa seluruh batch dan melempar kesalahan pada setiap ketidakcocokan. Pembuatan rilis GitHub hanya berjalan setelah verifikasi tersebut berhasil.

### Memeriksa arsip atau menerima batch {#accept-a-batch}

API ini tersedia di Xec 0.13.10. Tingkatkan driver yang disematkan dan pustaka Ops secara bersamaan sebelum menggunakannya.

Gunakan `verifyArtifact` saat pemeriksaan hanya mencakup satu paket. `manifest` dan `files`-nya berasal dari lintasan validasi yang sama yang memeriksa titik masuk terkemas. Misalnya, `files.has('binding.gyp')` mendeteksi input instalasi native implisit tanpa memulai proses tar lain. Jalur bersifat relatif terhadap root paket dan mengecualikan direktori. Konsumen independen dapat memanggil `inspectPackedPackage(root, file, pkg, run)` untuk memperoleh pasangan yang sama. Periksa SHA-512 yang diharapkan dengan `verifyReleaseArtifact(artifact)` saat membaca berkas yang disegel sebelumnya.

Gunakan `verifyArtifacts({ workspace, artifacts, run, signal })` untuk pemeriksaan integrasi yang memerlukan beberapa paket dari satu build. Ini berjalan sekali setelah semua pemverifikasi individual berhasil. Pilih arsip berdasarkan nama paket dari daftar imutabel, jalankan konsumen melalui `run`, dan lempar kesalahan pada setiap kegagalan. Xec memeriksa inventaris dan integritas setiap arsip lagi sebelum retensi. Pemeriksaan yang dibatalkan atau gagal mencegah penyegelan. Saat menggunakan `retainProducer`, letakkan penerimaan di callback `verify`-nya. Callback tersebut menerima snapshot sumber baru dan tidak dapat digabungkan dengan salah satu pemverifikasi workspace.

### Memeriksa progres lokal dan bukti CI {#release-evidence}

`publicationProgress(prepared, registry)` membaca jurnal lokal untuk satu tujuan. Ini mengembalikan hitungan untuk `total`, `confirmed`, dan `unattempted`, nama untuk `waiting` dan `uncertain`, serta nama paket dan kode penolakan untuk setiap entri `rejected`. Ini tidak pernah mengunggah atau menghubungi registri. Gunakan `verifyPublishedRelease` untuk pembacaan ulang registri secara independen.

Saat alur kerja dapat berhasil dengan job yang dilewati, berikan nama tampilan job yang tepat di `requiredCI.jobs`. Xec memeriksa satu hasil berhasil per nama pada push terbaru dan memeriksa bahwa run serta attempt tidak berubah sebelum menerbitkan. Untuk attempt alur kerja yang dipilih secara terpisah, panggil `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` setelah memverifikasi sumbernya. Kecocokan duplikat, daftar job tidak lengkap, dan alur kerja dengan lebih dari 100 job akan menghentikan pemeriksaan.

## Lihat juga {#see-also}

- [Modul Ops](./index.md)
- [Otomatisasi pertama](../guides/automation/first-automation.md)
