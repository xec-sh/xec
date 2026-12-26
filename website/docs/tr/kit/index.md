---
title: "Kit Kütüphanesi"
description: "Komut satırı uygulamaları için terminal istemleri, döndürücüler, tablolar ve renkler"
slug: "/tr/docs/kit"
locale: "tr"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit Kütüphanesi {#kit-library}

`@xec-sh/kit`, Xec CLI'ı için terminal kullanıcı arayüzünü sağlar ve istemler (prompts), döndürücüler (spinners), ilerleme çubukları, tablolar ve renkler için bağımsız bir kütüphane olarak çalışır. Node.js 20+ ve Bun 1.2+ sürümlerini destekler. Kit 0.13 sürümünün çalışma zamanı bağımlılığı yoktur. Terminal denetimleri ve renkler Kit'in kendi ANSI modülünü paylaşır.

npm için [proje kayıt defterini](../introduction/installation.md#project-installation) ayarlayın.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

İstem çekirdeği [Clack](https://github.com/bombshell-dev/clack) (MIT) projesinden uyarlanmıştır.

## Tam Bir İstem Akışı {#a-complete-prompt-flow}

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

## Neyin Nerede Olduğu {#what-is-where}

| Alan | Dışa Aktarımlar | Sayfa |
|------|---------|------|
| Girdi istemleri | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [İstemler](./prompts.md) |
| Çıktı bileşenleri | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Bileşenler](./components.md) |
| Tablolar | `table`, `interactiveTable`, `exportToCSV` ve diğer dışa aktarıcılar | [Tablolar](./table.md) |
| Renkler ve tema | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Renkler ve Temalandırma](./theming.md) |

## Tasarım Kuralları {#design-rules}

- **Her istem iptal edilebilir.** Ctrl-C, Escape ve iptal edilmiş bir sinyal `CANCEL_SYMBOL` döndürür. `isCancel` sonucu kullanmadan önce daraltır (narrows). İptal edilen bir grup, kalan istemlerini durdurur.
- **Tek tema, yedi rol.** Bileşenler renkleri asla sabit kodlamaz — tek bir `updateSettings` çağrısının yeniden stillendirdiği bir temadan (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) alırlar. Bkz. [Renkler ve Temalandırma](./theming.md).
- **ASCII geri dönüşlü Unicode.** Semboller, döndürücü kareleri ve kenarlıklar Unicode desteği olmayan terminallerde otomatik olarak indirgenir.
- **Erişilebilir çıktı paylaşılır.** Çağrı başına seçenekler, genel ayarlar ve `ACCESSIBLE`, istemler ve göstergeler için yalnızca eklemeli (append-only) işlemeyi seçer.
- **Doğrulama takılabilir (pluggable) yapıdadır.** İstemler düz bir işlevi veya eşzamanlı ya da eşzamansız sonuçlara sahip herhangi bir [Standard Schema](https://standardschema.dev) doğrulayıcısını kabul eder. Bkz. [İstemler](./prompts.md#validation).

## Xec Betiklerinde Kullanım {#use-in-xec-scripts}

Xec betikleri, kiti yüklemeden edinir — `kit` geneli olarak ve renkler için `prism` üzerinden kullanılabilir:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Bileşen galerisini çalıştırma {#run-the-component-gallery}

Her Kit örneği, paketi derlemeden depo kökünden Bun ile çalıştırılabilir:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[21 örneklik galeri](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) istemleri, doğrulamayı, tamamlamayı, tabloları, akışı, temaları ve iptali kapsar. Çalışma alanı örnekleri herkese açık kaynak girdisini içe aktarır; kurulu uygulamalar `@xec-sh/kit` paketini içe aktarır. Örnekler durumu bellekte tutar ve yapay değerler kullanır; altyapı dağıtmazlar.

Kit'in terminal renk yardımcısının adı `prism` şeklindedir. Bu belgeleme web sitesini işlemek için kullanılan Omnitron Prism React tasarım sisteminden ayrıdır.

## Ayrıca Bakınız {#see-also}

- [İstemler](./prompts.md)
- [Bileşenler](./components.md)
- [Tablolar](./table.md)
- [Renkler ve Temalandırma](./theming.md)
