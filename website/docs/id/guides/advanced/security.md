---
sidebar_position: 3
title: "Praktik Terbaik Keamanan"
description: "Gunakan kredensial Xec, batasan perintah, dan target remote terverifikasi"
slug: "/id/docs/guides/advanced/security"
locale: "id"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Praktik Terbaik Keamanan {#security-best-practices}

## Masalah {#problem}

Otomasi membawa wewenang akun yang menjalankannya. Ikat setiap perintah
ke target yang dituju, validasi input aplikasi, dan batasi kredensial hanya pada
operasi yang membutuhkannya.

## Prasyarat {#prerequisites}

- Xec CLI dan paket publiknya
- Akun dengan izin yang diperlukan oleh operasi
- Identitas host SSH yang diverifikasi secara independen untuk target remote
- Penyedia kredensial (credential provider) yang dikonfigurasi untuk lingkungan tersebut

## Solusi {#solution}

### Diagnostik perintah {#command-diagnostics}

Xec menyamarkan bentuk kredensial yang dikenali dalam error perintah, output yang tertangkap, dan
event. Daftarkan rahasia (secret) runtime sebelum sempat muncul dalam perintah atau
output-nya. Gunakan secret manager yang ada untuk mengambil nilainya.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Penyedia lingkungan default membaca `SECRET_SERVICE_PASSWORD` untuk kunci ini.
Penyamaran diagnostik mencakup nilai yang terdaftar. Batasi akses ke memori proses,
variabel lingkungan, dan program eksternal secara terpisah.

### Langkah 1: Manajemen Kredensial yang Aman {#step-1-secure-credential-management}

`SecretManager` menyediakan kontrak penyedia bersama. Tipe penyedia yang diimplementasikan
adalah `env`, `local`, dan `git`. Konfigurasikan salah satunya secara eksplisit dan biarkan kredensial
yang hilang gagal sebelum memulai operasi. Penyedia lingkungan menyimpan
nilai untuk proses saat ini. Sumbernya dapat berupa penyimpanan rahasia CI atau
lingkungan kredensial operator yang telah disetujui.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Di sini token mencapai Docker melalui input standar (`stdin`). Batasi akun registri
hanya pada repositori dan operasi yang dibutuhkannya. Penyimpanan penyedia lokal dan Git memiliki
persyaratan kunci dan aksesnya masing-masing. [Konfigurasi penyedia rahasia](../../ops/secrets.md)

### Langkah 2: Validasi dan Sanitasi Input {#step-2-input-validation-and-sanitization}

Pilih perintah dari operasi milik aplikasi. Teruskan input sebagai argumen dan
gunakan terminator opsi milik executable bila didukung. `shell: false` mempertahankan
vektor argumen lokal.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Untuk perintah shell, interpolasi bertag melakukan escape pada nilai untuk shell target.
Skrip memiliki kendali atas sintaks shell dan nama executable.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Untuk akses file yang dibatasi pada suatu direktori, selesaikan path sebenarnya dan verifikasi
ketercakupannya (containment). Pembacaan berikut mensyaratkan direktori beserta induknya dimiliki
oleh akun tepercaya agar aktor lain tidak dapat mengganti path setelah
pemeriksaan.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Timeout perintah dan batas output membatasi penggunaan sumber daya. Keduanya beroperasi dalam
izin milik proses. Gunakan sandbox OS, kebijakan kontainer, atau akun khusus
saat mengeksekusi program yang tidak tepercaya.

### Langkah 3: Amankan Koneksi SSH dan Remote {#step-3-secure-ssh-and-remote-connections}

Gunakan file `known_hosts` yang diisi dari identitas yang diverifikasi secara independen. Mode
ketat Xec menolak kunci yang tidak dikenal atau berubah.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Perubahan host-key memerlukan verifikasi melalui kanal manajemen server tepercaya.
`ssh-keyscan` dapat mengumpulkan kandidat kunci, tetapi menerima output-nya
tanpa verifikasi independen akan mempercayai jalur jaringan yang sedang diuji.
Gunakan kunci deployment khusus dan batasi hak istimewa akun remote.

### Langkah 4: Operasi File yang Aman {#step-4-secure-file-operations}

Buat kredensial sementara di dalam direktori privat, gunakan pembuatan eksklusif,
dan tunggu (`await`) pembersihan. Contoh ini hanya menulis kredensial sintetis ke direktori
barunya sendiri.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Izin yang ditampilkan berlaku untuk sistem file POSIX. Konfigurasikan ACL yang setara pada
Windows. Menghapus file akan melepaskan entri direktorinya. Enkripsi saat istirahat (encryption at rest) dan
kebijakan siklus hidup kunci memberikan perlindungan bagi salinan yang disimpan oleh snapshot,
cadangan, dan perangkat penyimpanan.

### Langkah 5: Pencatatan Audit dan Pemantauan {#step-5-audit-logging-and-monitoring}

Berlangganan event engine dan catat skema eksplisit yang ringkas. Core menyamarkan
event perintah. Konteks yang ditambahkan aplikasi sebaiknya berisi pengenal dan
hasil akhir, bukan kredensial atau keseluruhan environment.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Teruskan catatan ini ke layanan logging lingkungan tersebut dan konfigurasikan
retensi, kontrol akses, serta pemantauan pengirimannya.

## Praktik Terbaik {#best-practices}

- Sematkan (pin) target remote, identitas host, dan artefak deployment.
- Simpan nilai rahasia dalam penyedia bersama dan alur penyamaran (redaction).
- Berikan kredensial khusus kepada otomasi dengan cakupan yang diperlukan saja.
- Gunakan input standar untuk kredensial ketika program target mendukungnya.
- Validasi path dan nama operasi sebelum perintah dapat memutasi status.
- Tunggu terminasi proses dan verifikasi status akhir aplikasi.

## Jebakan Umum {#common-pitfalls}

Daftar blokir (blocklist) perintah tetap menyisakan sintaks alternatif dan executable lain yang tersedia.
Tentukan operasi yang diizinkan dan validasi argumennya. Untuk kode sembarang,
terapkan isolasi pada batas OS atau kontainer.

Timeout transport dapat membuat hasil akhir mutasi remote tidak diketahui. Periksa
status tahan lama (durable state) aplikasi sebelum memutuskan percobaan ulang. [Penanganan error](./error-handling.md)

## Pemecahan Masalah {#troubleshooting}

### Masalah: Error Permission Denied {#issue-permission-denied-errors}

Periksa akun yang dituju dan izin file sebelum mengubahnya.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Untuk kunci deployment POSIX yang dimiliki, izin yang lazim adalah `0700` pada `.ssh`
dan `0600` pada private key. Sesuaikan hanya file yang dimaksud.

### Masalah: Autentikasi Kunci SSH Gagal {#issue-ssh-key-authentication-failing}

Periksa path kunci, nama pengguna remote, dan entri host terverifikasi. Gunakan akun
dan kunci yang sama dalam kebijakan akses server.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Masalah: Secret Tidak Ditemukan {#issue-secret-not-found}

Uji keberadaannya tanpa mencetak nilainya.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Penyedia ini menggunakan `SECRET_REGISTRY_TOKEN`. Periksa konfigurasi penyedia apabila
kredensial disimpan dengan awalan atau penyedia lain.

### Masalah: Log Audit Tumbuh Terlalu Besar {#issue-audit-log-growing-too-large}

Konfigurasikan rotasi dan retensi di pengumpul log. Verifikasi pengiriman sebelum
menghapus catatan lokal dan pertahankan catatan yang diperlukan untuk pemulihan deployment.

## Panduan Terkait {#related-guides}

- [Penyedia rahasia](../../ops/secrets.md)
- [Penanganan error](./error-handling.md)
- [Manajemen server](../infrastructure/server-management.md)
