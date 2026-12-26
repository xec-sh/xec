---
title: "Komponen"
description: "Output log, catatan, kotak, spinner, bilah progres, dan penjalan tugas"
slug: "/id/docs/kit/components"
locale: "id"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Komponen {#components}

Komponen output berbagi estetika prompt yang sama: bilah pemandu di sebelah kiri, simbol bertema, serta Unicode dengan fallback ASCII.

## log {#log}

Output satu baris bertingkat.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Setiap tingkat mengambil simbolnya dari tema (peran `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Membuka dan menutup alur prompt:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Blok pesan berbingkai. Keduanya menerima `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

Objek hasilnya: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` untuk memperbarui teks di tengah proses, `clear()`, dan `isCancelled`.

Opsi:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` menonaktifkan rendering, timer, input, dan listener proses sambil tetap mempertahankan metode indikator. Gunakan ini untuk perintah senyap dan output mesin.

Animasi kustom meneruskan `frames: string[]` dan `delay: number` secara langsung. Output pipe dan CI menggunakan progres hanya-tambah (append-only) dengan heartbeat berkala. `accessible: true` juga memilih teks polos hanya-tambah untuk terminal. Teruskan `input`, `output`, dan `signal` untuk menghubungkan indikator ke operasi pemiliknya. `stop` melaporkan keberhasilan, `error` melaporkan kegagalan, dan `cancel` melaporkan pembatalan. Setiap penyelesaian memulihkan terminal dan menghapus listener-nya.

## progress {#progress}

Bilah progres dengan siklus hidup spinner ditambah `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Menjalankan daftar fungsi, masing-masing di balik spinner-nya sendiri:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Blok log langsung di bawah sebuah judul yang menciut saat tugas selesai — output ditampilkan saat berjalan, dan ringkasannya dipertahankan setelah selesai:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

Di CI, pipe, atau mode aksesibel, setiap pesan langsung dikeluarkan dan penyelesaian menambahkan hasilnya satu kali. `limit` membatasi viewport terminal langsung. `retainLog` mempertahankan baris viewport yang lebih lama untuk laporan terminal akhir.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Fragmen mentah digabungkan di dalam grupnya. Perintah terminal di dalam judul dan data dihapus sementara gaya tampilan tetap dipertahankan. Output aksesibel juga menghapus gaya tampilan.

## stream {#stream}

Menulis async iterable ke terminal sebagai output bergaya prompt — berguna untuk menyalurkan output proses melalui tampilan kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning`, dan `error` menerima opsi output, pemandu, jarak, dan aksesibilitas yang sama seperti `log`. Setiap potongan (chunk) berupa teks, jadi sertakan karakter baris baru apabila baris baru diinginkan. Output juga terbungkus sesuai lebar tujuan sambil mempertahankan grafem Unicode dan gaya yang terpecah di antara potongan.

Promise yang dikembalikan menunggu penulisan tujuan selesai dan menolak apabila terjadi kesalahan sumber atau tujuan. Keluar lebih awal akan menutup iterator sumber. Pembatalan diperiksa di antara potongan input, jadi teruskan `AbortSignal` yang sama ke produsen yang dapat menunggu I/O. Payload string kontrol dibuang secara inkremental menggunakan memori terbatas.

## Lihat Juga {#see-also}

- [Prompt](./prompts.md)
- [Tabel](./table.md)
- [Warna & Tema](./theming.md)
