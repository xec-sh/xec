---
title: "Yapılandırma Dosyası Yapısı"
description: "Yapılandırma alanları, kaynak önceliği ve uygulanan çalışma zamanı sınırları"
slug: "/tr/docs/configuration/config-file"
locale: "tr"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Yapılandırma Dosyası Yapısı {#configuration-file-structure}

Proje dosyası yeniden kullanılabilir değerleri, yürütme hedeflerini ve görevleri tanımlar. Biçim sürümü `version: '1.0'` şeklindedir; yüklü Xec paket sürümünden bağımsızdır. `name` ve `description` isteğe bağlı üst verilerdir.

## Dosya konumu {#file-location}

Çalışma dizininden başlayarak keşif mekanizması; önce `.xec/config.yaml` veya `.xec/config.yml` içeren en yakın üst dizini, ardından `workspaces` içeren en yakın `package.json` dosyasını, sonra da en yakın `.git` kökünü tercih eder. Hiçbiri bulunamazsa çalışma dizinine geri döner.

Seçilen kök dizin içinde `.xec/config.yaml` ve `.xec/config.yml`, kök düzeyindeki `xec.yaml` ve `xec.yml` dosyalarından önce gelir. Çalışma dizini kökten farklıysa, çalışma dizininin `.xec` adayları da kök düzeyindeki dosyalardan önce kontrol edilir. İlk bulunan proje dosyası kullanılır; bu adayların tümü birleştirilmez.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Açık bir `--config` seçeneği, bu seçeneği destekleyen bir komut için proje keşfinin yerini alır. `XEC_CONFIG` ise keşfedilen yapılandırmaya daha yüksek öncelikli bir dosya ekler. İkisi de global, ortam veya profil katmanlarını kaldırmaz.

## Kök yapı {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Dosya biçimi {#file-format}

UTF-8 YAML kullanın ve dize olarak kalması gereken değerleri tırnak içine alın. İki boşluklu girintileme, eşlemelerin okunabilirliğini korur. Yinelenen eşleme anahtarlarından kaçının: bunlar ayrı yapılandırma katmanlarını temsil edemez.

## Değişkenler {#variables-section}

Değişkenler yeniden kullanılabilir yapılandırma verileridir: dizeler, sayılar, mantıksal değerler (boolean), diziler ve iç içe nesneler.

### Değer yerleştirme (Interpolation) {#variable-interpolation}

| Referans | Anlam |
| --- | --- |
| `${vars.app.name}` veya `${app.name}` | Bir yapılandırma değişkeni |
| `${env.HOME}` | Bir süreç ortam değişkeni |
| `${env.DEPLOY_ENV:staging}` | Sabit geri dönüş değerine sahip ortam değişkeni |
| `${params.message}` | İlgili çağrı için çözümlenen bir görev parametresi |
| `${secrets.api_key}` veya `${secret:api_key}` | Seçili gizli bilgi (secret) sağlayıcısından alınan bir değer |
| `${cmd:git rev-parse --short HEAD}` | Yükleme zamanındaki bir kabuk komutundan kırpılmış stdout |

Geri dönüş ayırıcısı Bash'in `:-` sözdizimi değil, `:` karakteridir. Çözümlenemeyen bir referans başarısız olur; sessizce boş bir değerle değiştirilmez. Ayrılmış ad alanları oldukları için bir yapılandırma değişkenine `env`, `params`, `cmd` veya `secret` adını vermeyin.

### Komut ikamesi {#command-substitution}

Bir komut referansı yürütülebilir bir yapılandırmadır. Dosyayı [yapılandırma güveni](../commands/built-in/config.md#configuration-trust) ile yüklemeden önce tam dosyanın kendisini inceleyip onaylayın. Başarısız olan bir komut yüklemeyi başarısız kılar. `ConfigurationManager` üzerinden kaydetme işlemi, çözümlenmiş gizli bilgileri veya stdout çıktısını diske yazmak yerine özgün şablonu korur.

Mevcut kaynak kodu parametreleri, ortam geçersiz kılmalarını, gizli bilgileri ve komut stdout çıktısını uç (terminal) veri olarak ele alır; bunları yeni şablonlar olarak özyinelemeli biçimde değerlendirmez. Bu güvenlik düzeltmesi, yayımlanmış 0.12.0 sürümünden daha yenidir. Sürüm yükseltene kadar, değer yerleştirilen kabuk komutu tanımlarına güvenilmeyen değerler beslemeyin.

## Hedefler {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Bunlar bildirimlerdir; bu örnek ana bilgisayarı, konteyneri veya podu oluşturmaz. Başka bir hedef aynı kısa ada sahip olabileceğinde `hosts.staging` gibi tam nitelikli referanslar kullanın. SSH yapılandırması için alan adı `user` şeklindedir; programatik Core API ise `username` kullanır. Bağlanmadan önce doğrulanmış ana bilgisayar anahtarını inceleyin.

Yürütme zaman aşımını `targets.defaults.timeout` içine veya ilgili göreve koyun. Kök düzeyinde `timeout` veya `XEC_TIMEOUT` yürütme ayarı yoktur. Bağdaştırıcıya özgü varsayılanlar `targets.defaults.ssh`, `.docker` veya `.kubernetes` altında yer alır; desteklenen alanlar için [hedef referansına](./targets/overview.md) bakın.

## Görevler {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Bir görev tek bir komut, tek bir betik veya bir adım listesi kullanır. Adımlar komutları, betikleri veya başka bir adlandırılmış görevi çalıştırabilir. Rastgele bir YAML anahtarından desteklenmeyen bir yetenek olduğu çıkarımı yapılmamalıdır: zamanlama, görev önbelleğe alma, olay kancaları (hooks) ve otomatik geri alma, yapılandırma görev yürütücüsü tarafından uygulanmaz. Mevcut kaynak kodu, daha önce kabul edilen bu bildirimleri açıkça reddeder.

Görev ve adım varsayılanları, paralel dağıtım (fan-out), iptal ve hata politikaları [görev rehberinde](./tasks/simple-tasks.md) ayrıntılı olarak açıklanmıştır. Bir betik, Ops üzerinden daha zengin bir iş akışı uygulayabilir. Bir kurtarma komutu, kurtarmanın başarılı olduğunun kanıtı değildir; başarı bildirmeden önce son koşulu doğrulayın.

## Profiller {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Bir profil `vars` ve `targets` alanlarını geçersiz kılar. Bir profili `XEC_PROFILE=staging` ile, kütüphanenin `profile` seçeneğiyle veya bir CLI komutunun tanımlı `--profile` seçeneğiyle seçin. Bu evrensel bir kök bayrak değildir; `xec run` komutu `XEC_PROFILE` kullanır. Ayrı bir `.xec/profiles/staging.yaml` dosyası, `profiles:` sarmalayıcısı olmadan profil gövdesini içerir. Miras alınan profiller mevcut olmalıdır; aralarındaki ilişkiyi açık tutun.

## Komut varsayılanları {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Mevcut kaynak kodu bunları, CLI'ı ayrıştıran aynı Commander seçenek ağacına karşı doğrular. Kurallı komut adlarını (`cp` değil `copy`), deve hörgücü (camelCase) seçenek adlarını ve gerçek iç içe alt komut adlarını kullanın. Yapılandırılmış değerler ayrıştırıcı varsayılanlarını geçersiz kılar; `false`, `0` ve boş dize dahil olmak üzere açık CLI değerleri kazanır. Bilinmeyen anahtarlar, sahip olan işlem başlamadan önce hata verir.

Bu bölümü tüketen komutlar `on`, `in`, `copy`, `forward`, `watch`, `logs` ve `docker` komutlarıdır. `config`, `profile`, `dryRun` ve `output` gibi çağrı denetimleri komut satırından seçilmelidir. Genel bir `commands.defaults` yakalayıcısı yoktur. Bu öncelik ve doğrulama düzeltmeleri npm 0.12.0 sürümünde yer almaz; o sürümde kritik seçenekleri açıkça geçirin ve etkin davranışı doğrulayın.

## Betikler {#scripts-section}

Mevcut şema `scripts.env`, `scripts.globals` ve `scripts.sandbox` alanlarını içerir, ancak betik yükleyicisi bu denetimleri uygulamaz. `profile.env` de `scripts.env` alanını besler ve süreçleri yapılandırmanın güvenilir bir yolu değildir. Bunların hiçbirini güvenlik sınırı olarak kullanmayın.

Süreç değerlerini betik içinde veya bir görev/hedef `env` eşlemesinde açıkça ayarlayın. Modülleri açıkça içe aktarın. Yalıtım için gerçek bir konteyner veya başka bir yürütme sınırı kullanın ve kısıtlamalarını doğrulayın.

## Gizli Bilgiler {#secrets-section}

```yaml
secrets:
  provider: env
```

Uygulanan sağlayıcılar `local`, `env` ve `git` şeklindedir. Ortam sağlayıcısı varsayılan olarak `SECRET_*` değişkenlerini okur. Yerel sağlayıcı şifrelenmiş gizli bilgileri depolar; depolamasını [secrets komutu](../commands/built-in/secrets.md) üzerinden yapılandırın. `vault`, `aws-secrets`, `1password` ve `dotenv` gibi bildirilen adların bir uygulaması yoktur ve reddedilirler.

Sağlayıcı yapılandırması genel değişken yerleştirmeden önce seçilir; sağlayıcı kurulumu içindeki bir `${...}` ifadesinin zaten çözümlenmiş olduğunu varsaymayın. Sağlayıcıya API'sinin gerektirdiği somut yapılandırmayı verin.

## Desteklenmeyen uzantılar {#extensions-section}

Yayımlanmış 0.12.0 sürümü bir `extensions` dizisini kabul ediyor ancak ondan hiçbir şey yüklemiyordu. Mevcut kaynak kodu bu şemayı kaldırır ve başlatma veya komut ikamesinden önce bu anahtarı reddeder. Yerel bir komutu `.xec/commands/` içine koyun, bir betikten normal bir paketi içe aktarın veya görevleri doğrudan bildirin. Bir uzantı bildirimi veya uzantı yükleme yaşam döngüsü yoktur.

## Yapılandırma önceliği {#configuration-precedence}

| Öncelik, düşükten yükseğe | Kaynak |
| --- | --- |
| 1 | Yerleşik temel çizgi |
| 2 | Global yapılandırma |
| 3 | Proje dosyası veya açık `--config` dosyası |
| 4 | Ek `XEC_CONFIG` dosyası |
| 5 | `XEC_*` yol tabanlı geçersiz kılmalar |
| 6 | Etkin profil |

Örneğin, `XEC_VARS_APP_NAME=web` ifadesi `vars.app.name` konumuna `web` dizesini yazar. Tüm alt çizgiler yol bileşenlerini ayırır; bu mekanizma bir anahtarda düz bir alt çizgi karakterini yazamaz. Görev parametreleri ayrı çağrı verileridir. Mevcut kaynak kodu ayrıca, incelenmiş yapılandırma dosyaları yerine ortam yolları aracılığıyla sağlanan yürütülebilir görev/profil tanımlarını da reddeder.

## Doğrulama {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI, yapılandırmayı ve yerleşik komut varsayılan şemasını denetler. Uzak erişimi, betik doğruluğunu veya dağıtım sağlığını kanıtlamaz. `doctor` açık bir düzenleme işlemidir: önerdiği değişiklikleri uygulamadan önce inceleyin. İcat edilmiş daha eski bir yapılandırma biçiminden vaat edilen otomatik bir geçiş yoktur.

## Ayrıca Bakınız {#see-also}

- [Yapılandırmaya genel bakış](./overview.md)
- [Yapılandırma CLI](../commands/built-in/config.md)
- [Değişkenler](./variables/overview.md)
- [Görevler](./tasks/simple-tasks.md)
- [Hedefler](./targets/overview.md)
