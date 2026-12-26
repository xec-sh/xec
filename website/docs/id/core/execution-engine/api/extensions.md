---
title: "Memperluas Xec"
description: "Menyusun dan memperluas mesin eksekusi tanpa sistem plugin"
slug: "/id/docs/core/execution-engine/api/extensions"
locale: "id"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Memperluas Xec {#extending-xec}

Xec tidak memiliki sistem plugin, dan hal ini disengaja. `$` adalah sebuah fungsi dan `$.with()`
mengembalikan `$` lainnya, sehingga cara Anda menyusun fungsi dan objek di
TypeScript adalah cara Anda memperluas Xec. Tidak ada yang perlu didaftarkan, dan tidak ada
yang Anda bangun dapat rusak akibat perubahan kontrak plugin.

Halaman ini membahas empat titik ekstensi yang tersedia: mesin yang dikonfigurasi,
pembungkus (*wrapper*), *event*, dan konfigurasi lingkup proses.

## Mesin yang dikonfigurasi {#configured-engines}

`$.with(config)` mengembalikan mesin baru yang membawa pengaturan Anda. Mesin aslinya tidak
tersentuh, sehingga preset hanyalah nilai yang dapat Anda ekspor dan bagikan.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Preset dapat dikomposisikan, karena hasil dari `.with()` juga memiliki `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Pemanggilan yang sama memilih sebuah target, yang menjadi cara preset menjadi spesifik terhadap lingkungan:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Pembungkus {#wrappers}

Untuk menambahkan perilaku alih-alih konfigurasi, bungkus `$`. Karena ia fungsi biasa,
maka pembungkusnya pun berupa fungsi biasa.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Untuk hal apa pun yang tidak bersifat per-perintah — langkah deployment, pemeriksaan kesehatan,
rilis — tulis fungsi asinkron biasa yang menerima sebuah mesin. Fungsi tersebut kemudian bekerja
pada setiap lingkungan tanpa mengetahui lingkungan mana yang diterimanya:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Tanda tangan tersebut — menerima mesin, mengembalikan hasil — merupakan keseluruhan model ekstensi.
Itulah sebabnya langkah yang ditulis untuk satu lingkungan berjalan tanpa perubahan di lingkungan lain.

## Event {#events}

Mesin memancarkan event untuk perintah, koneksi, transfer, dan caching. Gunakan
event tersebut untuk pencatatan log, metrik, dan jejak audit.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Nilai sensitif disamarkan sebelum sebuah event dipancarkan, sehingga listener yang menulis
ke log tidak dapat membocorkan kata sandi yang muncul di dalam perintah.

### Nama event {#event-names}

| Grup | Event |
|---|---|
| Perintah | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Berkas | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Koneksi | `connection:open`, `connection:close` |
| Cache | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Percobaan ulang | `retry:attempt`, `retry:success`, `retry:failed` |
| Berkas sementara | `temp:create`, `temp:cleanup` |

### Pola dan filter {#patterns-and-filters}

`onFiltered` menerima wildcard `*`, serta predikat opsional yang menentukan
apakah listener dijalankan.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Listener bertipe kuat untuk setiap event, sehingga `event.duration` pada
`command:complete` dan `event.host` pada `ssh:connect` sama-sama diperiksa pada
waktu kompilasi.

## Konfigurasi lingkup proses {#process-wide-configuration}

`configure()` menetapkan nilai default untuk `$` bawaan. Panggil sekali saat aplikasi mulai berjalan.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Utamakan `$.with()` sebisa mungkin. `configure()` mengubah nilai global, sehingga tepat
untuk titik masuk program Anda sendiri namun keliru untuk sebuah pustaka.

Untuk mengubah konfigurasi bagi sebagian program alih-alih seluruhnya, gunakan
`within()`, yang membatasi perubahan pada cakupannya sendiri bahkan di seluruh tugas
konkuren:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adapter kustom {#custom-adapters}

`$.registerAdapter(name, adapter)` memang ada, tetapi `BaseAdapter` bukan bagian dari
API publik, sehingga adapter saat ini tidak dapat ditulis di luar paket ini. Jika
Anda memerlukan Xec untuk menjangkau lingkungan yang belum didukung, buka sebuah *issue* alih-alih
mengakalinya — lingkungan baru merupakan perubahan terhadap kontrak inti,
dan harus ditinjau sebagaimana mestinya.

Untuk menjalankan sesuatu yang belum memiliki adapter di Xec saat ini, bungkus CLI milik perkakas tersebut ke dalam
fungsi yang menerima mesin, seperti ditunjukkan pada [Pembungkus](#wrappers). Cara itu menjaga
titik pemanggilan tetap seragam tanpa berpura-pura lingkungan tersebut bersifat native.
