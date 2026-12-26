---
sidebar_position: 3
title: "Bekerja di berbagai lingkungan"
description: "Berbagi langkah bertipe di seluruh target lokal, SSH, Docker, dan Kubernetes"
slug: "/id/docs/guides/infrastructure/multi-environment"
locale: "id"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Bekerja di berbagai lingkungan {#working-across-environments}

Xec menggunakan satu antarmuka perintah di seluruh proses lokal, host SSH, kontainer
Docker, dan pod Kubernetes. Bagikan langkah perintah tersebut, lalu pilih targetnya
di tempat pemanggilan. Contoh-contoh berikut mengasumsikan host, kontainer, dan pod
yang disebutkan sudah ada dan pemanggil memiliki akses ke sana.

## Langkah adalah fungsi yang menerima engine {#a-step-is-a-function-that-takes-an-engine}

Langkah bersama hanya memerlukan antarmuka perintah yang dapat dipanggil. Konteks target
mengekspos operasi tambahan seperti transfer SSH atau log Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Menjalankan satu langkah pada banyak target {#running-one-step-against-many-targets}

`parallel` memulai perintah lazy dengan batas konkurensi yang dideklarasikan dan menunggu
hasilnya. Probe armada baca-saja dapat memeriksa setiap target dalam satu kali jalan.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Pengaturan bawaan `stopOnError: false` mengumpulkan perintah yang ditolak maupun hasil
bukan nol yang dikembalikan. `.nothrow()` mempertahankan hasil perintah yang gagal untuk diperiksa.

### Menyebutkan target mana yang gagal {#naming-which-target-failed}

`results` mempertahankan urutan input. Kegagalan dapat berisi hasil eksekusi atau
kesalahan yang muncul sebelum perintah sempat selesai.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Berhenti pada target pertama yang bermasalah {#stopping-at-the-first-bad-target}

Gunakan `stopOnError` dengan konkurensi satu untuk rollout berurutan. Perintah yang
sudah dimulai dibiarkan selesai. Pertahankan perintah input tetap lazy agar batas tersebut
mengontrol kapan perintah mulai berjalan.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Mencoba ulang langkah yang tidak stabil {#retrying-a-flaky-step}

`retry` mengklasifikasikan hasil perintah menggunakan `isRetryable`. Contoh ini mengulangi
permintaan kesiapan baca-saja untuk kegagalan curl tertentu. Kehilangan koneksi SSH
dengan hasil jarak jauh yang tidak diketahui diteruskan ke pemanggil untuk diperiksa.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Untuk operasi yang mengubah status, tentukan hasil percobaan sebelumnya dan
kontrak idempotensinya sebelum memutuskan apakah akan menjalankannya lagi.

## Tahapan yang saling bergantung {#stages-that-depend-on-each-other}

Untuk skrip pendek, `await` membuat urutannya eksplisit. Metode transfer publik SSH
berbagi konfigurasi target dan penanganan koneksinya.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Untuk grafik build yang dapat digunakan kembali, gunakan tugas Xec dengan konfigurasi `dependsOn`,
konkurensi, matriks, dan cache. Untuk deployment aplikasi, gunakan operasi deployment bersama
serta tentukan prosedur kesehatan dan rollback aplikasi. [Konfigurasi
tugas](../../configuration/tasks/overview.md), [Operasi
deployment](../../ops/deploy.md)

## Berbagi konfigurasi antar target {#sharing-configuration-between-targets}

Buat target terkonfigurasi sekali dan teruskan ke langkah-langkah yang membutuhkannya.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` membatasi cakupan konfigurasi ke suatu operasi asinkron, termasuk
tugas-tugas konkurennya.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Hal yang tidak disediakan oleh ini {#what-this-does-not-give-you}

Pemulihan khusus aplikasi tetap memerlukan prosedur yang dideklarasikan dan pemeriksaan
kesehatan. Perintah yang selesai hanya membuktikan kode keluarnya sendiri. Verifikasi versi
yang di-deploy dan status layanan sebelum mencatat rollout sebagai diterima. Pengendali
persisten dapat dibangun di atas API perintah, tugas, dan deployment ini sambil tetap
memiliki registri aplikasi dan kebijakan pemulihannya sendiri.
