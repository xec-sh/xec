---
sidebar_position: 2
sidebar_label: "Penerapan"
title: "Mesin Deployment"
description: "Hook deployment eksplisit, konkurensi target, verifikasi, dan pemulihan"
slug: "/id/docs/ops/deploy"
locale: "id"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Mesin Deployment {#deployment-engine}

`Deployer` mengoordinasikan hook untuk daftar pengidentifikasi target. Hook menjalankan deployment dan pengalihan lalu lintas apa pun. Nama target saja tidak memilih koneksi SSH: `ctx.exec` dieksekusi secara lokal kecuali `Command`-nya secara eksplisit menyebutkan sebuah adaptor.

## Penggunaan Dasar {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` dalam contoh ini adalah perintah deployment milik aplikasi sendiri. Xec memiliki transpor, pembatalan, dan hasil eksekusi; aplikasi mendefinisikan cara rilis menjadi aktif.

## Strategi {#strategies}

| Strategi | Penjadwalan |
| --- | --- |
| `rolling` | Maksimal `maxConcurrent` target; batas bawaannya adalah satu. |
| `canary` | Target pertama sekali, verifikasi, lalu lanjutkan ke target yang tersisa. |
| `all-at-once` | Mulai semua target secara bersamaan. |
| `blue-green` | Penjadwalan hook bersamaan yang sama; penyediaan dan pengalihan lalu lintas tetap menjadi tanggung jawab hook secara eksplisit. |

`strategy` wajib diisi. Dengan `abortOnFirstFailure`, penjadwalan rolling berhenti menerima target baru setelah kegagalan, tetapi menunggu semua target yang sedang berjalan. Target yang tidak dicoba dicatat dengan `skipped: true` dan `success: false`.

## Pemeriksaan Kesehatan {#health-checks}

Pemeriksaan kesehatan yang dikonfigurasi berjalan setelah hook deploy kecuali hook `verify` kustom menggantikannya. Jika URL dan perintah keduanya diberikan, keduanya harus lolos. `retries` menghitung percobaan; `interval` adalah jeda antar percobaan yang gagal.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` adalah sumber shell lokal yang tepercaya. Placeholder `{{target}}` yang tidak dikutip diganti dengan argumen yang dikutip untuk shell. Jangan kelilingi placeholder tersebut dengan tanda kutip shell tambahan. Utamakan `verify` dan template `ctx.exec` biasa atau vektor argumen literal untuk pemeriksaan yang lebih kompleks.

## Hook {#hooks}

| Hook | Kapan |
| --- | --- |
| `beforeDeploy` | Sebelum deployment target. |
| `deploy` | Tindakan deployment wajib. |
| `verify` | Verifikasi opsional; mengembalikan false menggagalkan target. |
| `afterDeploy` | Setelah verifikasi berhasil. |
| `rollback` | Pemulihan eksplisit setelah target gagal. |
| `onError` | Penanganan kesalahan setelah pemulihan selesai. |

Konteks berisi `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()`, dan `log()`. Template meng-escape data yang disubstitusi. Perintah string tetap didukung sebagai sumber shell tepercaya. Kedua bentuk mengembalikan promise dari `ExecutionResult` inti dan menolak saat terjadi keluaran bukan-nol yang tidak terduga.

Semua perintah `ctx.exec` yang dimulai digabungkan (joined) sebelum operasi hook selesai. Gunakan `Command` dengan `throwOnNonZeroExit: false` untuk hasil bukan-nol yang diharapkan. `env` dan `cwd` dalam konfigurasi deployment berlaku untuk perintah hook lokal.

## Rollback {#rollback}

Kegagalan target memanggil hook rollback yang dikonfigurasi hanya setelah operasi asli selesai. Pemulihan menerima cakupan pembatalan terbatas yang baru. `rolledBack: true` berarti hook tersebut selesai dengan sukses; `rollbackError` dan `handlerError` mengekspos kegagalan pemulihan atau handler kesalahan.

Metode eksplisit `deployer.rollback()` men-deploy ulang versi baik terakhir yang diketahui melalui hook deployment. Setelah deployment yang berhasil, itu adalah versi sukses sebelumnya; setelah deployment yang gagal, itu adalah versi sukses terakhir. Riwayat versi berada di memori, dan deployment pertama yang gagal tidak memiliki versi baik yang diketahui untuk dipulihkan.

## Hasil {#result}

`success` memerlukan hasil sukses untuk setiap target. `targets` mempertahankan urutan yang dikonfigurasi dan menyertakan bidang kesalahan, durasi, dan pemulihan. `summary` menghitung total target, target yang berhasil, kegagalan, dan hook rollback yang berhasil.

## Pembatalan {#cancellation}

`deploy(version, { signal })` dan `rollback({ signal })` menerima `AbortSignal`. Perintah inti mewarisi pembatalan dan batas waktu per target (`timeout`, bawaan lima menit). Hook kustom harus meneruskan `ctx.signal` ke pekerjaan asinkron. Operasi menunggu pembersihan hook dan penyelesaian perintah asli; operasi tidak mengembalikan keberhasilan selama keduanya masih berjalan.
