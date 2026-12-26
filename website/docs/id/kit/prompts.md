---
title: "Prompt"
description: "Prompt teks, pilihan, konfirmasi, dan tanggal dengan validasi dan pembatalan"
slug: "/id/docs/kit/prompts"
locale: "id"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Prompt {#prompts}

Setiap prompt mengembalikan sebuah promise. Ctrl-C, Escape, dan `signal` yang dibatalkan akan resolve dengan `CANCEL_SYMBOL`. Periksa dengan `isCancel` sebelum menggunakan nilainya. Kesalahan dari rendering, callback, atau stream akan me-reject promise setelah pembersihan terminal.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Input satu baris.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Opsi: `message` (wajib), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Input multi-baris. `Enter` menyisipkan baris baru; menekan `Enter` dua kali di akhir input akan mengirimkan nilai.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Dengan `showSubmit: true`, tombol `[ submit ]` ditampilkan di bawah editor: `Tab` memfokuskannya, `Enter` pada tombol mengirimkan nilai, dan `Enter` di dalam editor selalu menyisipkan baris baru.

Opsi: semua yang diterima `text`, ditambah `showSubmit` (default `false`).

## confirm {#confirm}

Toggle ya/tidak, tombol panah atau `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Input tersamarkan.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Pilihan tunggal dari daftar.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Opsi menerima array readonly dan mempertahankan tipe nilai literal. String, angka, atau boolean dapat menggunakan nilainya sebagai label. Objek memerlukan `label` eksplisit. Helper generik selalu dapat menyediakan `{ value, label }`. Pilihan yang dinonaktifkan dikecualikan dari pengiriman dan pergerakan kursor. `maxItems` membatasi jendela yang terlihat. `initialValue` memilih opsi yang aktif terlebih dahulu. `showInstructions: false` menyembunyikan footer petunjuk keyboard.

## multiselect {#multiselect}

Pilihan ganda; `Space` mengubah pilihan, `Enter` mengirimkan.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Pilihan ganda dengan opsi di bawah judul grup; memilih judul akan memilih seluruh grup.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Pilihan ketik-untuk-memfilter pada daftar opsi tetap.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` menyediakan pencarian yang sama dengan pilihan ganda. `autocomplete({ completeOnTab: true, ... })` menyalin pilihan yang sedang difokuskan ke kolom pencarian saat menekan Tab. Prompt `path` publik mengaktifkan pelengkapan secara default. Pilihan nol, false, dan string kosong tetap menjadi nilai opsi yang valid.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Ketik path untuk mempersempit pilihan, gunakan Tab untuk melengkapi entri yang difokuskan, dan Enter untuk mengirimkan.

## selectKey {#selectkey}

Jawab dengan satu penekanan tombol — `value` opsi adalah tombolnya.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Pemilih tanggal; tombol panah berpindah antara hari, bulan, dan tahun.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Opsi: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Nama bulan dan pesan rentang dilokalkan melalui `updateSettings({ date: { ... } })`.

## group {#group}

Jalankan beberapa prompt secara berurutan dan kumpulkan jawabannya ke dalam satu objek. Setiap entri menerima `results` sebelumnya.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

Pembatalan menghentikan grup sebelum prompt berikutnya. `onCancel` menerima sebagian `results` yang telah selesai dan simbol pembatalan yang tepat sebagai `reason`. Grup menunggu callback asinkron, lalu mengembalikan `CANCEL_SYMBOL`. Pemanggil bertanggung jawab atas penghentian proses apa pun.

## Validasi {#validation}

`text`, `multiline`, `password`, dan `date` menerima opsi `validate`: baik fungsi yang mengembalikan error `string`/`Error` (atau `undefined` untuk menerima), maupun validator [Standard Schema](https://standardschema.dev) seperti Zod, Valibot, atau ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

Validasi berjalan saat pengiriman dan menerima callback serta skema asinkron. Prompt menampilkan `settings.messages.validating` saat menunggu hasil. Pembatalan tetap tersedia, dan hasil yang terlambat tidak dapat membuka kembali prompt yang sudah selesai.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Pembatalan {#cancellation}

Setiap prompt resolve dengan `CANCEL_SYMBOL` yang diekspor saat pengguna membatalkan. `isCancel` adalah type guard-nya:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Prompt menerima `AbortSignal` melalui `signal` dan stream `input`/`output` kustom. Mode terminal, visibilitas kursor, dan listener yang dimiliki akan dipulihkan pada setiap jalur penyelesaian. Signal yang sudah dibatalkan sebelum pemanggilan langsung mengembalikan pembatalan tanpa mengambil alih kepemilikan terminal.

## Output aksesibel {#accessible-output}

`accessible: true` merender pembaruan prompt secara append-only. Opsi ini menghapus urutan kontrol terminal dan mempertahankan teks biasa untuk pembaca terminal dan transkrip. Resolver yang sama digunakan oleh prompt, indikator, log, dan stream.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Opsi per pemanggilan lebih diutamakan daripada pengaturan global, diikuti oleh variabel lingkungan `ACCESSIBLE`. Nilai `false` eksplisit menonaktifkan preferensi tersebut. Nilai lingkungan kosong, `0`, dan `false` diperlakukan sebagai dinonaktifkan. Prompt interaktif tetap memerlukan input. Aplikasi baris perintah harus memilih jalur non-interaktif eksplisit untuk CI dan pipe.

## Keyboard {#keyboard}

Tombol panah digunakan untuk navigasi; `h`/`j`/`k`/`l` berfungsi di mana saja sebagai alias vim, `Escape` membatalkan. Alias tambahan didaftarkan melalui `updateSettings({ aliases: { w: 'up' } })` — lihat [Warna & Tema](./theming.md#global-settings).

## Lihat Juga {#see-also}

- [Komponen](./components.md) - Spinner, progres, catatan
- [Tabel](./table.md) - Tabel statis dan interaktif
- [Warna & Tema](./theming.md) - Mengubah gaya semua prompt sekaligus
