---
title: "Tablolar"
description: "Statik tablo oluşturma, sıralama ve filtrelemeli etkileşimli gezinme, veri dışa aktarma"
slug: "/tr/docs/kit/table"
locale: "tr"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tablolar {#tables}

`table` veriyi bir kez işler. `interactiveTable` klavye gezintisi, seçim, sıralama, filtreleme ve düzenleme ekler.

## Statik Tablo {#static-table}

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

### Sütunlar {#columns}

Bir sütun `{ key, header }` ile birlikte şunları içerir:

- `width` - pozitif bir tam sayı, `'auto'` veya `'content'`
- `align` - `'left'` (varsayılan), `'center'`, `'right'`
- `format: (value, row) => string` - hücre değerini biçimlendirir
- `style: (text, value, row) => string` - işlenen metni renklendirir (ör. `prism` aracılığıyla bir ANSI dizesi döndürün)
- `ellipsis` - kesildiğinde `...` gösterir
- `priority` - daha yüksek değerler dar çıktılarda sütunun daha uzun süre görünür kalmasını sağlar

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

### Tablo Seçenekleri {#table-options}

- `borders` - `'single'` (varsayılan), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (varsayılan, terminal genişliği), `'auto'` (içeriğe sığdır) veya 0'dan büyük ve en fazla 1 olan bir kesir
- `compact` - yatay hücre dolgusunu kaldırır
- `showHeader` (varsayılan `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (varsayılan) veya `'wrap'`
- `alignment` - tüm sütunlar için varsayılan hizalama
- `maxHeight` - işlenen satır sayısını sınırlar
- `headerStyle` / `cellStyle` - tablo genelinde uygulanan stil fonksiyonları
- `footer` - bir dize veya sütun bazlı alt bilgilerle `{ text, columns }`; fonksiyonlar veriyi alır

Sütun anahtarları benzersiz olmalıdır. Düz başlıklar ve değerler terminal kontrol dizilerinden arındırılır. Biçimlendirme ve stil geri çağırmaları güvenilir görüntüleme çıktısı sağlar. Dışa aktarmalar özgün veriyi korur.

Sütunlar çıktı genişliğini aştığında tablo kaç tanesinin gizlendiğini bildirir. Etkileşimli tablolar sola veya sağa hareket ettikçe odaklanılan sütunu görünür tutar. Yeniden boyutlandırma düzeni yeniden hesaplar. `width: 'auto'` tüm sütunları içerik genişliklerinde işler.

## Etkileşimli Tablo {#interactive-table}

`interactiveTable` aynı veriyi ve sütunları alır, canlı bir görünüm işler ve seçilen satırlarla veya iptal sembolüyle çözümlenir:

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

### Seçenekler {#options}

- `selectable` - `'none'` (varsayılan), `'single'`, `'multiple'`; `initialSelection` `data` içinde sağlanan aynı satır nesnelerini önceden seçer
- `sortable` - sıralamayı etkinleştirir; `initialSort: { key, direction }` sıralı başlar; sütun bazlı `sortable: false` bir sütunu kapsam dışı bırakır
- `filterable` - filtre satırını etkinleştirir; `filterPlaceholder`, `filterColumns` (aranacak anahtarlar) veya `customFilter: (row, query) => boolean`
- `pageSize` - sayfa başına görünür satır sayısı (varsayılan 10)
- `message` - tablonun üstünde istem tarzı bir başlık
- Geri çağırmalar: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - eşzamanlı veya eşzamansız bir geri çağırma ya da bir Standard Schema. Döndürülen bir mesaj tabloyu açık tutar. İptal, doğrulama beklerken de çalışır.

### Tuşlar {#keys}

| Tuş | Eylem |
|-----|--------|
| `↑` / `↓` (veya `k` / `j`) | Satırlar arasında hareket et |
| `PageUp` / `PageDown`, `Home` / `End` | Sayfa ve atlama gezintisi |
| `Space` | Odaklanılan satırın seçimini değiştir |
| `Ctrl+A` | Tümünü seç (`selectable: 'multiple'`) |
| `←` / `→` | Dar görüntü alanının gizlediği sütunlar dahil bir sütuna odaklan |
| `s` | Odaklanılan sütunda sıralamayı artan, azalan ve kapalı arasında döndür |
| `e` | Odaklanılan hücreyi düzenle |
| `Ctrl+U` | Seçimi temizle veya etkin filtre/düzenleyici girdisini temizle |
| `/` veya `Ctrl+F` | Filtre moduna gir; filtrelemek için yazın, `Ctrl+U` temizler, `Escape` çıkar |
| `Enter` | Seçimi gönder |
| `Ctrl+C` / `Escape` | İptal et — promise iptal sembolüyle çözümlenir |

## Dışa Aktarma {#export}

Dışa aktarıcılar `(data, columns, options?)` değerlerini bir dizeye dönüştürür:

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

Kullanılabilir olanlar: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Metin biçimleri sütun `format` fonksiyonlarını uygular; JSON ham değerleri dışa aktarır. `options.columns` dışa aktarmayı sütun anahtarlarının bir alt kümesiyle sınırlar.

## Düzenleme {#editing}

`editable: true` yerinde bir hücre düzenleyicisi açar. `editableColumns` hangi
sütunların düzenleme kabul ettiğini sınırlar, `validateEdit` bir değeri herhangi bir
istem hatası gibi işlenen bir mesajla reddeder ve `onEdit` bir değişiklik onaylandığında tetiklenir:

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

Escape onaylamadan düzenleyiciden çıkar. Enter onaylar. Sayısal ve boolean hücreler geçersiz değerleri reddeder. Başarılı düzenlemeler seçimi, sıralamayı ve filtrelemeyi birlikte günceller ve görünür kaldığı sürece odağı düzenlenen satırda tutar.

## Büyük veri {#large-data}

İşleyici görünür satır penceresini çizer. Filtreleme ve sıralama yüklenen tüm satırlar üzerinde çalışır. Gruplar halinde gelen veriler için, `hasMore` true iken gezinme yüklenen verinin sonuna yaklaştığında `loadMore` çağrılır; daha fazlası mevcut olabileceğinde satır sayacı `N+` gösterir. Boş bir grup döndürmek sonu işaretler. Bu örnek iki bellek içi sayfa kullanır; bir uygulama `loadMore` içinde sonraki grubu getirebilir.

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

Sağlanan sinyali ağ isteklerine iletin. İstem tamamlandığında, iptal edildiğinde veya başarısız olduğunda sinyal iptal edilir. Geç gelen sonuçlar yok sayılır. Yükleyici hataları görünür kalır ve bir sonraki gezinme yüklemeyi yeniden deneyebilir.

`streamToArray` erken durdurulduğunda okuyucusunu serbest bırakır ve kaynağı iptal eder. `asyncIterableToArray` yineleyiciyi kapatır ve verimler (yields) arasında iptali gözlemler. Bekleyen G/Ç'nin durabilmesi için aynı sinyali eşzamansız bir üreticiye iletin. `loadChunked` gerçek sayfa uzunluğu kadar ilerler. `batchAsync` eşzamanlılığı sınırlar, hata durumunda kabulü durdurur ve reddetmeden önce kabul edilmiş işlemlerin bitmesini bekler.

## Dışa aktarma güvenliği {#export-safety}

CSV ve TSV dışa aktarımı `escapeFormulas: true` seçeneğini kabul eder; bu seçenek `=`, `+`, `-` veya `@` ile başlayan
değerlerin başına bir önek ekleyerek elektronik tabloların bunları çalıştırmasını önler.
Varsayılan olarak kapalıdır — bir dışa aktarıcı veriyi sessizce değiştirmemelidir — ve
satırlar güvenilmeyen girdi içerdiğinde açılmaya değerdir.

## Ayrıca Bakınız {#see-also}

- [Bileşenler](./components.md)
- [Renkler ve Temalar](./theming.md)
