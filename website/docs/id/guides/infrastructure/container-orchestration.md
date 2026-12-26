---
sidebar_position: 2
title: "Orkestrasi Kontainer"
description: "Mengelola layanan Docker dan beban kerja Kubernetes melalui Xec"
slug: "/id/docs/guides/infrastructure/container-orchestration"
locale: "id"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orkestrasi Kontainer {#container-orchestration}

## Masalah {#problem}

Deployment kontainer menggabungkan pemilihan artefak, siklus hidup layanan, dan
kesiapan aplikasi. Xec menyediakan API perintah dan layanan Docker bersama
sehingga skrip dapat menjaga operasi tersebut tetap eksplisit serta memverifikasi
hasilnya.

## Prasyarat {#prerequisites}

- Xec CLI dan paket publiknya
- Daemon Docker yang berjalan untuk contoh Docker
- kubectl dan kubeconfig yang terotorisasi untuk contoh Kubernetes
- Image aplikasi, manifes, dan pemeriksaan kesehatan yang sesuai dengan contoh

## Solusi {#solution}

### Langkah 1: Manajemen Kontainer Docker {#step-1-docker-container-management}

Deklarasikan kandidat menggunakan fluent API publik. Berikan nama yang berbeda
dan pemeriksaan kesehatan aplikasi sebelum memulainya. Contoh ini mengasumsikan
image melayani HTTP pada port 3000 dan menyertakan Node.js dengan dukungan `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Pertahankan layanan aktif hingga kandidat lolos kesiapan dan pengalihan lalu
lintas yang dideklarasikan berhasil. Gunakan `$.docker().container(name)` untuk
memeriksa atau mengendalikan layanan yang sudah ada melalui antarmuka siklus hidup
yang sama.

### Langkah 2: Alur Kerja Docker Compose {#step-2-docker-compose-workflows}

Berkas Compose memiliki dependensi layanan, volume, dan pemeriksaan kesehatannya
sendiri. Pilih satu nama proyek secara konsisten di seluruh proses build, start,
eksekusi perintah, dan log.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Perintah kesiapan menguji layanan itu sendiri. Nama yang muncul dalam `compose ps`
tidak membuktikan kesiapan maupun versi aplikasi yang terpasang. Untuk deployment
blue-green, berikan setiap sisi proyek Compose tersendiri, verifikasi kandidat,
dan alihkan lalu lintas melalui router aplikasi yang dikonfigurasi.

### Langkah 3: Deployment Kubernetes {#step-3-kubernetes-deployments}

Jalankan operasi klaster melalui engine perintah bersama dengan konteks dan
namespace yang eksplisit. `$.k8s()` menyediakan eksekusi pod, transfer berkas,
log, dan penerusan port.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Probe kesiapan dan keaktifan berada di dalam manifes berversi. Suatu rollout juga
harus lolos pemeriksaan penerimaan aplikasi sebelum versi sebelumnya dihentikan.

### Langkah 4: Orkestrasi Hibrid {#step-4-hybrid-orchestration}

Probe bersama dapat beroperasi pada target Docker lokal dan Kubernetes. Simpan
identitas target di dalam hasil sehingga operator dapat menemukan beban kerja
yang gagal.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Gunakan tugas Xec untuk grafik build di sekitarnya dan hook deployment untuk
aktivasi serta rollback khusus aplikasi.
[Tugas](../../configuration/tasks/overview.md),
[Operasi deployment](../../ops/deploy.md)

### Langkah 5: Manajemen Registri Kontainer {#step-5-container-registry-management}

Gunakan kredensial registri bercakupan terbatas melalui standard input. Verifikasi
image sebelum menerbitkannya dan simpan digest-nya bersama catatan rilis.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Konfigurasikan retensi registri terhadap referensi aktif dan rollback. Menghapus
image lama merupakan operasi terpisah dari menerbitkan image baru.

## Praktik Terbaik {#best-practices}

- Sematkan versi image secara tetap dan catat digest registri.
- Deklarasikan batas sumber daya dan pemeriksaan kesiapan pada setiap beban kerja.
- Ikat port uji lokal ke loopback ketika akses eksternal tidak diperlukan.
- Jaga konteks dan namespace Kubernetes tetap eksplisit.
- Pertahankan rilis sebelumnya hingga penerimaan selesai.
- Periksa kegagalan perintah dan hasil parsial sebelum mengulang mutasi.

## Kesalahan Umum {#common-pitfalls}

Status `unhealthy` mengandung teks `healthy`. Bandingkan nilai kesehatan
terstruktur secara persis atau gunakan `status()` dan `waitForReady()` milik
layanan fluent. Pisahkan kesiapan aplikasi dari keberadaan proses.

## Pemecahan Masalah {#troubleshooting}

### Masalah: Kontainer Gagal Dimulai {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Masalah: Pod Terjebak di Status Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Masalah: Kesalahan Penarikan Image {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Periksa event pod dan referensi secret penarikan image yang dikonfigurasi.
Jauhkan isi kredensial dari output diagnostik.

### Masalah: Penemuan Layanan Gagal {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Panduan Terkait {#related-guides}

- [Manajemen server](./server-management.md)
- [Bekerja lintas lingkungan](./multi-environment.md)
- [Penanganan kesalahan](../advanced/error-handling.md)
