---
sidebar_position: 4
title: "SSH Tunneling"
description: "Port forwarding SSH lokal dan reverse"
slug: "/id/docs/targets/ssh/tunneling"
locale: "id"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH Tunneling {#ssh-tunneling}

## Ikhtisar {#overview}

Konteks SSH mengekspos dua tipe tunnel: local forward (`ssh -L`) dan reverse
forward (`ssh -R`), keduanya dimiliki oleh `@xec-sh/ssh` dan diekspos melalui
adapter Core pada rilis 0.13 mendatang. Tidak ada forwarding dinamis/SOCKS dan
tidak ada perantaian jump-host bawaan — keduanya tidak ada di mana pun dalam
adapter.

Contoh-contoh ini memerlukan agen SSH yang sedang berjalan dengan kunci yang
benar serta entri terverifikasi di `known_hosts`; agen yang tidak ada bukanlah
autentikasi implisit. Kedua metode membuat koneksinya saat diperlukan. Kedua
jenis forwarding terikat langsung ke target konteks SSH, termasuk saat target
yang berbeda membuka tunnel secara bersamaan; tidak diperlukan perintah
persiapan apa pun.

## Forwarding Lokal {#local-forwarding}

Meneruskan port lokal ke tujuan yang dapat dijangkau dari host jarak jauh:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` mencerminkan state saat ini. Tunnel sudah mendengarkan saat
`tunnel()` selesai (resolve). Metode `open()` lama yang tidak melakukan apa-apa
dihapus di 0.13; buka tunnel baru untuk membuat listener lain.

Beberapa tunnel dapat terbuka sekaligus, termasuk beberapa melalui host yang
sama:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Siklus hidup dan pemulihan {#lifetime-and-recovery}

Setiap tunnel lokal atau reverse memegang sewa (lease) atas koneksi SSH dalam
pool miliknya hingga ditutup. Pembersihan idle dan usia maksimum tidak dapat
mengeluarkan koneksi tersebut selama tunnel masih terbuka.
`connectionPool.maxLifetime` memiliki nilai default satu jam; atur ke `0` untuk
menonaktifkan rotasi usia. Rotasi berlaku ketika koneksi tidak lagi digunakan.

`await tunnel.close()` bersifat idempoten. Metode ini berhenti menerima klien,
membatalkan permintaan forward yang tertunda, dan menghancurkan soket yang
sedang diteruskan; metode ini tidak menunggu klien half-open mengirim FIN-nya
sendiri. Tutup secara eksplisit saat meninggalkan sebuah tunnel. Promise
`closed` juga selesai (resolve) jika transport SSH yang mendasarinya gagal, dan
`isOpen` menjadi false:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

Pembukaan setiap kanal yang diteruskan memiliki batas waktu 15 detik. API
tingkat rendah `SSHClient.forwardOut` menerima argumen opsional
`{ timeoutMs, signal }`; pembatalan, timeout, atau penutupan transport menolak
permintaan dan melepaskan kanal mana pun yang dikembalikan setelah pembatalan.
Tunnel yang tertutup tidak dibuat ulang secara diam-diam: pemanggilnya memiliki
kebijakan reconnect/backoff dan menentukan operasi mana yang aman untuk dicoba
ulang.

## Reverse Forwarding {#reverse-forwarding}

Membuat layanan lokal dapat dijangkau dari host jarak jauh:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` memiliki default `127.0.0.1`, bukan `0.0.0.0` — listener jarak jauh
hanya berupa loopback kecuali Anda mengikatnya lebih luas secara eksplisit.
Mengekspos layanan lokal ke seluruh jaringan jarak jauh adalah sesuatu yang
Anda pilih secara sadar, bukan default.

Reverse tunnel terikat pada target konteks SSH-nya. Port jarak jauh yang
identik pada server berbeda tetap menjadi sumber daya terpisah, bahkan saat
dibuka secara bersamaan. Tidak ada perintah yang perlu dijalankan terlebih
dahulu. Reverse tunnel memiliki sewa koneksi eksklusif, sehingga alokasi global
yang tidak pasti tidak dapat membatalkan transport milik perintah lain. Tunnel
ini mengekspos `closed`, sama seperti local forward.

Untuk reverse forwarding, `close()` selesai (resolve) setelah server
mengakui penghapusan listener. Metode ini juga menghancurkan soket penghubung
lokal. Pengakuan yang gagal membuat `isOpen` tetap true dan mempertahankan sewa
koneksi; coba ulang menggunakan handle yang sama. Penutupan yang tidak
terjawab menolak setelah 15 detik dengan `ETIMEDOUT`, karena hasilnya tidak
terkonfirmasi. Pengakuan berhasil yang datang terlambat tetap menyelesaikan
`closed`. Kehilangan transport SSH melepaskan sumber daya lokal dan
menyelesaikan `closed`; ini merupakan bukti bahwa tunnel lokal tidak dapat
digunakan, bukan bukti kapan server yang terputus menyadari kehilangan
tersebut. Xec tidak pernah menyambung ulang reverse listener secara diam-diam.

Forward jarak jauh TCP dan Unix tingkat rendah (`SSHClient.forwardIn` dan
`forwardInStreamLocal`) menggunakan kontrak `dispose()`/`closed` yang sama.
Penutupan forwarding lokal dikonfirmasi dengan menutup listener lokalnya;
penutupan yang gagal juga mempertahankan sewa hingga percobaan ulang berhasil
atau transport ditutup.

## Dokumentasi Terkait {#related-documentation}

- [Ikhtisar SSH](./overview.md) - dasar-dasar dan eksekusi perintah
- [Konfigurasi Koneksi](./connection-config.md) - koneksi ter-pool yang digunakan tunnel
- [Autentikasi](./authentication.md) - terhubung ke host yang dilalui tunnel
