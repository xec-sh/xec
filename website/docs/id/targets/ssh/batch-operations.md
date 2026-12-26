---
sidebar_position: 5
title: "Operasi Batch SSH"
description: "Menjalankan perintah di beberapa host SSH sekaligus"
slug: "/id/docs/targets/ssh/batch-operations"
locale: "id"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Operasi Batch SSH {#ssh-batch-operations}

## Ikhtisar {#overview}

Tidak ada API khusus untuk "jalankan ini di N host". Eksekusi multi-host cukup menggunakan `Promise.all`/`Promise.allSettled` biasa pada daftar konteks `$.ssh(host)`, atau perintah CLI `xec on` dengan pola target. (`$.batch()` memang ada, tetapi tidak terkait: metode tersebut memparalelkan larik string perintah atau objek `Command` pada satu target saja, dan langsung mengembalikan `Promise` alih-alih dapat dipanggil sebagai tagged template — `$.batch(hosts)\`cmd\`` tidak berfungsi.)

## Menjalankan di Setiap Host {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` biasanya lebih cocok daripada `Promise.allSettled` ketika Anda hanya menginginkan hasil dari setiap host tanpa perlu membongkar promise yang ditolak:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Membatasi Konkurensi {#limiting-concurrency}

Menjalankan `Promise.all` di ratusan host akan membuka koneksi SSH sebanyak itu sekaligus. Pecah pekerjaan menjadi beberapa bagian (chunk) sebagai gantinya:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Mencoba Ulang Host yang Gagal {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` mencoba ulang perintah pada satu host ketika gagal (lihat [Ikhtisar SSH](./overview.md)). Gunakan percobaan ulang untuk operasi yang efeknya aman diulang. Di sini `command` adalah skrip shell milik aplikasi. Untuk mencoba ulang hanya host yang gagal dalam satu batch, periksa setiap hasil yang telah selesai (`settled`).

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Eksekusi Bergulir / Berurutan {#rolling--sequential-execution}

Untuk perubahan yang tidak boleh mengenai semua host sekaligus, jalankan secara berurutan dan hentikan pada kegagalan pertama:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Bungkus isi loop dalam `try`/`catch` jika host berikutnya harus tetap dijalankan setelah ada yang gagal.

## Dari CLI {#from-the-cli}

`xec on` menjalankan perintah terhadap satu atau lebih host yang terkonfigurasi. Pola target yang memuat `*` atau `{...}` diekspansi berdasarkan `targets.hosts` di `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` dijalankan di seluruh host yang cocok secara bersamaan (bawaan maks 10 konkuren, atur dengan `--max-concurrent`); tanpanya, host dijalankan satu per satu. `--fail-fast` menghentikan peluncuran host baru begitu ada satu yang gagal (host yang sudah berjalan tidak dibatalkan). Pola target mencocokkan nama host — tidak ada pemilihan berbasis tag.

## Dokumentasi Terkait {#related-documentation}

- [Ikhtisar SSH](./overview.md) - `.retry()` dan metode chain per perintah lainnya
- [Konfigurasi Koneksi](./connection-config.md) - penentuan ukuran pool saat melakukan fan-out ke banyak host
- [Autentikasi](./authentication.md) - kredensial per host
