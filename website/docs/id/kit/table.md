---
title: "Tabel"
description: "Rendering tabel statis, navigasi interaktif dengan pengurutan dan pemfilteran, serta ekspor data"
slug: "/id/docs/kit/table"
locale: "id"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tabel {#tables}

`table` merender data satu kali. `interactiveTable` menambahkan navigasi keyboard, seleksi, pengurutan, pemfilteran, dan pengeditan.

## Tabel Statis {#static-table}

```typescript
import { table } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running' },
    { name: 'web', status: 'stopped' },
  ],
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'status', header: 'Status' },
  ],
});
```

### Kolom {#columns}

Sebuah kolom terdiri dari `{ key, header }` ditambah:

- `width` - bilangan bulat positif, `'auto'`, atau `'content'`
- `align` - `'left'` (default), `'center'`, `'right'`
- `format: (value, row) => string` - merender nilai sel
- `style: (text, value, row) => string` - mewarnai teks yang dirender (kembalikan string ANSI, misalnya melalui `prism`)
- `ellipsis` - menampilkan `...` saat terpotong
- `priority` - nilai yang lebih tinggi menjaga kolom tetap terlihat lebih lama pada output yang sempit

```typescript
import { table, prism } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running', memory: 128.5 },
    { name: 'web', status: 'stopped', memory: 0 },
  ],
  columns: [
    { key: 'name', header: 'Service' },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      style: (text, value) => (value === 'running' ? prism.green(text) : prism.red(text)),
    },
    { key: 'memory', header: 'MB', align: 'right', format: (v) => v.toFixed(1) },
  ],
});
```

### Opsi Tabel {#table-options}

- `borders` - `'single'` (default), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (default, lebar terminal), `'auto'` (menyesuaikan konten), atau pecahan lebih besar dari 0 dan paling banyak 1
- `compact` - menghapus padding sel horizontal
- `showHeader` (default `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (default) atau `'wrap'`
- `alignment` - perataan default untuk semua kolom
- `maxHeight` - membatasi jumlah baris yang dirender
- `headerStyle` / `cellStyle` - fungsi gaya yang diterapkan ke seluruh tabel
- `footer` - string, atau `{ text, columns }` dengan footer per kolom; fungsi menerima data

Kunci kolom harus unik. Header dan nilai biasa dibersihkan dari urutan kontrol terminal. Callback pemformatan dan gaya menyediakan output tampilan tepercaya. Ekspor tetap mempertahankan data asli.

Ketika kolom melebihi lebar output, tabel melaporkan berapa banyak yang disembunyikan. Tabel interaktif menjaga kolom yang difokuskan tetap terlihat saat Anda bergerak ke kiri atau ke kanan. Perubahan ukuran terminal menghitung ulang tata letak. `width: 'auto'` merender semua kolom pada lebar kontennya.

## Tabel Interaktif {#interactive-table}

`interactiveTable` menerima data dan kolom yang sama, merender tampilan langsung, dan resolve dengan baris yang dipilih — atau simbol batal:

```typescript
import { interactiveTable, isCancel } from '@xec-sh/kit';

const picked = await interactiveTable({
  data: [
    { id: 1, name: 'Ada', role: 'developer' },
    { id: 2, name: 'Sam', role: 'operator' },
  ],
  columns: [
    { key: 'id', header: 'ID', width: 5 },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'role', header: 'Role' },
  ],
  selectable: 'multiple',   // 'none' | 'single' | 'multiple'
  sortable: true,
  filterable: true,
});

if (isCancel(picked)) process.exit(0);
console.log(`Selected ${picked.length} rows`);
```

### Opsi {#options}

- `selectable` - `'none'` (default), `'single'`, `'multiple'`; `initialSelection` memilih objek baris yang sama yang disediakan di `data` terlebih dahulu
- `sortable` - mengaktifkan pengurutan; `initialSort: { key, direction }` memulai dalam keadaan terurut; `sortable: false` per kolom mengecualikan kolom tersebut
- `filterable` - mengaktifkan baris filter; `filterPlaceholder`, `filterColumns` (kunci yang dicari), atau `customFilter: (row, query) => boolean`
- `pageSize` - baris yang terlihat per halaman (default 10)
- `message` - judul bergaya prompt di atas tabel
- Callback: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - callback sinkron atau asinkron, atau Standard Schema. Pesan yang dikembalikan menjaga tabel tetap terbuka. Pembatalan juga berfungsi saat validasi sedang menunggu.

### Tombol {#keys}

| Tombol | Tindakan |
|-----|--------|
| `↑` / `↓` (atau `k` / `j`) | Berpindah antar baris |
| `PageUp` / `PageDown`, `Home` / `End` | Navigasi halaman dan lompat |
| `Space` | Mengubah pilihan baris yang difokuskan |
| `Ctrl+A` | Pilih semua (`selectable: 'multiple'`) |
| `←` / `→` | Memfokuskan kolom, termasuk kolom yang tersembunyi oleh viewport sempit |
| `s` | Mengubah urutan pada kolom yang difokuskan antara naik, turun, dan mati |
| `e` | Mengedit sel yang difokuskan |
| `Ctrl+U` | Menghapus pilihan, atau menghapus input filter/editor yang aktif |
| `/` atau `Ctrl+F` | Masuk ke mode filter; ketik untuk memfilter, `Ctrl+U` menghapus, `Escape` keluar |
| `Enter` | Mengirimkan pilihan |
| `Ctrl+C` / `Escape` | Batal — promise resolve dengan simbol batal |

## Ekspor {#export}

Pengekspor mengubah `(data, columns, options?)` menjadi string:

```typescript
import { exportToCSV, exportToJSON, exportToMarkdown } from '@xec-sh/kit';

const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Sam' }];
const columns = [
  { key: 'id', header: 'ID' },
  { key: 'name', header: 'Name' },
];

exportToCSV(rows, columns);                          // "ID","Name" ...
exportToJSON(rows, columns, { prettyPrint: true });  // array of objects, keyed by column key
exportToMarkdown(rows, columns);                     // | ID | Name | ...
```

Tersedia: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Format teks menerapkan fungsi `format` kolom; JSON mengekspor nilai mentah. `options.columns` membatasi ekspor pada subset kunci kolom.

## Pengeditan {#editing}

`editable: true` membuka editor sel langsung di tempat. `editableColumns` membatasi kolom mana yang menerima pengeditan, `validateEdit` menolak nilai dengan pesan yang dirender seperti kesalahan prompt lainnya, dan `onEdit` dipicu saat perubahan disimpan:

```typescript
import { interactiveTable } from '@xec-sh/kit';

const data = [{ id: 1, name: 'Ada' }];
const columns = [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }];
const changes: { id: number; column: string; oldValue: unknown; newValue: unknown }[] = [];

const rows = await interactiveTable({
  data,
  columns,
  editable: true,
  editableColumns: ['name'],
  validateEdit: (row, column, value) =>
    String(value).trim() === '' ? 'Cannot be empty' : undefined,
  onEdit: (row, column, oldValue, newValue) => {
    changes.push({ id: row.id, column, oldValue, newValue });
  },
});
```

Escape keluar dari editor tanpa menyimpan. Enter menyimpan perubahan. Sel numerik dan boolean menolak nilai yang tidak valid. Pengeditan yang berhasil memperbarui seleksi, pengurutan, dan pemfilteran secara bersamaan, serta menjaga fokus pada baris yang diedit selama masih terlihat.

## Data besar {#large-data}

Renderer menggambar jendela baris yang terlihat. Pemfilteran dan pengurutan beroperasi pada semua baris yang dimuat. Untuk data yang tiba dalam batch, `loadMore` dipanggil saat navigasi mendekati akhir data yang dimuat selama `hasMore` bernilai true; penghitung baris menampilkan `N+` selama masih ada data lain yang mungkin tersedia. Mengembalikan batch kosong menandai akhir data. Contoh ini menggunakan dua halaman dalam memori; aplikasi dapat mengambil batch berikutnya di dalam `loadMore`.

```typescript
import { interactiveTable } from '@xec-sh/kit';

const pages = [
  [{ id: 1, name: 'api' }],
  [{ id: 2, name: 'web' }],
];
let page = 1;

await interactiveTable({
  data: pages[0],
  columns: [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }],
  hasMore: true,
  loadMore: async signal => {
    signal.throwIfAborted();
    return pages[page++] ?? [];
  },
});
```

Teruskan signal yang disediakan ke permintaan jaringan. Signal akan dibatalkan saat prompt selesai, dibatalkan, atau gagal. Hasil yang terlambat diabaikan. Kesalahan pemuat tetap terlihat dan navigasi berikutnya dapat mencoba memuat ulang.

`streamToArray` melepaskan reader-nya dan membatalkan sumber saat dihentikan lebih awal. `asyncIterableToArray` menutup iterator dan mengamati pembatalan di antara yield. Teruskan signal yang sama ke produsen asinkron agar I/O yang tertunda dapat berhenti. `loadChunked` maju sesuai panjang halaman aktual. `batchAsync` membatasi konkurensi, menghentikan penerimaan saat gagal, dan menunggu operasi yang sudah diterima sebelum melakukan reject.

## Keamanan ekspor {#export-safety}

Ekspor CSV dan TSV menerima `escapeFormulas: true`, yang memberi awalan pada nilai yang dimulai dengan `=`, `+`, `-`, atau `@` sehingga spreadsheet tidak akan mengeksekusinya. Opsi ini nonaktif secara default — pengekspor tidak boleh mengubah data secara diam-diam — dan layak diaktifkan kapan pun baris berisi input yang tidak tepercaya.

## Lihat Juga {#see-also}

- [Komponen](./components.md)
- [Warna & Tema](./theming.md)
