---
title: "Pustaka Kit"
description: "Prompt terminal, spinner, tabel, dan warna untuk aplikasi baris perintah"
slug: "/id/docs/kit"
locale: "id"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Pustaka Kit {#kit-library}

`@xec-sh/kit` menyediakan UI terminal untuk CLI Xec dan bekerja sebagai pustaka mandiri untuk prompt, spinner, bilah progres, tabel, dan warna. Pustaka ini mendukung Node.js 20+ dan Bun 1.2+. Kit 0.13 tidak memiliki dependensi runtime. Kontrol terminal dan warna berbagi modul ANSI milik Kit sendiri.

Atur [registri proyek](../introduction/installation.md#project-installation) untuk npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Inti prompt diadaptasi dari [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Alur Prompt Lengkap {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Apa Ada di Mana {#what-is-where}

| Area | Ekspor | Halaman |
|------|---------|------|
| Prompt input | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Prompt](./prompts.md) |
| Komponen output | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Komponen](./components.md) |
| Tabel | `table`, `interactiveTable`, `exportToCSV` dan pengekspor lainnya | [Tabel](./table.md) |
| Warna dan tema | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Warna & Tema](./theming.md) |

## Aturan Desain {#design-rules}

- **Setiap prompt dapat dibatalkan.** Ctrl-C, Escape, dan sinyal yang dibatalkan mengembalikan `CANCEL_SYMBOL`. `isCancel` mempersempit tipe hasil sebelum digunakan. Grup yang dibatalkan menghentikan prompt-prompt tersisa di dalamnya.
- **Satu tema, tujuh peran.** Komponen tidak pernah melakukan hardcode warna — mereka mengambilnya dari tema (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) yang dapat diubah gayanya dengan satu pemanggilan `updateSettings`. Lihat [Warna & Tema](./theming.md).
- **Unicode dengan fallback ASCII.** Simbol, bingkai spinner, dan garis batas otomatis menyesuaikan pada terminal tanpa dukungan Unicode.
- **Output aksesibel bersifat bersama.** Opsi per-pemanggilan, pengaturan global, dan `ACCESSIBLE` memilih rendering append-only untuk prompt dan indikator.
- **Validasi bersifat pluggable.** Prompt menerima fungsi biasa atau validator [Standard Schema](https://standardschema.dev) apa pun dengan hasil sinkron maupun asinkron. Lihat [Prompt](./prompts.md#validation).

## Penggunaan dalam Skrip Xec {#use-in-xec-scripts}

Skrip Xec mendapatkan kit tanpa perlu menginstalnya — kit tersedia sebagai global `kit` dan melalui `prism` untuk warna:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Menjalankan galeri komponen {#run-the-component-gallery}

Setiap contoh Kit dapat dijalankan dengan Bun dari root repositori, tanpa mem-build paketnya:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[Galeri 21 contoh](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) mencakup prompt, validasi, pelengkapan otomatis, tabel, streaming, tema, dan pembatalan. Contoh di workspace mengimpor entri sumber publik; aplikasi terinstal mengimpor `@xec-sh/kit`. Contoh-contoh tersebut menyimpan status di memori dan menggunakan nilai sintetis; contoh tersebut tidak men-deploy infrastruktur.

Helper warna terminal milik Kit bernama `prism`. Ini terpisah dari sistem desain React Omnitron Prism yang digunakan untuk me-render situs dokumentasi ini.

## Lihat Juga {#see-also}

- [Prompt](./prompts.md)
- [Komponen](./components.md)
- [Tabel](./table.md)
- [Warna & Tema](./theming.md)
