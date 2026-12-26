---
title: "Adaptor Docker"
description: "Eksekusi perintah di dalam kontainer Docker"
slug: "/id/docs/core/execution-engine/adapters/docker-adapter"
locale: "id"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adaptor Docker {#docker-adapter}

Adaptor Docker memungkinkan eksekusi perintah di dalam kontainer Docker dengan manajemen siklus hidup penuh dan fitur lanjutan.

## Ikhtisar {#overview}

Adaptor Docker (`packages/core/src/adapters/docker/index.ts`) menyediakan eksekusi perintah kontainer dengan:

- **Manajemen siklus hidup kontainer** (membuat, memulai, menghentikan, menghapus)
- **Integrasi Docker Compose** untuk aplikasi multi-kontainer
- **Manajemen volume dan jaringan**
- **Pengambilan log**
- **Pembuatan dan manajemen image**
- **Pemeriksaan kesehatan (health check)**

## Penggunaan Dasar {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)`/`$.docker(options)` keduanya mengembalikan `ExecutionEngine` biasa
yang menargetkan kontainer tersebut, dengan API berantai yang sama seperti target lainnya.
Kontainer sekali pakai akan dihapus setelah perintah selesai secara bawaan;
`autoRemove: false` mempertahankan status berhentinya untuk inspeksi. Objek opsi
juga menerima nama, port, volume, jaringan, label, dan entrypoint.
Gunakan fluent builder di bawah untuk layanan jangka panjang dan batas sumber daya.

## Konfigurasi Kontainer {#container-configuration}

### Bekerja dengan Kontainer yang Ada {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Menjalankan di dalam kontainer yang sudah ada {#running-in-a-container-that-already-exists}

`$.docker({ container })` menjalankan `docker exec`, sehingga mount, jaringan, dan masa pakai
kontainer tetap seperti yang sudah ada. `volumes` di sini ditolak alih-alih diabaikan: mount
bersifat tetap saat kontainer dibuat, dan menerimanya secara diam-diam berarti perintah berjalan
terhadap sistem file yang diyakini pemanggil berada di tempat lain. Berikan `image` (atau `runMode: 'run'`)
untuk membuat kontainer dengan mount tersebut.

`Privileged` dan `defaultEnv` milik engine berlaku di kedua mode. Sebelumnya keduanya hanya
mencapai `exec` dan bukan `run`, sehingga satu konfigurasi target memiliki dua arti berbeda
bergantung pada mode yang tidak dipilih siapa pun secara eksplisit.

### Membuat Kontainer Baru {#creating-new-containers}

Bentuk polos `$.docker({ image, ... })` menjalankan satu perintah terpasang. Bentuk ini
meneruskan `image`, `container` (nama), `volumes`, `workdir`, `user`, `env`,
`ports`, `network`, `platform`, `pull`, `labels`, `entrypoint`, dan
`privileged`. Untuk layanan yang dikelola secara independen, gunakan fluent builder
yang dikembalikan oleh `$.docker()` tanpa argumen:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` menjalankan `docker run -d` dengan semua yang dikonfigurasi sejauh ini, lalu
builder yang sama dapat menjalankan perintah `.exec()` ke dalam kontainer yang berjalan, `.stop()`,
`.restart()`, atau `.remove()` kontainer tersebut. Tidak ada yang dijalankan sampai Anda memanggil salah satu dari metode itu —
pemanggilan di atas hanya menyusun konfigurasi.

## Pembatalan dan kepemilikan {#cancellation-and-ownership}

Kontrak kepemilikan dan rekonsiliasi berikut tersedia di Xec 0.13.0. Kontrak ini tidak disediakan oleh paket 0.12.0 yang lebih lama.

Mode run membuat kontainer terlebih dahulu, memperoleh ID penuhnya yang tidak dapat diubah, lalu
memulainya dengan stdout/stderr terpasang. Handle proses biasa mengekspos identitas tersebut
sebagai `handle.resource` (`type: 'docker-container'`, `id`).
`handle.pid` tetap mengidentifikasi CLI Docker lokal, bukan proses kontainer.

Batas waktu, `AbortSignal`, `handle.kill()`, dan pembuangan adaptor menunggu baik
transpor lokal maupun kontainer yang dimiliki untuk selesai. Xec memeriksa status Docker,
meminta penghentian terbatas untuk kontainer yang masih berjalan, dan mengonfirmasi keluarnya
sebelum kembali. Penghentian menggunakan sinyal yang diminta (SIGTERM secara bawaan),
dengan satu detik sebelum Docker melakukan eskalasi; SIGKILL tidak memiliki masa tenggang.
Pembersihan berbagi satu anggaran `managementTimeout` (60 detik secara bawaan, juga digunakan
ketika batas waktu manajemen biasa dinonaktifkan). Pengamatan status, penghentian, atau
penghapusan yang gagal tetap menjadi kesalahan, termasuk dengan `nothrow`.
Batas waktu perintah menjadi kode keluar 124 hanya setelah konfirmasi tersebut.

`autoRemove: false` mempertahankan kontainer yang berhenti. Kontainer yang belum dimulai akan
dihapus ketika admisi terganggu, sehingga permulaan yang tertunda tidak dapat lolos dari
pembatalan. `create` yang tidak terkonfirmasi tidak pernah mengizinkan permulaan; kesalahannya
melaporkan apakah sumber daya yang dimiliki dan belum dimulai telah direkonsiliasi dan dihapus,
atau pembersihan masih belum terkonfirmasi. Nama yang diganti secara bersamaan tidak pernah menjadi target pembersihan.

Label cadangan `sh.xec.execution` diberi UUID operasi unik sebelum pembuatan dan tidak dapat
diberikan melalui opsi pengguna. Jika balasan create hilang, Xec merekonsiliasi label tersebut
dalam batas waktu manajemen, memverifikasi ID penuh dan label, dan hanya menghapus kontainer
milik sendiri yang masih belum dimulai. Pengamatan inventaris kosong tidak membuktikan permintaan
yang tertunda tidak akan pernah selesai. Daemon yang tidak tersedia, identitas yang ambigu,
sumber daya berjalan yang tidak terduga, atau batas waktu yang habis mengembalikan ketidakpastian
eksplisit beserta label yang diperlukan untuk inspeksi nanti; tidak ada sumber daya tetangga yang diadopsi.

Mode exec menangani kontainer yang sudah ada yang masa pakainya tidak dimiliki Xec.
Menghentikan transpor lokalnya **tidak** membuktikan bahwa perintah jarak jauh telah
berhenti, dan Xec tidak pernah menghentikan seluruh kontainer untuk pembatalan exec.
Untuk pekerjaan yang memerlukan pembatalan terkonfirmasi, gunakan kontainer mode run yang dimiliki
dengan akses jaringan atau volume yang diperlukan alih-alih pembungkus shell di dalam layanan
berumur panjang. SSH dan Kubernetes mempertahankan kontrak transpornya masing-masing;
keduanya tidak memperoleh jaminan kepemilikan Docker.

### Kepemilikan tahan lama {#durable-ownership}

Simpan maksud operasi sebelum eksekusi. Atur `operationId` ke UUID-nya dan
`retry: { maxRetries: 0 }`. `onResource(resource, signal)` ditunggu sebelum pembuatan
dengan identitas daemon dan lagi sebelum permulaan dengan ID kontainer penuh. Simpan
masing-masing nilai di jurnal yang sama. Penolakan callback mencegah efek berikutnya;
sinyal yang diberikan memberlakukan batas waktu perintah.

`ExecutionResource` hanya berisi `type`, `operationId`, `daemonId`, dan `id` opsional.
Gunakan `assertExecutionResource` untuk memvalidasi nilai yang disimpan.
`inspectExecution(resource)` bersifat hanya-baca. `terminateExecution(resource)` menghentikan
dan menghapus hanya sumber daya milik sendiri yang terverifikasi. Keduanya memverifikasi ID daemon asli;
konteks yang berubah atau daemon yang tidak terjangkau tidak dapat membuktikan ketiadaan. Pembuatan
yang tidak terkonfirmasi tanpa ID penuh tetap tidak diketahui bahkan ketika inventaris kosong.

`ExecutionOutcomeUnknownError` membawa `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'`, dan bukti sumber daya bertipe. Pertahankan pagar siklus hidup operasi
hingga rekonsiliasi. Pengembalian mode run biasa mengonfirmasi pembersihan; dengan `autoRemove: true`,
ID penuh yang tercatat sudah tidak ada, tanpa permintaan inspeksi tambahan.

ID operasi mengidentifikasi satu percobaan. Admisi dan pemutaran ulang idempoten menjadi tanggung
jawab jurnal tahan lama pemanggil, bukan cache dalam memori. Percobaan ulang otomatis dengan
ID operasi eksplisit ditolak; percobaan lain memerlukan ID baru dan hasil sebelumnya yang
terkonfirmasi. Exec di dalam kontainer yang sudah ada tidak dapat menyediakan kontrak kepemilikan ini.

Untuk pekerjaan dengan sumber daya terbatas, gunakan ID image lokal yang tidak dapat diubah, `pull: 'never'`,
dan `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Pengaturan ini
diterapkan oleh adaptor run biasa, tanpa perintah Docker terpisah.

## Manajemen Volume {#volume-management}

### Memasang Volume {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Operasi Volume {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Konfigurasi Jaringan {#network-configuration}

### Mode Jaringan {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Manajemen Jaringan {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Integrasi Docker Compose {#docker-compose-integration}

### Bekerja dengan Proyek Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Operasi Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Saat ini belum ada sub-target `.scale(...)` atau `.service(name)` pada fluent API
compose — lakukan penskalaan dengan meneruskan `--scale` melalui perintah mentah jika
Anda memerlukannya (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``),
dan jangkau satu layanan dengan cara yang sama seperti Anda menjangkau kontainer mana pun, dengan
`$.docker('<compose-project>_web_1')` atau `$.docker().container(name)` setelah
Anda mengetahui nama kontainer yang diberikan Compose.

## Siklus Hidup Kontainer {#container-lifecycle}

### Manajemen Siklus Hidup {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Tidak ada `.pause()`/`.unpause()` pada fluent builder — jeda kontainer
dengan perintah biasa jika Anda memerlukannya: `` $.docker().run`pause my-app` ``.

### Penghentian terkendali {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` dan
`DockerContainer.stop(timeoutSeconds)` menerima interval tenggang integer opsional
dari 0 hingga 600 detik. Nol meminta Docker untuk segera berhenti. Mengabaikannya mempertahankan
nilai bawaan Docker yang dikonfigurasi. Adaptor menambahkan interval tenggang eksplisit ke
`managementTimeout`-nya (milidetik, bawaan 60.000), sehingga batas waktu permintaannya sendiri
tidak mengganggu interval penghentian yang diminta. Pemanggil RPC harus menyediakan
waktu yang cukup untuk kedua interval dan overhead transpor.
`managementTimeout: 0` yang dikonfigurasi secara eksplisit membuat batas waktu permintaan tetap
dinonaktifkan; itu tidak menonaktifkan interval tenggang milik Docker sendiri.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` menggunakan kontrak
penghentian yang sama sebelum menghapus identitas kontainer tak berubah yang diamati.
Kegagalan transpor tetap menjadi hasil yang belum terkonfirmasi: periksa status sebelum mencoba ulang.
Penghentian adalah operasi siklus hidup asli; operasi ini tidak mengubah status yang diinginkan
pengendali eksternal. Pengendali seperti Omnitron dapat memulai kembali kontainer tersebut
selama stack-nya tetap dideklarasikan berjalan.

### Pemeriksaan Kesehatan {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Manajemen Image {#image-management}

### Membangun Image {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` menjalankan proses build dan menghasilkan tag yang dibangun. Tidak ada
callback kemajuan per-lapisan — `.progress()` hanya memilih gaya keluaran
Docker mana (`auto`, `plain`, `tty`) yang dicetak saat membangun.

### Operasi Image {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Pencatatan Log {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` pada fluent builder tetap menunggu seluruh pemanggilan
`docker logs -f`, yang tidak pernah selesai dengan sendirinya — ini tidak
cocok untuk mengikuti log secara langsung. Untuk mengalirkan log saat tiba, jalankan perintah
secara langsung dan biarkan streaming milik Xec menanganinya:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Untuk statistik, tidak ada API statistik khusus juga — jalankan `docker stats`
dengan cara yang sama:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Opsi Kontainer Lanjutan {#advanced-container-options}

Builder efemeral mencakup sebagian besar apa yang diekspos `docker run`: batas sumber daya,
kebijakan restart, dan beberapa flag yang relevan dengan keamanan.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Kueri kontainer berdasarkan label dengan perintah biasa — tidak ada builder filter di sisi Xec:
`` $.docker().run`ps --filter label=com.example.app=web` ``.

## Penanganan Kesalahan {#error-handling}

Kegagalan Docker melemparkan `DockerError` (dengan `container`, `operation`, dan
`originalError`) atau, untuk perintah yang menargetkan `container` biasa, `CommandError`
— keduanya memperluas `ExecutionError` dan membawa `kind` yang dapat Anda percabangkan alih-alih
mengurai pesan:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Detail Implementasi {#implementation-details}

Adaptor Docker diimplementasikan di seluruh:
- `packages/core/src/adapters/docker/index.ts` — implementasi adaptor utama, ditambah pembantu compose/build tingkat rendah
- `packages/core/src/adapters/docker/docker-fluent-api/` — fluent API yang ditampilkan di seluruh halaman ini (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, pembungkus siklus hidup tingkat lebih rendah yang digunakan secara internal

## Lihat Juga {#see-also}

- [Adaptor SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptor Kubernetes](/id/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/id/docs/core/execution-engine/features/streaming)
