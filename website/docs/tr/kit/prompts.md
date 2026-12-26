---
title: "İstemler (Prompts)"
description: "Doğrulama ve iptal desteğine sahip metin, seçim, onay ve tarih istemleri"
slug: "/tr/docs/kit/prompts"
locale: "tr"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# İstemler (Prompts) {#prompts}

Her istem bir promise döndürür. Ctrl-C, Escape ve iptal edilmiş bir `signal`, `CANCEL_SYMBOL` ile çözümlenir. Değeri kullanmadan önce `isCancel` ile kontrol edin. İşleme, geri çağırma veya akışlardan kaynaklanan hatalar terminal temizliğinden sonra promise'i reddeder.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Tek satırlık giriş.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Seçenekler: `message` (zorunlu), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Çok satırlı giriş. `Enter` yeni bir satır ekler; girişin sonunda iki kez `Enter` tuşuna basmak gönderir.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

`showSubmit: true` ayarlandığında düzenleyicinin altında bir `[ submit ]` düğmesi görüntülenir: `Tab` düğmeye odaklanır, düğme üzerindeyken `Enter` gönderir ve düzenleyici içindeki `Enter` her zaman yeni satır ekler.

Seçenekler: `text` ile aynı tüm seçenekler ve ek olarak `showSubmit` (varsayılan `false`).

## confirm {#confirm}

Evet/hayır geçişi, ok tuşları veya `y`/`n`.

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

Maskelenmiş giriş.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Bir listeden tekli seçim.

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

Seçenekler salt okunur dizileri kabul eder ve sabit değer (literal) tiplerini korur. Bir dize, sayı veya boolean kendi değerini etiket olarak kullanabilir. Nesneler açık bir `label` gerektirir. Genel yardımcılar her zaman `{ value, label }` sağlayabilir. Devre dışı bırakılmış seçenekler gönderimden ve imleç hareketinden hariç tutulur. `maxItems` görünür pencereyi sınırlar. `initialValue` etkin bir seçeneği önceden seçer. `showInstructions: false` klavye ipucu alt bilgisini gizler.

## multiselect {#multiselect}

Çoklu seçim; `Space` seçimi değiştirir, `Enter` gönderir.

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

Grup başlıkları altında seçenekler sunan çoklu seçim; bir başlığı seçmek tüm grubu seçer.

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

Sabit bir seçenek listesi üzerinde yazarak filtreleme seçimi.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` aynı aramayı çoklu seçimle sunar. `autocomplete({ completeOnTab: true, ... })` Tab tuşuna basıldığında odaklanılan seçeneği arama alanına kopyalar. Herkese açık `path` istemi tamamlamayı varsayılan olarak etkinleştirir. Sıfır, false ve boş dize seçimleri geçerli seçenek değerleri olarak kalır.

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

Seçenekleri daraltmak için bir yol yazın, odaklanılan girdiyi tamamlamak için Tab'a ve göndermek için Enter'a basın.

## selectKey {#selectkey}

Tek bir tuşa basarak yanıtlayın — seçeneğin `value` değeri tuşun kendisidir.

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

Tarih seçici; ok tuşları gün, ay ve yıl arasında hareket eder.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Seçenekler: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Ay adları ve aralık mesajları `updateSettings({ date: { ... } })` üzerinden yerelleştirilir.

## group {#group}

Birden fazla istemi sırayla çalıştırın ve yanıtları tek bir nesnede toplayın. Her girdi önceki `results` değerlerini alır.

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

İptal, sonraki istemlerden önce grubu durdurur. `onCancel` kısmen tamamlanmış `results` nesnesini ve `reason` olarak tam iptal sembolünü alır. Grup eşzamansız bir geri çağırmayı bekler, ardından `CANCEL_SYMBOL` döndürür. Sürecin sonlandırılması sorumluluğu çağırana aittir.

## Doğrulama {#validation}

`text`, `multiline`, `password` ve `date` bir `validate` seçeneği alır: bu ya hata `string`/`Error` (veya kabul etmek için `undefined`) döndüren bir fonksiyon ya da Zod, Valibot veya ArkType gibi bir [Standard Schema](https://standardschema.dev) doğrulayıcısıdır.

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

Doğrulama gönderim sırasında çalışır ve eşzamansız geri çağırmalar ile şemaları kabul eder. İstem bir sonuç beklerken `settings.messages.validating` mesajını gösterir. İptal kullanılabilir kalır ve geç gelen bir sonuç tamamlanmış bir istemi yeniden açamaz.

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

## İptal {#cancellation}

Kullanıcı iptal ettiğinde her istem dışa aktarılan `CANCEL_SYMBOL` ile çözümlenir. `isCancel` tip koruyucusudur:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

İstemler `signal` üzerinden bir `AbortSignal` ve özel `input`/`output` akışları kabul eder. Her tamamlanma yolunda terminal modu, imleç görünürlüğü ve sahip olunan dinleyiciler geri yüklenir. Çağrıdan önce zaten iptal edilmiş bir sinyal, terminal sahipliğini almadan iptal döndürür.

## Erişilebilir çıktı {#accessible-output}

`accessible: true` yalnızca eklemeli (append-only) istem güncellemeleri oluşturur. Terminal kontrol dizilerini kaldırır ve terminal okuyucuları ile dökümler için normal metni korur. Aynı çözümleyici istemler, göstergeler, günlükler ve akışlar tarafından kullanılır.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Çağrı bazlı seçenek genel ayarlara, ardından `ACCESSIBLE` ortam değişkenine göre önceliklidir. Açıkça verilen `false` bu tercihi devre dışı bırakır. Boş, `0` ve `false` ortam değerleri devre dışı olarak ele alınır. Etkileşimli istemler yine de girdi gerektirir. Komut satırı uygulamaları CI ve borular (pipes) için açık bir etkileşimsiz yol seçmelidir.

## Klavye {#keyboard}

Ok tuşları gezinir; `h`/`j`/`k`/`l` her yerde vim takma adları olarak çalışır, `Escape` iptal eder. Ek takma adlar `updateSettings({ aliases: { w: 'up' } })` ile kaydedilir — bkz. [Renkler ve Temalar](./theming.md#global-settings).

## Ayrıca Bakınız {#see-also}

- [Bileşenler](./components.md) - Döndürücüler (spinners), ilerleme çubukları, notlar
- [Tablolar](./table.md) - Statik ve etkileşimli tablolar
- [Renkler ve Temalar](./theming.md) - Tüm istemlerin stilini tek seferde değiştirme
