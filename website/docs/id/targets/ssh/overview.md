---
sidebar_position: 1
title: "Ikhtisar Target SSH"
description: "Eksekusi perintah jarak jauh melalui SSH dengan connection pooling, sudo, dan tunneling"
slug: "/id/docs/targets/ssh/overview"
locale: "id"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Ikhtisar Target SSH {#ssh-target-overview}

## Ikhtisar {#overview}

Target SSH menjalankan perintah pada host jarak jauh melalui pool koneksi, verifikasi host, siklus hidup perintah, SFTP, dan API penerusan (forwarding) milik Xec. Adaptor 0.13.0 yang dipublikasikan mendelegasikan koneksi dan masa pakai protokol ke [pustaka SSH](../../ssh/overview.md). Kegagalan koneksi sebelum pengiriman dapat dicoba ulang; balasan perintah yang hilang tidak dapat diputar ulang dengan aman. Lihat [Keandalan dan kepemilikan SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Konfigurasi Target {#target-configuration}

Target yang didefinisikan di `.xec/config.yaml` diselesaikan oleh CLI (`xec on`, `xec in`, `$target` dalam skrip) menjadi tepat bidang-bidang ini — hal lain di dalam YAML target tidak diteruskan ke koneksi:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Connection pooling, sudo, dan konkurensi SFTP bukan merupakan pengaturan YAML per target — semuanya adalah konfigurasi adaptor tingkat proses. Lihat [Konfigurasi Koneksi](./connection-config.md).

## Eksekusi Perintah {#command-execution}

`$.ssh(target)` mengembalikan konteks yang dapat dipanggil. Memanggilnya dengan template literal akan mengeksekusi melalui SSH; rangkai metode sebelum memanggil untuk mengonfigurasi perintah:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Masing-masing metode tersebut mengembalikan konteks baru, sehingga dapat disusun: `$.ssh(target).cd('/app').timeout('30s')`. Batas waktu menerima milidetik atau string durasi.

Konteks target berbagi eksekusi perintah bertag dan konfigurasi perintah yang fasih (fluent). Terima fungsi perintah ketika suatu langkah hanya perlu mengeksekusi sebuah perintah:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Selain itu, konteks SSH menambahkan fitur yang hanya dapat ditawarkan oleh SSH: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`, dan `.downloadDirectory()`. Semua metode itu tetap dipertahankan saat memanggil `.with()`, sehingga mengonfigurasi target tidak menghilangkan alasan Anda memilihnya.

### Streaming {#streaming}

Objek yang dikembalikan dari pemanggilan konteks adalah `ProcessPromise` biasa:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Transfer File {#file-transfer}

Operasi SFTP adalah metode pada konteks SSH, bukan klien terpisah:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Transfer direktori mempertahankan direktori kosong dan menyertakan file tersembunyi kecuali callback `validate` mengecualikannya. Symbolic link dan file khusus tidak ditelusuri atau disalin. SFTP dapat dinonaktifkan di seluruh adaptor (`sftp: { enabled: false }`); lihat [Konfigurasi Koneksi](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Mengatur `sudo.enabled` membungkus seluruh perintah ke dalam `sudo` (atau `sudo -u <user>`) — perintah yang Anda tulis tidak boleh diawali sendiri dengan `sudo`. Lihat [Penanganan Kata Sandi Sudo yang Aman](./sudo-security.md) untuk metode kata sandi dan sifat keamanannya yang sebenarnya.

## Penerusan Port {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Tidak ada penerusan dinamis (SOCKS) dan tidak ada perantaian jump-host — lihat [Tunneling](./tunneling.md) untuk hal yang sebenarnya dilakukan oleh kedua tipe tunnel yang didukung.

## Penanganan Kesalahan {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Setiap kesalahan yang dilemparkan oleh adaptor memperluas `ExecutionError`, yang membawa `.kind` yang stabil (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) dan getter `.recoverable` — percabangkan pada `.kind`, bukan pada `.message`, yang berubah antar versi. `error.code` adalah string tetap seperti `'CONNECTION_FAILED'`, bukan errno OS; errno (`ECONNREFUSED`, dll.) ada di `error.originalError` untuk `ConnectionError`.

Perintah yang penyelesaiannya tidak dapat dikonfirmasi gagal dengan `kind: 'outcome-unknown'` dan `recoverable: false`. Xec tidak memutar ulangnya, termasuk melalui `.retry()`. Verifikasi efek jarak jauh sebelum percobaan ulang eksplisit. Pembatalan dan penutupan saluran tidak membuktikan terminasi proses jarak jauh yang dilepas (detached).

## Peristiwa {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Peristiwa nyata lainnya: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, ditambah `connection:open` / `connection:close` yang agnostik terhadap adaptor.

## Terminal interaktif {#interactive-terminals}

Gunakan kelas `SSHClient` yang ada melalui `@xec-sh/ssh` untuk [shell PTY interaktif](./interactive-shell.md), pin host yang diverifikasi secara independen, penyiapan yang dapat dibatalkan, dan permintaan shell terbatas.

## Dokumentasi Terkait {#related-documentation}

- [Autentikasi](./authentication.md) - autentikasi kata sandi dan kunci privat, verifikasi host key
- [Konfigurasi Koneksi](./connection-config.md) - pooling, batas waktu, dan pengaturan seluruh adaptor
- [Tunneling](./tunneling.md) - penerusan port lokal dan balik (reverse)
- [Operasi Batch](./batch-operations.md) - menjalankan perintah di beberapa host
- [Penanganan Kata Sandi Sudo yang Aman](./sudo-security.md) - metode pengiriman kata sandi sudo
- [API Adaptor SSH](../../core/execution-engine/adapters/ssh-adapter.md) - referensi API
