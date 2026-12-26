---
title: "Adaptor SSH"
description: "API SSH Xec, aturan kepemilikannya, dan tautan ke panduan penggunaan lengkap."
slug: "/id/docs/core/execution-engine/adapters/ssh-adapter"
locale: "id"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adaptor SSH {#ssh-adapter}

Gunakan target SSH untuk perintah, transfer berkas, dan tunnel. Adaptor memiliki kendali atas penyusunan perintah, pengiriman output, dan hasil eksekusi; `@xec-sh/ssh` memiliki kendali atas kepercayaan host, koneksi dalam pool, dan masa pakai channel. Batasan 0.13.0 yang diterbitkan menghapus mekanisme tingkat rendah duplikat dari Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Kepemilikan dan hasil |
| --- | --- |
| `$.ssh(target)` | Konteks target yang dapat dipanggil; metode konfigurasi mempertahankan target dan helper SSH. |
| `uploadFile`, `downloadFile` | Transfer SFTP dengan pembatalan, batas ketidakaktifan, dan lease pool yang dipertahankan. |
| `uploadDirectory`, `downloadDirectory` | Salinan konkuren terbatas, termasuk berkas tersembunyi dan direktori kosong; menolak transfer tidak lengkap. |
| `tunnel`, `reverseTunnel` | Target eksplisit, pengakuan penutupan, promise `closed`, dan lease koneksi yang dipertahankan. |
| `SSHClient` dari `@xec-sh/ssh` | Klien lanjutan untuk channel, SFTP, autentikasi kustom, subsistem, dan penerusan. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Kontrak publik Xec; tidak ada dependensi tipe transportasi tambahan. |

Perintah yang terputus dapat memiliki hasil yang tidak diketahui. Xec melaporkan kondisi tersebut dan tidak memutar ulangnya secara otomatis. Transfer dapat meninggalkan tujuan yang hanya terisi sebagian. Lihat [Keandalan dan kepemilikan](../../../targets/ssh/reliability.md) sebelum merancang pemulihan.

- [Ringkasan target](../../../targets/ssh/overview.md): perintah, operasi berkas, dan event.
- [Konfigurasi koneksi](../../../targets/ssh/connection-config.md): masa pakai pool dan batas waktu.
- [Autentikasi](../../../targets/ssh/authentication.md): kunci, agen, dan verifikasi host.
- [Shell interaktif](../../../targets/ssh/interactive-shell.md): PTY, pengubahan ukuran, dan pembatalan.
- [Tunnel](../../../targets/ssh/tunneling.md): penerusan lokal dan balik (reverse).
- [Operasi batch](../../../targets/ssh/batch-operations.md): beberapa target dan konkurensi.
- [Keamanan sudo](../../../targets/ssh/sudo-security.md): eskalasi hak istimewa dan pengiriman kredensial.
