---
sidebar_label: "Basit Görevler"
title: "Komut ve Betik Görevleri"
description: "Tek bir komutu veya betiği açık parametreler, hedefler ve çalıştırma varsayılanlarıyla yapılandırma"
slug: "/tr/docs/configuration/tasks/simple-tasks"
locale: "tr"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Basit Görevler {#simple-tasks}

Basit bir görev tek bir kabuk komutunu veya tek bir betik dosyasını adlandırır. İhtiyacınız olan davranış araçta zaten mevcutsa bir komutla başlayın; işlem tipli veri, dallanma veya açık kurtarma gerektiriyorsa bir betik kullanın.

Burada açıklanan güvenlik ve devralma düzeltmeleri **Xec 0.13.0** sürümünde yer almaktadır.
Kurulu bir sürümde parametreleri veya deneme çalıştırmasını (dry-run) kullanmadan önce [yayımlanan 0.12.0 sınırı](./overview.md#version-boundary) bölümünü okuyun.

## Komut Görevleri {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` güvenilir kabuk kaynağıdır. Borular (pipes) ve yönlendirmeler gibi operatörler
bu kaynağa aittir; `|`, `;` veya `$()` içeren bir parametre, güçlendirilmiş çalıştırıcıda aynı
yetkiyi elde etmez. Keyfi program argümanları için betikler
Core'un `shell: false` API'sini kullanabilir.

## Görev Özellikleri {#task-properties}

| Özellik | Sözleşme |
| --- | --- |
| `description` | Görev incelemesinde gösterilen yardım metni |
| `command` veya `script` | Tam olarak bir çalıştırılabilir biçim |
| `target` | Yapılandırılmış veya çözümlenebilir tek bir hedef referansı |
| `targets` | Yalnızca bir komut görevi için birbirinden farklı hedef referansları |
| `maxConcurrent` | Komut dağıtımını (fan-out) sınırlayan pozitif tam sayı; varsayılan 8 |
| `workdir` | Komutların çalıştırma hedeflerindeki çalışma dizini |
| `env` | İlgili hedefe iletilen açık ortam değişkenleri |
| `timeout` | Komut başına milisaniye veya `ms`/`s`/`m`/`h` dizesi; sıfır süre sınırını devre dışı bırakır |
| `params` | Adlandırılmış parametre tanımları ve doğrulaması |
| `private` | Normal listelemeden gizler; çalıştırmayı kısıtlamaz |

Bir çağıran, görev, hedef veya çalıştırıcı varsayılanı sağlamadığı sürece yedek komut zaman aşımı 60 saniyedir. Görev tanımında birimsiz sayısal bir dize milisaniye cinsindendir; açık birimler yapılandırmanın incelenmesini kolaylaştırır.

## Hedef Belirleme {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Referans, komutun nerede çalışacağını seçer. Yerel çalışma kopyasını
o makineye kopyalamaz, bağımlılıkları yüklemez veya erişim izni vermez. SSH, tanımlı
ana bilgisayar anahtarı (host-key) ve kimlik doğrulama politikasını kullanır.

Birden fazla makine için `targets` bir joker karakter dizesi değil, açık referanslardan oluşan bir listedir:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Referans verilen her iki ana bilgisayar da proje yapılandırmasında bulunmalıdır. Çalıştırma başlamadan önce tüm hedefler çözümlenir. Başlatılan işlemler, biri başarısız olsa bile beklenir; kısmi bir dağıtım başarısızlık olarak raporlanır. Hedef başına kurtarma için ayrı görevler kullanın.

## Ortam Değişkenleri {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

Öncelik sırası hedef, görev, adım ve ardından açık çağıran ortamıdır. Yerel
`process.env`, `${env.NAME}` çözümlemesi için kullanılabilir ancak bir SSH ana bilgisayarına, konteynere veya pod'a otomatik olarak kopyalanmaz. Yalnızca uzak işlemin ihtiyaç duyduğu değerleri sağlayın. Kimlik bilgileri komut argümanlarında veya örneklerde yer almamalıdır.

## Parametreler {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` projenin kendi rapor programıdır; Xec tarafından sağlanmaz.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

Doğrulama; dize desenleri, sayı sınırları, dizi öğe/sayı sınırları, zorunlu parametreler ve varsayılanlarla birlikte `string`, `number`, `boolean`, `array` ve `enum` tiplerini destekler.
Görev parametreleri adlandırılmıştır. Noktalı CLI adları nesne oluşturucu değil, düz anahtarlardır;
program yapılandırılmış girdi gerektiriyorsa bir JSON değeri geçirin.

## Betik Görevleri {#script-tasks}

Bir `script` değeri bir dosyaya işaret eder. Satır içi JavaScript içermez:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Dosya, betik yükleyicisi aracılığıyla yerel Xec sürecinde çalışır. Bir görev betiğinde,
`$target` seçilen hedefi ve komut varsayılanlarını sağlar. Yalın `$` ise
normal Core motoru olarak kalır. JavaScript dosya sistemi çağrıları ve HTTP istekleri hâlâ yerel olarak çalışır.

`workdir`, `env` ve `timeout`, `$target` aracılığıyla komutları yapılandırır; bunlar
süreç çapında değişiklikler veya betiğin kendi CPU'su, zamanlayıcıları ya da ağ çağrıları için bir zaman aşımı değildir. Kesin bir süreç süre sınırına ihtiyaç duyan bir programı bir komut görevinin arkasına koyun.

## Hata Yönetimi {#error-handling}

Sıfır olmayan bir komut çıkışı görevi başarısız kılar ve çıkış kodunu korur. Görev düzeyinde
`onError.command` açık bir temizleme komutu çalıştırabilir; `onError.emit` ise API aboneleri için yerel bir
çalıştırıcı olayı yayınlar. Bu harici bir olay aracısı değildir. Güçlendirilmiş `main` dalında `onSuccess` altındaki aynı alanlar başarı sonrasında çalışır.

Asıl hata görünür kalır. Hata işleyicisi de başarısız olursa her iki neden de
korunur. Yapılandırma hataları hata işleyicilerini çalıştırmaz. Kısmen tamamlanmış bir dağıtımın geri alındığının kanıtı olarak genel bir temizleme komutunu kullanmayın.

## Ayrıca Bakınız {#see-also}

- [Görev sözleşmesi ve sürüm sınırı](./overview.md)
- [Çok adımlı görevler](./multi-step-tasks.md)
- [Yapılandırma değişkeni yerine koyma](../variables/overview.md)
- [Core şablon değişmezleri](../../core/execution-engine/template-literals.md)
