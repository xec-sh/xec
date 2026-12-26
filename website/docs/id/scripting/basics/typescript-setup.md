---
title: "Penyiapan TypeScript"
description: "Konfigurasi TypeScript, tipe publik, dan validasi untuk skrip Xec"
slug: "/id/docs/scripting/basics/typescript-setup"
locale: "id"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Konfigurasi TypeScript untuk Skrip Xec {#typescript-configuration-for-xec-scripts}

Xec memuat skrip TypeScript secara langsung. Transpilasi membuat skrip dapat dieksekusi; `tsc --noEmit` memvalidasi tipe secara terpisah sebelum eksekusi.

## TypeScript Tanpa Konfigurasi {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Loader skrip mendukung ekstensi `.ts`, `.mts`, dan JavaScript. Skrip bukanlah lingkungan rendering JSX.

## Definisi Tipe Bawaan {#built-in-type-definitions}

Gunakan tipe publik dari paket alih-alih mereproduksi antarmuka secara lokal:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Membuat Proyek TypeScript {#creating-a-typescript-project}

### Penyiapan Dasar {#basic-setup}

Deklarasikan paket yang diimpor langsung di proyek skrip. CLI yang terpasang secara global tidak menyediakan deklarasi TypeScript-nya bagi proyek lain yang tidak terkait.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Gunakan resolusi yang mendukung ESM di `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Buat `xec-env.d.ts` dengan impor di bagian berikutnya, lalu validasi dan jalankan:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Definisi Tipe untuk Konteks Global {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Ini memuat deklarasi yang sama seperti yang diperiksa terhadap CLI asli dalam pengujian Xec:

- `$`: mesin Core lokal yang dapat dipanggil.
- `$target`: mesin terpilih untuk `xec run`, `xec on`, atau `xec in`.
- `$targetInfo`: metadata Loader `TargetInfo`; `name` dan `type` bersifat wajib.
- `args` dan `argv`: argumen skrip dan konteks pemanggilan.
- `use` dan `x`: helper pemuatan modul dinamis.
- Utilitas Ops termasuk `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism`, dan `kit`.
- Namespace tipe `Xec` beserta tipe Core/konfigurasi publiknya.

`__filename` dan `__dirname` disuntikkan saat runtime dan dideklarasikan oleh tipe Node. `fetch` disediakan oleh runtime. `$config`, `chalk`, `_`, dan `dayjs` bukan merupakan global Xec. Impor dependensi aplikasi secara eksplisit. Jangan memelihara daftar `declare global` kedua berdampingan dengan deklarasi milik paket.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Deklarasi ini mendeskripsikan skrip yang dieksekusi oleh Xec. Mengimpor file deklarasi tidak menyuntikkan variabel global ke dalam eksekusi `node` biasa.

## Pola Tipe Lanjutan {#advanced-type-patterns}

### Pembuat Perintah Kustom {#custom-command-builders}

Gunakan mesin terkonfigurasi yang sudah ada alih-alih memperkenalkan kelas pembangun perintah baru. Setiap pemanggilan konfigurasi mengembalikan konteks eksekusi:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Penjaga Tipe Hasil {#result-type-guards}

Hasil sebenarnya sudah membawa statusnya. `ok` mensyaratkan keluar yang sukses sekaligus tidak adanya sinyal terminasi:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Pembungkus Perintah Generik {#generic-command-wrappers}

Helper retry bersama menerima fungsi pabrik (factory) dan mempertahankan tipe hasil yang disimpulkan. Pemanggilan `await` berulang pada `ProcessPromise` yang sudah ada tidak mengulang eksekusinya.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Ulangi hanya operasi yang efek berulangnya dapat diterima. Penyelesaian mutasi remote yang tidak diketahui memerlukan rekonsiliasi, bukan pemutaran ulang otomatis.

## Impor Modul dan Paket NPM {#module-imports-and-npm-packages}

### Impor Dinamis dengan Tipe {#dynamic-imports-with-types}

Impor dinamis normal mempertahankan tipe yang diekspor oleh paket:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` dapat meresolusi modul lokal atau remote saat runtime. Ia tidak dapat menciptakan deklarasi waktu kompilasi untuk paket remote yang belum dideklarasikan. Pasang dan pin paket tersebut saat skrip memerlukan pemeriksaan tipe statis; hindari membuat antarmuka ambien rekaan yang hanya mengasumsikan API remote.

Pada sumber rilis 0.13.0, impor bare yang hilang akan gagal secara lokal. Loader tidak membocorkan nama paket internal ke CDN atau mengambil paket publik dengan nama tersebut. Resolusi remote memerlukan URL eksplisit atau awalan remote seperti `npm:`. Modul-modul tersebut dipilih oleh aplikasi dan bukan merupakan dependensi runtime milik Xec sendiri.

### Integritas Modul Remote {#remote-module-integrity}

Modul yang diambil dieksekusi dengan hak istimewa proses yang berjalan. Loader memverifikasi byte remote sebelum eksekusi dan mencatat digest-nya di lockfile modulnya. Pemeriksaan integritas ini tidak mengisolasi (sandbox) perilaku modul.

| Mode | Perilaku |
| --- | --- |
| `lockfile` | Catat digest pada pengambilan pertama dan wajibkan byte berikutnya cocok. |
| `strict` | Wajibkan URL/digest yang sudah tercatat sebelumnya. |
| `off` | Nonaktifkan pemeriksaan digest saja; kebijakan protokol dan host tetap berlaku. Tidak cocok untuk input build atau deployment yang tepercaya. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Simpan `module-lock.json` beserta direktori saudaranya `module-lock.json.pins/` bersama input rilis yang ditinjau. Pada versi rilis 0.13.0, file JSON tersebut merupakan deskriptor penyimpanan v2; setiap file di dalam direktori menematkan (pin) satu URL kanonik ke byte UTF-8 persis, termasuk BOM awal. Penulis bersamaan dapat menambahkan pin yang berbeda, tetapi tidak dapat mengganti digest yang sudah ada. Identitas URL menyertakan kueri; URL diagnostik yang tersimpan menghilangkan kredensial dan nilai kueri.

Setelah terjadi ketidakcocokan, tinjau sumber upstream yang dimaksud sebelum mengubah input kepercayaan. Menghapus pin untuk membungkam error akan menerima kode baru pada penggunaan berikutnya. Kunci sumber tertransformasi versi lama dan snapshot v2 yang dapat diubah akan ditolak apa adanya; tinjau sumbernya sebelum membuat penyimpanan imutabel secara eksplisit.

Pengambilan HTTP memiliki satu tenggat waktu tunggal di seluruh percobaan ulang, pengalihan, dan isi respons. Setiap lompatan harus memenuhi kebijakan host; header kustom tetap berada di origin aslinya dan melewati cache respons bersama. Setiap sumber dibatasi hingga 8 MiB, termasuk respons tanpa content length. Persiapan graf bawaan memiliki default 30 detik, 128 URL, total sumber 32 MiB, dan empat pengambilan bersamaan. Konfigurasikan opsi `graph` loader untuk menetapkan batas yang berbeda.

### Graf Modul Bawaan {#native-module-graphs}

Loader rilis 0.13.0 menyiapkan setiap dependensi remote literal sebelum mengevaluasi titik masuk. ESM bawaan mempertahankan siklus, binding langsung, ekspor default, dan top-level await. Dependensi yang rusak gagal sebelum efek samping modul terjadi. JavaScript biasa tidak di-bundle atau ditulis ulang; TypeScript/JSX menggunakan transformer bersama.

Graf remote memerlukan dependensi ESM HTTP(S) atau bawaan `node:` eksplisit. Paket bare, CommonJS, atribut impor, dan aset ditolak. Awalan penyedia memilih URL; awalan tersebut tidak mengonversi paket sembarang menjadi ESM yang didukung. Gunakan endpoint ESM yang sudah ditinjau. Resolusi metadata/export-map paket JSR tidak diimplementasikan.

Gunakan `ModuleLoader.prepare(specifier, { signal })` untuk memverifikasi target remote tanpa mengevaluasinya. Untuk impor dinamis yang dihitung (computed), siapkan kemungkinan targetnya sebelum memanggil fungsi yang diekspor. Target yang belum disiapkan gagal dengan `MODULE_NOT_PREPARED` tanpa permintaan jaringan. Pembungkusan error runtime dapat mempertahankan pesan tanpa kode kustomnya.

`ModuleGraph` juga mengelola graf perintah lokal. Ia memerlukan `module.registerHooks` sinkron bawaan (Node 22.15 atau lebih baru dengan kemampuan tersebut). Pengujian bawaan mencakup Node 22/24 dan Deno 2.9.8. Node 20 dan Bun menolak pembuatan graf sebelum melakukan pengambilan; API skrip yang ada mempertahankan dukungan runtime yang dideklarasikan.

Biarkan loader atau graf tetap hidup hingga callback yang diekspornya selesai, lalu panggil `dispose()`. Pembuangan (disposal) menolak persiapan/evaluasi yang masih aktif. `AbortSignal` membatalkan persiapan dan menguras permintaan yang sedang berjalan; ia tidak dapat menginterupsi JavaScript atau top-level await yang sudah dieksekusi. Gunakan isolasi proses ketika eksekusi itu sendiri memerlukan tenggat waktu keras.

Impor berulang pada satu pemilik berbagi namespace dan efek samping yang sama. `clearCache()` membersihkan respons HTTP sambil mempertahankan pin, file pemanggil, dan identitas modul yang aktif; metode ini menolak operasi modul yang aktif. `cache: false` menonaktifkan penyimpanan respons tetapi mempertahankan identitas bawaan tersebut. Pembuangan tidak membongkar registri ESM milik runtime; gunakan proses baru untuk pemuatan ulang tanpa batas.

`ModuleExecutor` terpisah menggunakan ESM secara default dan memerlukan pemilihan CommonJS/UMD secara eksplisit. Error eksekusi tidak pernah dicoba ulang dalam format lain. Evaluasi inline memerlukan direktori kerja yang dapat ditulis agar impor mempertahankan makna relatif terhadap proyeknya.

### Tipe Paket NPM {#npm-package-types}

Gunakan `fetch` bawaan platform dan validasi data eksternal saat runtime. Penegasan tipe (type assertion) saja tidak memvalidasi JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Tipe Konfigurasi {#configuration-types}

### Akses Konfigurasi Bertipe {#typed-configuration-access}

Muat API konfigurasi publik secara eksplisit dan gunakan tipe konfigurasi sebenarnya:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Target bernama dikelompokkan di bawah `hosts`, `containers`, dan `pods`. Semuanya bukan merupakan peta datar (flat map), dan `$targetInfo.config` hanyalah konfigurasi target yang dipilih.

## Penanganan Error dengan Tipe {#error-handling-with-types}

### Tipe Error Kustom {#custom-error-types}

Pertahankan penyebab asli saat menambahkan konteks aplikasi:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Integrasi IDE {#ide-integration}

### Penyiapan VS Code {#vs-code-setup}

Gunakan TypeScript yang terpasang di proyek dan `tsconfig.json` yang sama dengan CI. Untuk paket TypeScript standar, SDK ruang kerjanya adalah `node_modules/typescript/lib`. Jika menggunakan alias kompiler atau kompiler bawaan, konfigurasikan SDK yang didukung editor Anda alih-alih mengasumsikan path tersebut ada.

Pemasangan CLI lokal dapat di-debug tanpa perantara shell-wrapper:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Menguji Skrip TypeScript {#testing-typescript-scripts}

### Pengujian Unit {#unit-testing-with-jest}

Fungsi aplikasi yang sama dapat diuji di runner pilihan Anda. Helper fixture Xec yang diterbitkan memerlukan **Vitest**, sehingga contoh di sini menggunakan runner tersebut:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Pengujian Integrasi {#integration-testing}

Uji API eksekusi yang sebenarnya tanpa merekayasa `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Lihat [Pengujian Perintah](../../commands/custom/command-testing.md) untuk batas CLI dan pengujian SSH terisolasi. Pastikan alasan skip integrasi tetap terlihat jelas.

## Praktik Terbaik {#best-practices}

1. Validasi tipe sebelum mengeksekusi skrip yang memiliki efek samping.
2. Impor tipe publik alih-alih memelihara salinan atau deklarasi `any` yang luas.
3. Validasi masukan pengguna dan JSON eksternal sebelum mempersempit tipenya.
4. Tunggu (`await`) operasi dan pembersihan sumber daya; pertahankan pembatalan dan penyebab error.
5. Simpan logika deployment, rilis, dan percobaan ulang di dalam API bersama yang sudah ada.

## Contoh TypeScript Lengkap {#complete-typescript-example}

Gunakan `pnpm exec xec release VERSION --prepare --dry-run` dengan [perintah rilis workspace](../../ops/release.md#use-the-library-in-another-workspace) untuk memeriksa rilis. Ekstensi TypeScript yang bermanfaat adalah pemeriksaan khusus proyek pada arsip yang sebenarnya. Misalnya paket katalog harus menyertakan skema meskipun tidak tercantum di `exports`.

Simpan ini sebagai `.xec/lib/verify-catalog.ts`. Contoh ini menggunakan daftar file relatif-paket yang tervalidasi yang tersedia di Xec 0.13.10. Pin `@xec-sh/ops` bersama CLI sebagai dependensi pengembangan workspace yang persis (exact).

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Impor `verifyCatalog` dari `../lib/verify-catalog.ts` di dalam perintah dan tetapkan `verifyArtifact: verifyCatalog` di `workspaceRelease`. Xec telah memeriksa manifes dan mendaftarkan isi arsipnya. Path tidak menyertakan awalan `package/`.

Uji dengan mengecualikan `schema.json` dari daftar `files` paket di workspace sekali pakai. Tahap persiapan seharusnya menolak arsip tersebut meskipun file sumbernya ada.
