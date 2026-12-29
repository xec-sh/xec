---
title: "watch"
description: "Kapsamlı dizinleri izleyin ve komutlar, görevler veya betikler çalıştırın"
slug: "/tr/docs/commands/built-in/watch"
locale: "tr"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Yerel, SSH, Docker veya Kubernetes hedefindeki dosyaları izleyin ve değişiklikler gözlemlendiğinde bir eylem çalıştırın. Oluşturulan dosyalar ve bağımlılıklar ilgili olmadığında, tüm depo yerine küçük bir kaynak dizin kullanın.

## Özet {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argümanlar {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` veya `pods.name`.
- `[paths...]`: izlenecek dizinler; varsayılan olarak geçerli dizindir.

## Seçenekler {#options}

| Seçenek | Anlamı |
| --- | --- |
| `--command <command>` | Seçili hedefte bir kabuk komutu çalıştırır. |
| `--task <task>` | Yapılandırılmış bir Xec görevini çalıştırır. |
| `--script <script>` | Xec üzerinden bir JavaScript veya TypeScript betiği çalıştırır. |
| `--pattern <pattern>` | Bir temel ad deseni dahil eder; tekrarlanabilir. |
| `--exclude <pattern>` | Yolları hariç tutar; anlamı aşağıda açıklanan hedefe bağlıdır. |
| `-d, --debounce <ms>` | Değişiklik patlamasından sonra eylemi geciktirir; varsayılan `300`. |
| `--initial` | İzleyici hazır olduktan sonra bir kez çalıştırır. |
| `--poll` | **Yerel** hedef için dosya sistemi yoklaması kullanır. |
| `--interval <ms>` | Yerel yoklama aralığı veya uzak geri dönüş aralığı; varsayılan `1000`. |
| `-p, --profile <profile>` | Bir yapılandırma profili seçer. |
| `-i, --interactive` | Hedef, yollar ve eylem için istemde bulunur. |
| `-c, --config <path>` | Bir yapılandırma dosyası seçer. |
| `--dry-run` | Başlatmadan seçili hedefi, yolları ve eylemi yazdırır. |
| `--quiet`, `--verbose` | Tanılama çıktısını denetler. |

Tek bir eylem belirtin: `--command`, `--task` veya `--script`.

## Örnekler {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Desen Sözdizimi {#pattern-syntax}

`--pattern`, tam bir göreli yolu değil, bir **temel adı** (basename) eşleştirir. Örneğin `*.ts` veya `config?.json` gibi basit `*` ve `?` desenlerini kullanın. Birden fazla dosya türü için seçeneği tekrarlayın. Küme parantezi genişletmesi ve özyinelemeli yol glob'ları desteklenen bir eşleştirici sözleşmesi değildir.

Güncel kaynak kodunda dosya desenlerindeki `*` ve `?` dışındaki tüm noktalama işaretleri olduğu gibi eşleştirilir. Örneğin `*.ts` deseni `report.ts` ile eşleşir ve `reports` dosyasını atlar.

`src/**/*.ts` gibi yerel bir konumsal yol, `src` izleme kökünü seçer ve son temel ad segmentini özyinelemeli olarak eşleştirir. Açık bir kök ve `--pattern '*.ts'` kullanmayı tercih edin; bu ayrıca taranan kapsamı da netleştirir.

## Hariç Tutma Desenleri {#exclude-patterns}

Yerel izleme için hariç tutmalar düz metin yol parçalarıdır. `node_modules`, `.git`, `dist` veya `.test.` kullanın; `**/*.test.*` yerel bir hariç tutma glob'u değildir.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Uzak hedeflerde hariç tutmalar `inotifywait --exclude` komutuna iletilir ve bu komutun eşleştiricisi düzenli bir ifadedir. `stat` tabanlı uzak geri dönüş mekanizması dosya bazlı hariç tutma olayları sağlamaz.

## Eylem Türleri {#action-types}

Komutlar seçili hedefte çalışır. Betikler, bağlamlarında seçili hedef ve yürütme motoruyla Xec'in betik yükleyicisini kullanır. Görevler, projenin yapılandırılmış görev tanımını kullanır. Başarısız olan bir eylem bildirilir ve izleme devam eder.

## Gecikmeli Tetikleme (Debouncing) {#debouncing}

Sessiz aralıktaki değişiklikler tek bir zamanlanmış eylemde birleştirilir. Daha uzun bir aralık, birden fazla dosyayı kaydederken yapılan işi azaltır:

```bash
xec watch local src --task build --debounce 1000
```

Gecikmeli tetikleme bir derleme zamanlayıcısı değildir: önceki bir eylem hâlâ çalışırken sonraki bir değişiklik yeni bir eylem başlatabilir. Derlemeleri sıralaması veya koordine etmesi gereken iş akışları, bu ilkeyi [Ops iş akışı API'si](../../ops/workflow.md) üzerinden yönetmelidir.

## Yoklama ve Yerel İzleyiciler Karşılaştırması {#polling-vs-native-watchers}

Yerel izleme Node'un `fs.watch` işlevini kullanır ve işletim sistemi bildirimlerine bağlıdır. Bu bildirimlerin güvenilir olmadığı dosya sistemleri için `--poll` seçeneğini seçin. Yoklama, seçili kökleri her aralıkta tarar ve dosya kimliğini, boyutunu ve değişiklik meta verilerini gözlemler; bir yazıcı değişiklik zamanını korusa bile atomik değiştirmeleri algılayabilir.

Yoklama, seçili dosyalarla orantılı dosya sistemi işi gerektirir. İki tarama arasında tamamen oluşturulup silinen değişiklikleri gözlemlemez. Her iki mod da kalıcı bir olay günlüğü değildir.

## Uzak İzleme Uygulaması {#remote-watching-implementation}

SSH, Docker ve Kubernetes hedefleri, hedeflerinin komut yürütme mekanizması üzerinden `inotifywait` çalıştırır. Bu araç kullanılamadığında, uzak kabuk en yüksek dosya değişiklik zamanını karşılaştırmaya geri döner. `--interval` değeri en az bir saniye olacak şekilde tam saniyelere yuvarlanır. GNU ve BSD `stat` desteklenir.

Bu geri dönüş mekanizması, dosya ekleme ve silmelerin kayıpsız bir dizisini değil, dizin düzeyindeki değişiklikleri bildirir; en yüksek değişiklik zamanını değiştirmeyen bir değişiklik algılanmayabilir. `--poll`, yerel FileWatcher arka ucunu seçer ve farklı bir uzak aktarım zorlamaz. Uzak bir izleme işlemi veya bağlantısı başarısız olduğunda otomatik yeniden bağlanma garantisi yoktur.

## Hata Yönetimi {#error-handling}

Yerel izleyici yalnızca tüm kökler kabul edildiğinde hazır hale gelir. Eksik veya okunamayan kökler, hazırlık mesajından veya başlangıç eyleminden önce başarısız olur. Sonraki bir izleyici hatası veya beklenmeyen kapanma, ön plan komutunu başarısız kılar ve izleme kaynaklarını serbest bırakır. Eylem hataları ayrıdır: izleyici gözlemlemeye devam ederken bunlar günlüğe kaydedilir.

## Sinyal Yönetimi {#signal-handling}

İlk `SIGINT` veya `SIGTERM` sinyali komutu iptal eder ve sahip olduğu eylemlerin ve izleyici temizliğinin tamamlanmasını bekler. Xec geçen temizlik süresini bildirir. İkinci bir sonlandırma sinyali açıkça çıkışı zorlar; bu durum temizliğin eksik kalmasına yol açabilir. `SIGUSR1` yapılandırma yeniden yükleme işleyicisi yoktur.

## Çıkış Kodları {#exit-codes}

Çıkış durumu `SIGINT` sonrasında `130` ve `SIGTERM` sonrasında `143` olur. Başarılı bir deneme çalıştırması `0` döndürür; izleyici kurulumu veya çalışma zamanı hataları, eksik bir yol için `10` ve izin reddi için `11` dahil olmak üzere paylaşılan [CLI çıkış kodlarını](../cli-reference.md#exit-codes) kullanır.

## Yapılandırma {#configuration}

Komut varsayılanları `.xec/config.yaml` içindeki `commands.watch` altına aittir:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Programatik İzleme {#programmatic-watching}

Paylaşılan izleyici `@xec-sh/loader/watch` üzerinden kullanılabilir. Varsayılanları CLI'dan farklıdır: `200` ms gecikmeli tetikleme, yalnızca betik uzantıları ve `node_modules`, `.git`, `dist`, `coverage` ile `.turbo` için hariç tutmalar. Her dosya türünü gözlemlemek için `extensions: []` ayarlayın. `ignore` düz metin yol parçaları içerir.

Güncel kaynak kodunda hem yerel dosya sistemi bildirimleriyle hem de düzenli yoklamayla çalışan izleyiciler bu parçaları seçilen her kök dizine göre göreli yollarda arar. Örneğin `dist/src` dizinini açıkça seçerseniz varsayılan filtreler `dist/src/index.ts` dosyasını kapsar ve `dist/src/dist/generated.ts` dosyasını dışarıda tutmaya devam eder.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

`start()` çağrısından önce dinleyicileri ekleyin. `ready`, seçilen her kökün izlendiği anlamına gelir; `error` izleyiciyi kapatır ve `close` bu yaşam döngüsü sınırını bildirir. Olaylar mutlak bir `path` ve izleme köküne göre bir `relativePath` içerir. `persistent` varsayılan olarak `true` değerindedir; yalnızca işlemi canlı tutmaması gereken bir arka plan izleyicisi için `false` kullanın. `close()` eşgüçlüdür (idempotent). Zaten başlatılmış bir izleyiciyi başlatmak yinelenen abonelik oluşturmaz; kapatılmış bir izleyici yeniden başlatılamaz.

Başlangıç derlemesi çağırana aittir. İzleyici yapay bir başlangıç dosya değişikliği üretmez veya eşzamansız olay işleyicilerini sıraya koymaz.

## İlgili Komutlar {#related-commands}

- [run](run.md): betikleri ve görevleri çalıştırın.
- [on](on.md): SSH ana bilgisayarlarında komut çalıştırın.
- [in](in.md): konteynerlerde veya pod'larda komut çalıştırın.
- [logs](logs.md): hedef günlüklerini inceleyin.
