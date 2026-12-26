---
title: "Agregasi Log"
description: "Periksa dan korelasikan log melalui target yang dikonfigurasi di Xec"
slug: "/id/docs/recipes/maintenance/log-aggregation"
locale: "id"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Agregasi Log {#log-aggregation}

## Masalah {#problem}

Sebuah insiden dapat mencakup file lokal, host SSH, kontainer Docker, dan pod Kubernetes. Operator membutuhkan pemilihan sumber yang eksplisit dan stempel waktu (timestamp) yang berguna tanpa membangun ulang sistem logging aplikasi di dalam skrip deployment.

## Solusi {#solution}

Gunakan perintah `logs` milik Xec untuk inspeksi. Layanan pengumpul (collector) dan penyimpanan yang dikonfigurasi secara terpisah bertanggung jawab atas pengiriman yang tahan lama, retensi, dan peringatan. Melihat sebuah stream bukanlah bukti bahwa setiap catatan telah mencapai penyimpanan yang tahan lama.

## Contoh Cepat {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Resep Agregasi Log Lengkap {#complete-log-aggregation-recipes}

### Konfigurasi {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Siapkan kredensial target dan izin baca secara terpisah. Perintah log Docker dan Kubernetes berjalan di controller yang memiliki klien yang sesuai; perintah tersebut tidak dieksekusi di dalam kontainer target.

### Agregasi Log Multi-Sumber {#multi-source-log-aggregation}

Untuk tampilan insiden yang dibatasi, gunakan pola target yang diberi tanda kutip:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Agregasi mengurutkan stempel waktu yang dikenali; ia tidak menciptakan sinkronisasi jam. Baris tanpa stempel waktu yang dikenali tetap dikaitkan dengan sumbernya. Inspeksi multi-target mempertahankan output yang berhasil dan menggagalkan perintah jika ada sumber terpilih yang gagal. Tinjau diagnostik masing-masing sumber sebelum mengklaim cakupan lengkap.

Untuk skrip yang ketat, lakukan `await` pada satu perintah per sumber yang dideklarasikan. Kegagalan satu target akan menolak perintah:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Untuk mengikuti sumber yang sama, biarkan siklus hidup eksekusi bersama mengelola ketiga proses CLI tersebut:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Menyiapkan Stack Logging Terpusat {#setup-centralized-logging-stack}

Simpan deklarasi deployment yang telah ditinjau di dalam aplikasi. Sematkan versi image collector dan penyimpanan, batasi alamat yang didengarkan (listening addresses), konfigurasikan autentikasi, serta definisikan healthcheck dan volume persisten di sana. Xec memulai dan memverifikasi deklarasi tersebut:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` memverifikasi healthcheck kontainer yang dideklarasikan. Hanya probe pengiriman aplikasi yang dapat memastikan ingesti ujung-ke-ujung (end-to-end); tidak ada konfigurasi ELK atau Loki yang dibuat secara implisit oleh Xec.

### Analisis Log dan Peringatan {#log-analysis-and-alerting}

Untuk file NDJSON aplikasi yang sudah ditangkap, validasikan setiap catatan sebelum menghitungnya. Contoh ini hanya melaporkan jumlah; ia tidak meneruskan pesan log yang berpotensi sensitif ke layanan lain.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Ambang peringatan, kredensial notifikasi, dan deduplikasi menjadi tanggung jawab sistem pemantauan. File yang formatnya rusak akan menggagalkan analisis ini alih-alih mengurangi jumlah error yang teramati secara diam-diam.

## Contoh Penggunaan {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Praktik Terbaik {#best-practices}

- Gunakan catatan aplikasi terstruktur dengan sumber, stempel waktu, dan ID korelasi.
- Bedakan stempel waktu kejadian dari waktu ingesti dan catat ketidakpastian jam.
- Simpan kebijakan retensi dan redaksi di dalam collector/store, bukan pembersihan shell ad hoc.
- Verifikasi pengiriman menggunakan probe unik sebelum menerima deployment logging.
- Batasi kueri insiden dan batasi akses baca log.

## Pemecahan Masalah {#troubleshooting}

### Volume Log Tinggi {#high-log-volume}

Periksa backpressure collector, jeda ingesti, dan penggunaan disk. Ubah tingkat log aplikasi melalui konfigurasi yang didukungnya. Jangan mengompres atau menghapus file yang masih dimiliki oleh penulis (writer) yang sedang berjalan.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Log Hilang {#missing-logs}

Periksa satu sumber bernama terlebih dahulu, lalu collector, dan terakhir kueri penyimpanan. Sumber yang gagal, stempel waktu tidak valid, dan kueri berhasil yang kosong adalah observasi yang berbeda. Pertahankan perbedaan tersebut dalam laporan insiden.

## Topik Terkait {#related-topics}

- [Pemeriksaan Kesehatan](health-checks.md)
- [Cadangan dan Pemulihan](backup-restore.md)
- [Integrasi GitHub Actions](../integration/github-actions.md)
