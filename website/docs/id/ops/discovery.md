---
sidebar_position: 6
sidebar_label: "Penemuan"
title: "Penemuan Infrastruktur"
description: "Penemuan asinkron terbatas untuk kontainer Docker, pod Kubernetes, dan target TCP"
slug: "/id/docs/ops/discovery"
locale: "id"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Penemuan Infrastruktur {#infrastructure-discovery}

`Discovery` membaca sumber yang dikonfigurasi dan mengembalikan deskripsi target bertipe. Ia menjalankan perintah Docker dan kubectl lokal melalui mesin eksekusi Xec bersama, menggunakan vektor argumen literal. Ia tidak men-deploy sumber daya atau memilih target secara otomatis untuk perintah berikutnya.

## Penggunaan {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Sumber {#sources}

### Docker {#docker}

Opsinya adalah `label`, `name`, `status` (`running`, `exited`, atau `all`), dan `network`. Opsi tersebut menjadi argumen filter Docker tersendiri. Meminta kontainer exited atau all menyertakan kontainer yang berhenti dalam kueri.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Opsinya adalah `namespace`, `label`, `fieldSelector`, dan `context`. Discovery mengurai respons daftar pod dan mempertahankan namespace, identitas pod, label, fase, node, serta nama kontainer. Respons yang cacat dianggap sebagai kegagalan, bukan klaster kosong.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` memeriksa konektivitas TCP ke setiap host eksplisit. Port default-nya adalah 22 dan batas waktu per host adalah dua detik. Ia tidak memperluas rentang CIDR, melakukan handshake SSH, mengautentikasi, atau memverifikasi kunci host. Oleh karena itu, penemuan yang berhasil tidak membuktikan bahwa perintah SSH akan diotorisasi.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Kustom {#custom}

Sumber kustom menerima sinyal pembatalan operasi dan mengembalikan `DiscoveredTarget[]`. Sumber tersebut harus menyelesaikan pekerjaan dan pembersihannya sebelum mengembalikan hasil.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Hasil Terkelompok {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Pembatalan dan Kegagalan {#cancellation-and-failures}

`scan` dan `scanGrouped` menerima `timeout` (default 30 detik), `signal`, `env`, dan `cwd`. Lingkungan dapat memilih instalasi alat tertentu; `context` Kubernetes memilih klaster secara eksplisit. Perintah dan soket selesai sebelum operasi mengembalikan hasil.

Sumber berjalan secara konkuren. Jika ada sumber yang gagal, discovery menunggu seluruh sumber yang telah dimulai lalu menolak; periksa penyebab kesalahan pada error tersebut. Hasil sukses yang kosong berarti sumber yang dikueri tidak mengembalikan target yang cocok. Ia tidak lagi menyembunyikan biner yang hilang, kesalahan izin, kode keluar bukan nol, atau JSON yang cacat. Sumber kustom harus bekerja sama dengan sinyal yang diberikan.

## Struktur Target {#target-structure}

Setiap target memuat `id` dan `type` (`docker`, `kubernetes`, `ssh`, atau `custom`). Bergantung pada sumbernya, ia juga dapat memuat `host`, `port`, `container`, `pod`, `namespace`, `labels`, dan `meta`. Nilai protokol dipertahankan persis apa adanya, termasuk label; kesalahan dan peristiwa diagnostik disanitasi secara terpisah.
