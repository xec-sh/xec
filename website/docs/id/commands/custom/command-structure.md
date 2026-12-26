---
title: "Struktur Perintah"
description: "Cara perintah CLI bawaan disusun dan dijalankan"
slug: "/id/docs/commands/custom/command-structure"
locale: "id"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Struktur Perintah {#command-structure}

Cara perintah bawaan CLI disusun dan bagaimana sebuah pemanggilan (invocation)
mencapainya. Ini adalah dokumentasi internal — tidak ada yang di sini yang
diperlukan untuk menulis perintah Anda sendiri; untuk hal tersebut, lihat
[Membuat Perintah](./creating-commands.md).

## Tata Letak Sumber {#source-layout}

- `apps/xec/src/main.ts` — penyiapan program dan perutean pemanggilan
- `apps/xec/src/utils/command-manifest.ts` — nama, deskripsi, dan alias
  dari perintah bawaan
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  penghubungan opsi
- `apps/xec/src/commands/*.ts` — satu modul per perintah bawaan
- `apps/xec/src/utils/cli-command-manager.ts` — penemuan dan pemuatan
  perintah dinamis dari `.xec/commands/`

## Manifes Perintah {#the-command-manifest}

`xec --help` memerlukan nama dan satu baris deskripsi per perintah — bukan
implementasinya. Sebuah manifes menyimpan metadata yang dibutuhkan bantuan tanpa
mengimpor setiap implementasi beserta dependensinya secara langsung di awal.
Modul suatu perintah hanya diimpor ketika perintah tersebut benar-benar dipanggil:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Ketidaksesuaian antara manifes dan modul aslinya ditangkap oleh
`apps/xec/test/command-manifest.test.ts`, yang memuat setiap modul dan gagal
jika keduanya tidak cocok.

Saat startup, `registerBuiltInCommands()` (di `main.ts`) mengimpor satu modul
yang dirujuk oleh kata perintah yang telah diselesaikan (`findCommand()` menyelesaikan
nama dan alias — `xec cfg` memuat modul `config`). Setiap perintah lainnya
didaftarkan sebagai stub hanya dengan nama, deskripsi, dan alias dari manifes.
Parser root membedakan nilai opsi dari kata perintah:
`xec --cwd /x config get` memilih `config`, bukan `/x`. Jika stub yang dideskripsikan
dipanggil, aksinya mendaftarkan skema asli yang sebenarnya dan mem-parse pemanggilan tersebut.

Perintah dinamis mendapatkan perlakuan yang sama: nama, deskripsi, dan string
`.alias()` literalnya dibaca dari teks sumber tanpa mengimpor file, dan
modulnya hanya diimpor saat dipanggil. Itulah sebabnya deskripsi dan alias
perintah dinamis muncul di `--help` tanpa file tersebut pernah dieksekusi.

## BaseCommand {#basecommand}

Setiap perintah bawaan adalah kelas yang mewarisi `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Konstruktor menerima konfigurasi
deklaratif; `create()` mengubahnya menjadi `Command` commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` menambahkan tiga opsi ke setiap perintah — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>`, dan `--dry-run` — ditambah
argumen, alias, dan opsi kustom yang dideklarasikan. Bentuk pendek `-v` dan `-q` milik root;
bentuk panjang `--verbose` dan `--quiet` juga didaftarkan pada perintah.
Flag yang dideklarasikan bukan bukti bahwa setiap perintah mendukung setiap format
keluaran atau pratinjau: aksi pemilik memvalidasi kombinasi tersebut sebelum
menjalankan efek. Contoh yang dideklarasikan ditambahkan ke keluaran `--help`.

### Dari argv ke execute() {#from-argv-to-execute}

Handler aksi yang dipasang `create()` membongkar bentuk pemanggilan
`(...positionals, options, command)` milik commander, menggabungkan opsi
perintah dengan `verbose`/`quiet` dari program root, mempertahankan asal
opsi Commander, menjalankan hook `validateOptions` jika dideklarasikan,
mengonfigurasi pemformat keluaran, dan akhirnya memanggil:

`this.execute([...positionalArgs, this.options])`. Ini adalah bentuk pemanggilan internal, bukan skrip mandiri.

Jadi di dalam `execute()`, objek opsi gabungan adalah elemen **terakhir** dan
argumen posisional berada sebelumnya — pola yang diikuti setiap perintah:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Apa pun yang dilempar keluar dari `execute()` ditangkap oleh handler aksi dan
dirutekan ke `handleError()` dari `@xec-sh/ops`, yang mencetak error yang
disempurnakan dan keluar dengan kode dari pemetaan `getExitCode()` miliknya —
tabelnya ada di [referensi CLI](../cli-reference.md#exit-codes).

### Pendaftaran {#registration}

Sebuah modul perintah mengekspor secara default sebuah fungsi yang mendaftarkannya:

Fungsi pendaftaran bawaan mengonstruksi kelas perintah dan meneruskan
`cmd.create()` ke `program.addCommand(...)`. Perintah proyek menggunakan
pendaftaran publik `command(program)` yang ditunjukkan di
[Membuat Perintah](./creating-commands.md) dan tidak mengimpor `RunCommand`
atau `BaseCommand` internal.

### Helper sadar-konfigurasi {#configuration-aware-helpers}

`BaseCommand` membawa mekanisme yang dibutuhkan perintah untuk bekerja dengan
konfigurasi proyek; semuanya diinisialisasi sesuai permintaan oleh
`initializeConfig()`:

- `initializeConfig(options)` — membangun `ConfigurationManager` (mematuhi
  `--config` dan profil), `TargetResolver`, dan `TaskManager`.
- `getCommandDefaults()` — nilai default perintah itu sendiri dari bagian
  `commands.<name>` pada konfigurasi; `applyDefaults()` menggabungkan hanya
  setelah memvalidasi terhadap skema asli yang sebenarnya. Nilai eksplisit
  mengalahkan nilai terkonfigurasi, dan konfigurasi menimpa nilai default parser.
  Hanya perintah yang mendeklarasikan dukungan default konfigurasi yang berpartisipasi.
- `resolveTarget(spec)` / `findTargets(pattern)` — pencarian target terkonfigurasi
  (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — memetakan target yang telah diselesaikan ke
  mesin eksekusi: `local` mengembalikan `$` global, `ssh`/`docker`/`kubernetes`
  mengembalikan `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` yang dibangun dari
  konfigurasi target (termasuk kebijakan host-key SSH dan `env` per target).

### Helper keluaran dan interaksi {#output-and-interaction-helpers}

UX yang seragam berasal dari kelas dasar alih-alih masing-masing perintah:
`output()`/`table()` melalui `OutputFormatter` dan mematuhi
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` dan `log()` sadar-senyap; aksi interaktif menggunakan `@xec-sh/kit` dan harus menangani
pembatalan secara eksplisit; `isDryRun()`/`isVerbose()`/`isQuiet()` membaca opsi gabungan.

### SubcommandBase {#subcommandbase}

Perintah yang berupa grup subperintah (`docker` adalah salah satunya) mewarisi
`SubcommandBase`, mengimplementasikan `setupSubcommands(command)`, dan mewarisi
`execute()` yang mencetak bantuan saat tidak ada subperintah yang diberikan.

`ConfigAwareCommand` adalah alias kompatibilitas mundur untuk `BaseCommand` —
beberapa modul masih mengimpornya dengan nama tersebut.

## Perutean Pemanggilan {#invocation-routing}

`run()` di `main.ts` merutekan sumber saat ini dalam urutan berikut. Batas
argv lokal eksplisit dan cakupan opsi yang diperbaiki lebih baru daripada npm 0.12.0:

1. `--version`/`-V` yang berdiri sendiri mencetak versi dan keluar — tanpa
   pemuatan perintah, tanpa membaca konfigurasi.
2. Menyelesaikan opsi root dan menerapkan `--cwd`. `-- <executable> [args]`
   eksplisit menjalankan argv lokal tanpa memuat perintah proyek, konfigurasi,
   atau target.
3. Menemukan perintah asli yang dipilih. `-e` / `--eval` dan `--repl` root
   dirutekan melalui perintah run; ejaan yang sama setelah kata perintah menjadi
   milik perintah atau skrip tersebut.
4. Kata perintah yang berupa path skrip dijalankan melalui runtime skrip.
5. Nama tugas terkonfigurasi yang tidak dimiliki oleh suatu perintah dijalankan
   melalui TaskManager, dengan tata bahasa parameter bernama yang sama seperti
   `xec run <task>`.
6. Nama executable lain dijalankan secara lokal dengan argv literal. Tidak ada
   bentuk langsung berawalan target; `on`, `in`, dan definisi tugas memiliki
   pemilihan target. Kemungkinan salah ketik dari perintah bawaan yang tidak
   ada di PATH menerima saran dan keluar dengan kode `127`.
7. Pengiriman Commander asli menangani perintah bawaan dan proyek berdasarkan
   nama atau alias. Tanpa argumen menampilkan bantuan; opsi/argumen yang tidak
   valid merupakan kesalahan parser.

## Topik Terkait {#related-topics}

- [Membuat Perintah](./creating-commands.md) — menulis perintah dinamis di
  `.xec/commands/`
- [Pengujian Perintah](./command-testing.md) — strategi pengujian
- [Referensi CLI](../cli-reference.md) — flag, variabel lingkungan, kode keluar
