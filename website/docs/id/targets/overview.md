---
sidebar_position: 1
title: "Ikhtisar Target"
description: "Satu API eksekusi di seluruh shell lokal, host SSH, kontainer Docker, dan pod Kubernetes"
slug: "/id/docs/targets/overview"
locale: "id"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Ikhtisar Target {#targets-overview}

Target adalah tempat perintah dijalankan. Xec menyediakan empat jenis: mesin lokal, host SSH, kontainer Docker, dan pod Kubernetes. Keempatnya berada di balik API template literal yang sama, sehingga kode yang menjalankan perintah tidak berubah ketika tempat eksekusinya berubah.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Setiap target diimplementasikan sebagai adaptor di dalam `@xec-sh/core`. Adaptor dimuat secara malas (lazy) — skrip yang tidak pernah menyentuh Kubernetes tidak pernah menanggung beban adaptor Kubernetes.

## Empat target {#the-four-targets}

### [Lokal](./local/overview.md) {#local}

Nilai default. Perintah berjalan pada mesin yang mengeksekusi skrip melalui API `node:child_process` bersama di Node, Bun, dan Deno — tanpa perlu konfigurasi. Bagian ini membahas [pemilihan shell](./local/shell-config.md) dan [pemecahan masalah](./local/troubleshooting.md) eksekusi lokal.

### [SSH](./ssh/overview.md) {#ssh}

Perintah berjalan di host jarak jauh melalui koneksi dalam pool yang dimiliki oleh `@xec-sh/ssh`. Bagian ini membahas [konfigurasi koneksi](./ssh/connection-config.md), [autentikasi](./ssh/authentication.md), [sudo dan keamanan](./ssh/sudo-security.md), [tunneling](./ssh/tunneling.md), dan [operasi batch](./ssh/batch-operations.md) di banyak host.

### [Docker](./docker/overview.md) {#docker}

Perintah berjalan di dalam kontainer dengan memanggil CLI `docker` lokal Anda — baik `exec` ke kontainer yang sedang berjalan maupun `run` efemeral dari sebuah citra. Bagian ini membahas [API siklus hidup kontainer](./docker/container-lifecycle.md), [integrasi Compose](./docker/compose-integration.md), [volume](./docker/volume-management.md), dan [jaringan](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Perintah berjalan di dalam pod melalui `kubectl exec`, dengan penargetan namespace, kontainer, dan konteks kubeconfig. Bagian ini membahas [eksekusi pod](./kubernetes/pod-execution.md), [pod multi-kontainer](./kubernetes/multi-container.md), [port forwarding](./kubernetes/port-forwarding.md), [streaming log](./kubernetes/log-streaming.md), dan [operasi berkas](./kubernetes/file-operations.md).

## Apa yang tetap sama di semua target {#what-stays-the-same-across-targets}

Setiap target mengembalikan `ExecutionResult` yang sama — `stdout`, `stderr`, `exitCode`, dan `ok` — serta melempar kesalahan dengan cara yang sama saat gagal kecuali Anda memilih untuk menonaktifkannya:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Setiap konteks target menerima konfigurasi berantai (chainable) yang sama sebelum perintah dijalankan:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Nilai yang diinterpolasi ke dalam templat di-escape sesuai shell target pada setiap adaptor. `$.transfer.copy` memindahkan berkas antara target lokal, SSH, dan Docker (Kubernetes memiliki [operasi berkas](./kubernetes/file-operations.md) tersendiri yang dibangun di atas `kubectl cp`). Karena antarmukanya seragam, sebuah fungsi yang menerima engine berjalan tanpa perubahan terhadap salah satu dari keempatnya — [Bekerja lintas lingkungan](../guides/infrastructure/multi-environment.md) dibangun tepat di atas hal tersebut untuk mencakup peluncuran multi-host, percobaan ulang, dan pipeline lintas target.

## Target di CLI {#targets-in-the-cli}

Skrip memilih target di dalam kode, seperti di atas. CLI memilihnya dari `.xec/config.yaml`, tempat target bernama menyimpan detail koneksi:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[Konfigurasi Target](../configuration/targets/overview.md) mendokumentasikan skema YAML lengkap untuk setiap tipe target.
