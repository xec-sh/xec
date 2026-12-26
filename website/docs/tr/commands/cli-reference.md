---
title: "CLI Başvuru Kılavuzu"
description: "Yüklü komut sözdizimi, seçenek kapsamı, ortam ve hata sözleşmeleri"
slug: "/tr/docs/commands/cli-reference"
locale: "tr"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI Başvuru Kılavuzu {#cli-reference}

Örneğin `pnpm exec xec` gibi projeye sabitlenmiş CLI'yı kullanın. Aşağıdaki örnekler bu kurulumu varsayar. Yerleşik komut adları ve takma adlar `apps/xec/src/utils/command-manifest.ts` içinde bildirilmiştir; her komut kendi yerel seçenek şemasına sahiptir.

## Özet {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Bir görev kısayolu (`xec check`) yalnızca hiçbir kayıtlı komut bu ada sahip olmadığında kullanılabilir. `deploy`, `build` ve `test` yerleşik iş akışları değil, proje tanımlarıdır. Kullanmadan önce projedeki yardım bilgilerini veya görev tanımlarını kontrol edin.

## Genel seçenekler {#global-options}

| Seçenek | Anlamı |
| --- | --- |
| `-h, --help` | Kök veya seçili komut yardımını gösterir |
| `-V, --version` | Yüklü CLI sürümünü gösterir |
| `--cwd <path>` | Keşif ve yürütmeden önce çalışma dizinini ayarlar |
| `-v, --verbose` | Ayrıntılı tanılamayı etkinleştirir |
| `-q, --quiet` | Xec'in zorunlu olmayan sunum çıktılarını bastırır |
| `--no-color` | Renkli sunumu devre dışı bırakır |
| `-e, --eval <code>` | Xec'in betik çalışma zamanında kodu değerlendirir |
| `--repl` | Etkileşimli betik çalışma zamanını açar |

### Seçenek kapsamı {#output-control}

Kök seçenekleri komut sözcüğünden önce yerleştirin. Kısa bayraklar bir komut içinde farklı bir anlama sahip olabilir: kökte `-v` ayrıntılı çıktı anlamına gelirken `logs -v` filtresini tersine çevirir. Sessiz mod, proje kodunun yaydığı rastgele çıktıları bastıramaz.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Açık yerel yürütme için `xec -- <executable> [arguments]`, her argümanı veri olarak korur. Boşluklar, tırnak işaretleri, dolar işaretleri ve kabuk işleçleri yeniden yorumlanmaz. Amaçlanan işlem buysa, örneğin POSIX üzerinde `xec -- sh -c 'printf "%s\\n" hello | wc -l'` gibi bir kabuğu açıkça isteyin. Geçerli kaynak kod, bu biçim için proje komutu/yapılandırma keşfini atlar ve hiçbir zaman bir ana bilgisayar, konteyner veya pod tahmininde bulunmaz. Uzak yürütme için `on` veya `in` kullanın. Bu argv ve keşif düzeltmeleri npm 0.12.0 sürümünden daha yenidir.

## Komut seçenekleri {#command-options}

Yüklü şema için `xec <command> --help` ve alt komut yardımını kullanın. `--config`, `--profile`, `--dry-run` ve `--output` kök bayraklar değildir. Destekleri ve kapsamları seçilen işleme aittir.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Eşzamanlılık {#parallel-execution}

`copy` tam olarak iki uç nokta alır ve `--timeout` seçeneğine sahip değildir. `on`, `--parallel` verilmediği sürece sıralıdır; eşzamanlılık sınırı varsayılan olarak 10'dur. `copy`, paralel kopyalama istendiğinde 4 sınırını kullanır. Sınırlar doğrusal hızlanma garantisini değil, eşzamanlı işi tanımlar.

### Betikler {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Görev parametreleri {#3-task-execution}

Görev örnekleri, `message` parametresine sahip bildirilmiş bir `hello` görevi gerektirir. Bilinmeyen betik argümanları iletilir; görev parametreleri adlandırılmış olmalıdır ve görev tanımına göre doğrulanır. `profile` adlı bir görev parametresi profil seçici değildir. Görev yapılandırmasını `XEC_PROFILE` ile seçin.

Bir `.ts`, `.js` veya `.mjs` dosyası doğrudan da çağrılabilir. Betik; `args`, `argv`, `$` ve belgelenen betik yardımcı programlarıyla yerel olarak çalışır. Kabuk komutlarının nerede çalışacağını yürütme motoru seçer. TypeScript dönüştürmesi Xec'in yükleyicisini kullanır; ayrı bir `tsx` veya `ts-node` önyüklemesi gerekmez.

### Dinamik komutlar {#5-dynamic-commands}

Proje `.xec/commands/` altındaki komutların sahibidir. Dışa aktarılan kayıt işlevi, yerel Commander programını alır. Doğrulamayı ve yardımı bu şemaya koyun ve eylem içinde genel Core/Ops API'lerini çağırın. Dinamik bir komut güvenilen program kodudur ve modül yüklemesi sırasında bile etkilere sahip olabilir; `--help` veya özel bir `--dry-run` bayrağı genel bir korumalı alan değildir.

## Yapılandırma önceliği {#configuration-precedence}

Düşükten yükseğe yapılandırma katmanları şunlardır: yerleşik temel yapı, genel dosya, proje dosyası, ek `XEC_CONFIG` dosyası, `XEC_*` değerleri, etkin profil. Açık komut seçenekleri daha sonra sahip CLI komutu tarafından uygulanır. Görev parametreleri ayrı bir çağrı ad alanıdır.

### CLI ve komut varsayılanları {#1-command-line-options}

Geçerli kaynak kod, komut varsayılanlarını o komutun gerçek şemasından çözümler: açık CLI değerleri yapılandırmaya göre, yapılandırma ise ayrıştırıcı varsayılanlarına göre önceliklidir. Açık `false`, `0` ve boş dizeleri korur ve bilinmeyen anahtarları reddeder. Bu düzeltmeler npm 0.12.0 sürümünde yoktur; o sürümde kritik değerleri açıkça geçirin. Bkz. [yapılandırma alanları](../configuration/config-file.md#commands-section).

## Ortam değişkenleri {#environment-variables}

| Değişken | Anlamı |
| --- | --- |
| `XEC_HOME_DIR` | `~/.xec` yerine genel yapılandırma dizini |
| `XEC_CONFIG` | Proje dosyasının üzerinde ek yapılandırma dosyası |
| `XEC_PROFILE` | Etkin yapılandırma profili |
| `XEC_COMMANDS_PATH` | Ek dinamik komut dizinleri |
| `XEC_DEBUG` | İlgili alt sistemde ek tanılama |
| `XEC_NO_INTERACTIVE` | İskele istemlerini devre dışı bırakır; terminal dışı çalıştırmalar da istemde bulunamaz |
| `NO_COLOR`, `FORCE_COLOR=0` | Standart renk denetimleri |

Yol geçersiz kılmaları küçük harfe dönüştürme kullanır ve her alt çizgiyi bir noktayla değiştirir: `XEC_VARS_APP_NAME=web`, `vars.app.name = 'web'` anlamına gelir. Değerler dize olarak kalır. `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` veya `XEC_VERBOSE` adında evrensel yürütme denetimleri yoktur. Komutun gerçek seçeneklerini veya hedef/görev ayarlarını kullanın.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Bu atamalar POSIX kabuk sözdizimini kullanır. Windows'ta çağıran kabuğun sözdizimini kullanarak işlem ortamı değişkenlerini ayarlayın; Xec ana bilgisayar kabuğunu yeniden yazmaz.

## Önizleme ve makine çıktısı {#preview-and-machine-output}

Desteklenen bir deneme çalıştırması (dry run), etkiyi yürütmeden neyin bilindiğini belirlemelidir. Geçerli kaynak kod, deneme çalıştırması sırasında yapılandırma komutu ikamesini reddeder; betik/eval önizlemeleri programı değerlendirmez ve bu nedenle etkilerini sıralayamaz. `new`, `--dry-run` bayrağının arkasında dosya yazmak yerine desteklenmeyen önizlemeleri açıkça reddeder. Bu korumalar npm 0.12.0 sürümünden daha yenidir.

Yapılandırılmış çıktıyı yalnızca komutun yapılandırılmış bir sonuç tanımladığı yerlerde kullanın. `xec config --output json validate` komutu `valid`, `errors` ve `warnings` döndürür. Renkli metni bir dağıtım makbuzu olarak ayrıştırmayın veya genel bir çıktı bayrağının bir proje betiğinin yazdırdığı her şeyi serileştirdiğini varsaymayın.

### Çalışma alanı sürümü {#workspace-release}

[Komutu kaydettikten](../ops/release.md#use-the-library-in-another-workspace) sonra `pnpm exec xec release --help` komutunu çalıştırın. Her çağrıda tek bir işlem seçin.

| İşlem | Onay ile etkisi |
| --- | --- |
| `--list-packages` | Genel envanteri bağımlılık sırasıyla yazdırır. Sürüm veya onay gerekmez. |
| `--prepare` | Sürümleri işler, derler, arşivleri doğrular ve yerel etiketi oluşturur. Önbelleğe alınmış bağımlılıklar için `--offline` ekleyin. |
| `--push` | Yapılandırılmış dalı ve tam etiketi atomik olarak iter. |
| `--ship` veya `--resume` | Yapılandırılmış itme CI'sını gerektirir, kayıt defteri yüklemelerini uzlaştırır ve GitHub'ı doğrular. `--managed-registry` seçeneğini yalnızca Omnitron yayımı için ekleyin. |
| `--github-only` | Mevcut tüm yüklemeleri doğrular ve GitHub'ı kurtarır. Yalnızca bu işlem `--workspace <path>` kabul eder. |

Başında `v` olmadan tam bir sürüm belirtin. Yerel bir plan için `--dry-run`, seçilen işlemi gerçekleştirmek için `--yes` kullanın. Plan uzak servisleri sorgulamaz. Gönderme ve kurtarma girişimleri boyunca aynı [not temelini](../ops/release.md#changelog-and-release-notes) koruyun.

## Çıkış kodları {#exit-codes}

Paylaşılan hata işleyicisi tanınan hataları aşağıdaki gibi eşler. Yerel ayrıştırıcı hataları, düz fırlatılan hatalar ve açık proje çıkış kodları başka kaynaklara sahip olabilir; tek başına `1` kodu bir işlemin uzak sonucunu sınıflandırmaz.

| Kod | Anlamı |
| --- | --- |
| 0 | Komut başarıyla tamamlandı |
| 1 | Genel veya sınıflandırılmamış hata |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | `SIGINT` / `SIGTERM` iptali |

Tamamlanan bir alt komut, sessiz mod dahil olmak üzere sıfır olmayan çıkış kodunu korur. Başarılı bir doğrudan komut için stdout ve stderr akışlarını ve boşluklarını korur; sessiz mod yakalanan her iki akışı da bastırır. Başarısız komutlar tanılama için stderr kullanır. Geçerli kaynak kod, 16 KiB ile sınırlandırılmış, yakalanan her akışın sansürlenmiş bir önizlemesini içerir ve kesilmeyi açıkça işaretler. JSON/YAML hataları mevcut olduğunda `exitCode`, `signal`, `stdout`, `stderr` ve `outputTruncated` alanlarını korur; hata ayıklama modu bu belgenin etrafına metin eklemez. İç içe komut nedenleri de aynı önizlemeyi kullanır. Bu, npm 0.12.0 sürümündeki eksik çıktı/durum sorununu giderir. Sınır, Core sonuç yakalama sözleşmesi için değil, tanılama görünümü için geçerlidir.

### İptal {#cancellation}

Geçerli kaynak kod, ilk sonlandırma sinyalinde sahip yürütme kapsamını iptal eder ve temizliğini bekler. İşlemin kendi son süreleri yine de geçerlidir. İkinci bir sinyal çıkışı zorlar ve eksik temizliği bildirir. Bu koordineli iptal yolu yayımlanan 0.12.0 sürümünden daha yenidir.

Beklenen temizliği atlayan `process.exit()` yerine bir betikten değer döndürmeyi veya hata fırlatmayı tercih edin. Yerel iptal veya aktarım kaybı, uzak bir değişikliğin geri alındığını kanıtlamaz. Yeniden denemeden önce hedef durumu uzlaştırın.

## Sorun Giderme {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

`<command>` yerine tanılama yaptığınız komutu yazın. Yüklü sürümü ve yardımını proje kilit dosyasıyla karşılaştırın. Yalnızca komut ayrıştırmasını tanılamak için paylaşılan bir önbelleği silmeyin veya servisleri yeniden başlatmayın.

### Performansı ölçme {#performance-profiling}

Bir gecikme raporu için komutu, yüklü sürümü, çalışma zamanını, platformu, soğuk/sıcak önbellek durumunu ve tekrarlanan zamanlamaları kaydedin. SSH el sıkışmaları, modül derlemesi veya proje keşfi için evrensel bir milisaniye veya bellek garantisi yoktur.

## Ayrıca Bkz. {#see-also}

- [Komut arayüzü seçimi](./overview.md)
- [Yapılandırma dosyaları](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Özel komutlar](./custom/creating-commands.md)
- [Taşınabilir betikler](../introduction/portable-scripts.md)
