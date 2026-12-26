---
title: "Konteks Eksekusi Skrip"
description: "Pilih di mana perintah dijalankan, baca argumen skrip, dan jaga agar efek lokal serta jarak jauh tetap eksplisit."
slug: "/id/docs/scripting/basics/execution-context"
locale: "id"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Konteks Eksekusi Skrip {#script-execution-context}

Sebuah skrip berjalan di dalam proses Xec lokal. Perintah-perintahnya dapat dijalankan secara lokal maupun pada host SSH, kontainer Docker, atau pod Kubernetes yang dipilih oleh CLI. Perbedaan ini penting: membaca file lokal dan menjalankan perintah di server adalah dua efek yang terpisah.

## Memahami `$target` dan `$` {#understanding-target-and-}

| Engine | Tempat perintahnya dijalankan |
| --- | --- |
| `$` | Mesin lokal yang menjalankan Xec |
| `$target` | Target yang dipilih oleh `xec run`, `xec on`, atau `xec in` |

`xec run inspect.ts`, `xec inspect.ts`, dan `xec -e` mengikat kedua engine ke mesin lokal. `xec on hosts.staging inspect.ts` mengikat `$target` ke host SSH yang dikonfigurasi; `$` tetap lokal. Memilih target jarak jauh tidak memindahkan skrip itu sendiri.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Perintah jarak jauh yang gagal tidak boleh jatuh kembali (*fall back*) ke `$`: hal itu akan mengubah mesin mana yang menerima operasi. Tangani kegagalannya atau hentikan alur kerja.

## Variabel Konteks Global {#global-context-variables}

Xec menyediakan nilai-nilai berikut saat memuat sebuah skrip:

| Global | Arti |
| --- | --- |
| `$` | Engine eksekusi lokal yang dapat dipanggil |
| `$target` | Engine eksekusi yang dapat dipanggil dan terikat pada target terpilih |
| `$targetInfo` | Identitas dan konfigurasi target |
| `args` | Argumen yang diteruskan ke skrip, tanpa eksekutabel atau path skrip |
| `argv` | Interpreter, path skrip, lalu argumen skrip |
| `__filename`, `__dirname` | File lokal dan direktori skrip |

Variabel global ini milik runner Xec. `node inspect.ts` biasa tidak menyediakannya. Pustaka yang ditujukan untuk kedua lingkungan harus menerima engine sebagai argumen alih-alih bergantung pada variabel global sekitar.

### Informasi Target {#target-information}

`$targetInfo.type` bernilai `local`, `ssh`, `docker`, atau `kubernetes`. `name` mengidentifikasi target yang dipilih; `host`, `container`, `pod`, dan `namespace` adalah metadata opsional untuk tipe target yang bersangkutan.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Gunakan identitas tersebut untuk memvalidasi prasyarat skrip. Jangan mencatat seluruh objek `config` ke log: objek tersebut dapat berisi pengaturan autentikasi.

## Fungsi Utilitas {#utility-functions}

Runner juga menyediakan utilitas dari `@xec-sh/ops`, termasuk `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml`, dan `csv`. Pembantu terminal mencakup `log`, `echo`, `prism`, `kit`, dan `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Utilitas sistem file beroperasi pada mesin lokal, bahkan ketika `$target` bersifat jarak jauh. `glob` mengembalikan path relatif terhadap direktori kerjanya dengan pemisah `/` di setiap platform; `{ absolute: true }` mengembalikan path absolut asli sistem. `*` cocok di dalam satu direktori dan `**` dapat melintasi direktori. Lihat [Pengaturan TypeScript](./typescript-setup.md#type-definitions-for-global-context) untuk deklarasi global lengkap dan konfigurasi editor.

## Bekerja dengan Banyak Target {#working-with-multiple-targets}

Jalankan skrip yang sama terhadap target yang telah dideklarasikan:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Di dalam skrip, gunakan `$target` untuk perintah yang ditujukan pada pilihan tersebut. Jika skrip membutuhkan satu tipe target tertentu, tolak pilihan yang tidak kompatibel sebelum membuat perubahan:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Untuk beberapa target yang dikonfigurasi secara terpisah dalam satu alur kerja, gunakan [adapter Core](../../core/execution-engine/adapters/concept.md) atau [pipeline](../../ops/pipeline.md). Gunakan ulang kontrak koneksi dan pembatalannya alih-alih memanggil proses CLI lain untuk merekonstruksi target.

## Penguraian Parameter {#parameter-parsing}

Skrip menerima `args` mentah. `parseArgs` yang disediakan menangani flag sederhana, pasangan `--key=value`, dan argumen posisional:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Nilai tetap berupa string atau boolean. Validasi nilai yang wajib sebelum melakukan efek apa pun. Ketika alur kerja membutuhkan opsi bertipe, teks bantuan (*help*), atau pelengkapan otomatis (*completion*), definisikan [perintah proyek](../../commands/custom/creating-commands.md) dengan skema perintah Xec alih-alih membangun pengurai argumen lain.

Flag milik CLI seperti `--watch` dan `--dry-run` dikonsumsi oleh runner. Letakkan setelah `--` untuk meneruskannya ke skrip: `xec run inspect.ts -- --dry-run`. Skrip yang menerima argumen tersebut harus mengimplementasikan perilaku dry-run-nya sendiri.

## Isolasi Konteks {#context-isolation}

Pemanggilan CLI memiliki prosesnya sendiri. Xec memulihkan variabel global yang disuntikkannya ketika skrip selesai. Xec tidak mengisolasi (*sandbox*) skrip atau melacak nilai sembarang yang ditetapkan ke `globalThis`.

Mode pantau (*watch mode*) menjalankan ulang kode dalam proses yang sama. Pembantu bercakupan modul dan pembersihan eksplisit menghindari kebocoran status, timer, atau sumber daya antar eksekusi. Jalankan hanya skrip dan impor yang Anda percaya.

## Konteks REPL {#repl-context}

Mulai runner interaktif dengan `xec run --repl`. Ini menyediakan engine lokal dan variabel global utilitas yang sama. Perintah REPL Node seperti `.help` dan `.clear` adalah perintah titik (*dot-commands*), bukan fungsi JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Perluasan Konteks Kustom {#custom-context-extension}

Pilih fungsi biasa dengan argumen engine eksplisit. Fungsi tersebut dapat diimpor, diuji, dan digunakan secara lokal maupun jarak jauh tanpa mengubah variabel global:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Variabel Lingkungan {#environment-variables}

Perintah lokal mewarisi lingkungan proses lokal. Deklarasikan lingkungan perintah jarak jauh secara eksplisit dengan `.env()`; jangan berasumsi target memiliki variabel atau alat lokal Anda.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec membaca `XEC_CONFIG` untuk memilih file konfigurasi, `XEC_PROFILE` untuk memilih profil, dan `XEC_DEBUG` untuk output debug. Penimpaan konfigurasi dibatasi pada jalur data yang didukung seperti `XEC_VARS_APP_NAME`; variabel lingkungan tidak dapat menggantikan perintah task. Lihat [variabel lingkungan](../../configuration/variables/environment.md) untuk kontrak konfigurasi pastinya. Teruskan rahasia melalui lingkungan atau penyedia rahasia yang dimaksudkan, dan jauhkan nilainya dari string perintah serta log.

## Praktik Terbaik {#best-practices}

- Validasi target dan argumen sebelum melakukan perubahan.
- Simpan persiapan lokal pada `$` dan operasi target terpilih pada `$target`.
- Gunakan interpolasi *tagged-template* untuk data; gunakan `exec` dengan `args` dan `shell: false` ketika tidak diperlukan shell.
- Pertahankan kegagalan dan pembatalan. `.nothrow()` memungkinkan pemeriksaan kode keluar perintah yang selesai; itu tidak membuktikan operasi jarak jauh yang terputus tidak memiliki efek.
- Miliki tanggung jawab atas sumber daya yang Anda buat dan `await` pembersihannya di blok `finally`.

## Contoh Lengkap {#complete-example}

Inspeksi baca-saja (*read-only*) ini memerlukan Node pada target terpilih. Kegagalan target menghentikan skrip; skrip tidak pernah mencoba ulang perintah tersebut secara lokal.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Panduan terkait {#related-guides}

- [Skrip portabel](../../introduction/portable-scripts.md)
- [Pengaturan TypeScript](./typescript-setup.md)
- [Perintah proyek](../../commands/custom/creating-commands.md)
- [Penanganan error](../../core/execution-engine/features/error-handling.md)
