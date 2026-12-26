---
title: "Pengujian Perintah"
description: "Verifikasi perintah dinamis melalui Vitest, API publik Xec, dan CLI asli"
slug: "/id/docs/commands/custom/command-testing"
locale: "id"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Pengujian Perintah {#command-testing}

Uji logika aplikasi dengan Vitest, lalu panggil CLI yang terpasang untuk memverifikasi
penemuan perintah, penguraian argumen, keluaran, dan status keluar. `@xec-sh/testing` menyediakan
fixture SSH dan Kubernetes sekali pakai serta deteksi biner. Paket ini tidak mengekspor
mock perintah, `createTestConfig`, `captureOutput`, atau test runner pengganti.

## Referensi Implementasi {#implementation-reference}

Ekspor publik berada di `packages/testing/src/index.ts`. Pengujian milik CLI sendiri
`apps/xec/test/globals-parity.test.ts` menunjukkan cara menguji titik masuk hasil build.
Aplikasi sebaiknya menguji kontrak `.xec/commands` publiknya tanpa mengimpor
kelas perintah CLI internal.

## Arsitektur Pengujian {#testing-architecture}

### Struktur Pengujian {#test-structure}

Konfigurasikan [registri proyek](../../introduction/installation.md#project-installation)
dan pasang paket pembantu bersama runner Vitest yang diperlukan.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Runner memerlukan Node `^22.12.0 || ^24.0.0 || >=26.0.0`; menjalankan Xec CLI juga
memerlukan Node 22.18 atau lebih baru. Letakkan contoh di dalam file `*.test.ts` biasa.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Pengujian Unit {#unit-testing}

### Menguji Logika Perintah {#testing-command-logic}

Simpan aturan penguraian dan bisnis di dalam fungsi aplikasi. Uji hasil yang dapat
diamati atau kesalahannya; hindari menyalin implementasi ke dalam asersi.

### Membuat Mock Dependensi {#mocking-dependencies}

Suntikkan dependensi aplikasi saat isolasi diperlukan. Buat mock untuk kontrak yang
dapat dipanggil secara langsung alih-alih mengarang metode pada `$` atau target Xec palsu.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Pengujian Integrasi {#integration-testing}

### Pengujian dengan Eksekusi Nyata {#testing-with-real-execution}

`describeSSH` memilih fixture bernama yang ditentukan, memulainya bila perlu, dan
mendaftarkan hook siklus hidup Vitest. Contoh di bawah ini adalah pengujian integrasi:
pengujian ini memerlukan Docker dan menggunakan fixture `alpine-apk` dari paket pembantu.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Pengujian dengan Docker {#testing-with-docker}

`dockerManager` mengelola fixture kontainer-SSH bernama milik paket tersebut; ini bukan
konstruktor `DockerTestContainer` umum. Untuk kontainer aplikasi, panggil API Docker Xec
biasa dan miliki sendiri sumber daya persis yang dibuat oleh pengujian Anda.

Suite yang dinonaktifkan atau Docker yang tidak tersedia dapat dilewati oleh `describeSSH`.
Periksa jumlah skip dari runner: pengujian integrasi yang dilewati bukanlah bukti bahwa
transpor bekerja. `SKIP_SSH_DOCKER_TESTS=true` secara eksplisit menonaktifkan fixture ini.
Fixture dipertahankan agar dapat digunakan ulang secara bawaan; `STOP_CONTAINERS_AFTER_TESTS=true`
meminta pembersihan fixture yang dimulai oleh pengelola ini.

## Utilitas Pengujian {#test-utilities}

### Pembantu Konfigurasi {#configuration-helpers}

Gunakan tipe publik `Configuration` untuk fixture aplikasi. Tulis file `.xec/config.yaml`
privat saat menguji CLI asli, dan atur direktori kerjanya ke proyek privat tersebut.
Jangan arahkan pembersihan fixture ke proyek aktif milik pengembang.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Target Mock {#mock-targets}

Utamakan adaptor mock Core publik untuk pengujian kebijakan eksekusi dan target terisolasi
nyata untuk perilaku transpor. Mock tidak dapat membuktikan verifikasi host-key SSH,
pembatalan jarak jauh, atau pelestarian file yang sebenarnya.

### Penangkapan Keluaran {#output-capture}

Tangkap stdout/stderr proses anak di batas CLI. Contoh ini menemukan CLI yang terpasang
di proyek pengujian dan hanya menjalankan ekspresi lokal:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Pengujian Kesalahan {#error-testing}

### Menguji Kondisi Kesalahan {#testing-error-conditions}

Pastikan penolakan (rejection) beserta alasannya. Untuk kegagalan yang sengaja mengembalikan
`ExecutionResult`, periksa `exitCode`, `stderr`, dan `cause`. `.nothrow()` tidak
berarti perintah berhasil.

### Verifikasi Kode Keluar {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Pengujian Flag {#flag-testing}

### Menguji Flag Perintah {#testing-command-flags}

Uji perintah publik dengan argumen yang diterima, argumen yang hilang, dan argumen yang tidak valid.
Periksa bahwa `--help` menjelaskan opsi yang terdaftar. Untuk `--dry-run`, pastikan efek samping
yang dimaksud aplikasi tidak terjadi; mencetak rencana saja bukanlah bukti dry run.

## Pengujian Performa {#performance-testing}

### Menguji Performa Perintah {#testing-command-performance}

Ukur eksekusi berulang dengan `performance.now()` pada benchmark yang terisolasi.
Hindari ambang batas waktu dinding yang ketat dalam suite pengujian unit yang berjalan secara bersamaan.

### Pengujian Penggunaan Memori {#memory-usage-testing}

Pantau memori selama beban kerja berkelanjutan dan tunggu pembersihan selesai sebelum membandingkan
sumber daya yang tersisa. Satu perbedaan `process.memoryUsage()` tidak membuktikan adanya kebocoran memori.

## Cakupan Pengujian {#test-coverage}

### Persyaratan Cakupan {#coverage-requirements}

Cakup kondisi sukses, masukan yang ditolak, kegagalan perintah, dan pembatalan. Pengujian transpor
juga memerlukan pemilihan target yang tepat, penyelesaian aliran (stream), dan pembersihan sumber daya yang dimiliki.

### Laporan Cakupan {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Konfigurasi Cakupan {#coverage-configuration}

Gunakan versi penyedia cakupan yang kompatibel dengan Vitest yang terpasang. Pisahkan
cakupan unit dari bukti perilaku SSH, Docker, atau Kubernetes yang sebenarnya.

## Praktik Terbaik {#best-practices}

### Organisasi Pengujian {#test-organization}

Pertahankan fixture agar bersifat privat bagi setiap proses pengujian dan buat semua pemilik proses
menunggu terminasi. Uji jalur publik standar setidaknya sekali alih-alih hanya memanggil kode internal.

### Data Pengujian {#test-data}

Gunakan kredensial sintetis dan fixture berukuran kecil. Jangan pernah menggunakan ulang basis data produksi,
rahasia, atau nama kontainer di dalam pengujian pembersihan.

### Pengujian Asinkron {#async-testing}

Tunggu (`await`) setiap operasi dan promise pembersihan. Pasang penanganan penolakan pada stream
dan proses berdurasi panjang secara langsung, bukan setelah operasi lain yang tidak terkait selesai.

## Pola Pengujian Umum {#common-testing-patterns}

### Pengujian Berparameter {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Pengujian Snapshot {#snapshot-testing}

Ambil snapshot untuk rencana yang terlihat oleh pengguna atau teks bantuan yang stabil. Kecualikan ID acak,
stempel waktu, dan rahasia; pastikan bidang status dan target yang penting secara langsung.

### Pola Spy dan Mock {#spy-and-mock-patterns}

Pulihkan spy Vitest setelah setiap pengujian. Gunakan mock untuk memverifikasi batas integrasi Anda,
lalu pertahankan pengujian CLI atau transpor nyata untuk perilaku di baliknya.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

- `describe` atau `it` tidak terdefinisi: impor keduanya dari `vitest` di dalam file pengujian.
- Fixture tidak ditemukan: periksa ketersediaan Docker dan alasan skip dari runner.
- Suite macet: periksa stream, proses anak, dan promise pembersihan yang belum di-await.
- `@xec-sh/testing` diimpor di luar runner: jalankan file tersebut dengan Vitest.

### Strategi Debugging {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Topik Terkait {#related-topics}

- [Membuat Perintah](./creating-commands.md)
- [Struktur Perintah](./command-structure.md)
- [Referensi CLI](../cli-reference.md)
