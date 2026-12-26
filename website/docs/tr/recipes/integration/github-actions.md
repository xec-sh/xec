---
title: "GitHub Actions Entegrasyonu"
description: "Bir GitHub çalıştırıcısında sabitlenmiş bir Xec projesini başlatın ve yerel olarak kullanılan aynı doğrulama görevini çağırın."
slug: "/tr/docs/recipes/integration/github-actions"
locale: "tr"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions Entegrasyonu {#github-actions-integration}

## Sorun {#problem}

Bir iş akışı ikinci bir denetim listesi tutarsa, bir geliştiricinin yerel komutuna
eklenen bir test CI'da kaybolabilir. İşe tek bir proje giriş noktası verin ve
çalıştırıcı kurulumunu GitHub Actions içinde tutun.

## Çözüm {#solution}

Denetimler için depoya işlenmiş bir `.xec/config.yaml` dosyası ve `@xec-sh/cli`
üzerinde sabitlenmiş bir geliştirme bağımlılığı kullanın. Böylece bir pull request,
salt okunur depo erişimiyle ve yayımlama kimlik bilgileri olmadan aynı kodu
çalıştırabilir.

## Hızlı Örnek {#quick-example}

[`ci` göreviyle](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
başlayın. Checkout ve dondurulmuş kurulumdan sonra bunu tek bir adımda çağırın.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` projenin görev adıdır. Tiplenmiş bir doğrulama komutuna sahip bir depoda
bunun yerine bildirilen arayüzünü kullanın. Örneğin Xec deposu, otomasyon
denetimleri için `pnpm exec xec verify --ci` komutunu kullanır.

## Eksiksiz GitHub Actions Tarifleri {#complete-github-actions-recipes}

### Xec Action Kurulumu {#xec-action-setup}

[setup-pnpm action](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm),
Xec kurulmadan önce Node yerleşik modülleriyle çalışır. Checkout edilmiş projenin
`package.json` dosyasındaki tam `packageManager` sürümünü okur ve `pnpm-lock.yaml`
dosyasının ilk belgesinde eşleşen bir giriş gerektirir. Çalıştırıcının platformu
ve mimarisi `@pnpm/exe.*` arşivini seçer. Eylem bunu `https://registry.omnitron.dev/`
adresinden anonim olarak indirir, çıkarmadan önce SHA-512 doğrulaması yapar ve
çalıştırılabilir dosyanın sürümünü kontrol eder.

Önce `actions/setup-node` eylemini çalıştırın. Kayıt defteri kimlik bilgilerini
atlayın ve yeni `PATH` ile yalıtılmış npm yapılandırmasını görebilmesi için
dondurulmuş kurulumu **bir sonraki** adımda çalıştırın. Linux üzerindeki yerel
bağımlılıklar için, seçilen Node çalışma zamanıyla birlikte gelen shim ve
başlıkları kullanmak üzere `with` altında `node-gyp: 'true'` ayarlayın. Diğer
platformlar bu seçeneği yoksayar.

Örnek, gözden geçirilmiş bir Xec commit'inden gelen eylemi kullanır. Deponuza
herhangi bir betik kopyalamadan bunu yeniden kullanabilirsiniz. Xec'in kendi
içinde iş akışları, checkout edilmiş revizyonu test etmek için
`./.github/actions/setup-pnpm` kullanır. İş akışını etkinleştirmeden önce
[kayıt defteri erişimini](../../introduction/installation.md#project-installation)
yapılandırın ve kilit dosyasını (lockfile) depoya işleyin.

### Eksiksiz CI/CD İş Akışı {#complete-cicd-workflow}

`ci` görevini içeren projede `.github/workflows/ci.yml` olarak kaydedin. Bu iş
doğrulamayı kapsar. Dağıtımı, gözden geçirilmiş commit'ten kabul edilmiş bir
yapıtı tüketen korumalı bir işte tutun.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

Örnek eylem revizyonlarını sabitler. Projenin desteklenen çalışma zamanlarındaki
değişikliklerle birlikte bu sabitlemeleri ve Node matrisini gözden geçirin.

### CI/CD için Xec Betikleri {#xec-scripts-for-cicd}

Bir görev tiplenmiş seçenekler veya yapılandırılmış çıktı gerektirdiğinde,
`.xec/commands/` altında bir komut kaydedin. Argüman doğrulama, adım sırası,
zaman aşımları ve hata yayılımının sahipliğini komuta bırakın. Bir işte
kullanmadan önce oluşturulan yardım çıktısını inceleyin. Proje bu seçeneği
uyguluyorsa, bir otomasyon komutu çalıştırmadan bir plan bildirebilir.

### Matris Testleri {#matrix-testing}

Her matris işi sabitlenmiş bağımlılık grafiğini kendi çalışma zamanında kurar.
`fail-fast: false` ile eski bir Node sürümündeki başarısızlık yine de yeni Node
işinin tamamlanmasına izin verir. Yapıt adlarına çalışma zamanını ve platformu
dahil edin. Ayrı çalıştırmaların birbiriyle yarışan baytlar yayımlamaması için
sürüm grubu için belirlenmiş tek bir üretici tutun.

### Yeniden Kullanılabilir İş Akışları {#reusable-workflows}

Birden fazla proje aynı sözleşmeyi kullandığında çalıştırıcı kurulumunu
`workflow_call` üzerinden paylaşın. Komutu sabit tutun ve desteklenen çalışma
zamanı sürümleri gibi kısıtlanmış girdiler iletin. Keyfi kabuk metni kabul
etmekten veya çağırandan gelen her gizli bilgiyi iletmekten kaçının.

## Kullanım Örnekleri {#usage-examples}

Sabitlenmiş pnpm zaten mevcutken, başarısız olan matris işini aynı Node
sürümünde temiz bir checkout'tan yeniden üretin.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Önizleme diziyi incelemeye yardımcı olur. Yalnızca son çağrı denetimleri
çalıştırır. Bu örnek için `pnpm exec xec run ci:unit` testleri izole eder.

## En İyi Uygulamalar {#best-practices}

Ayrıcalıklı yayımlamayı pull request'lerden ayrı tutun. Yayımlama `main` üzerinde
başarılı bir `push` gerektiriyorsa, ilk yüklemeden önce iş akışını, olayı, dalı,
commit'i ve sonucu doğrulayın. Ops [sürüm API'si](../../ops/release.md) proje
komutları için paylaşılan bir yayımlama yolu sağlar. Bir PR birleştirme (merge)
ref'i üzerindeki başarılı bir test farklı bir kaynak kimliğini kapsar.

## Sorun Giderme {#troubleshooting}

### İş Akışı Hata Ayıklama {#workflow-debugging}

| Belirti | İncelenecek Yer |
| --- | --- |
| Paket yöneticisi kilit uyuşmazlığı | Tam `packageManager` değeri ve kilit dosyasındaki ilk YAML belgesi. |
| `pnpm` eksik | Önyükleme adımı, çıkış durumu ve kurulumun daha sonraki bir adımda başlayıp başlamadığı. |
| `Task 'ci' not found` | Checkout dizini, `.xec/config.yaml` ve görev adı. |
| İş başarısız bir testten sonra başarı bildiriyor | Adım hata yönetimi, atlanan koşullar ve komutun başarısız sonucu yayıp yaymadığı. |

### İzin Sorunları {#permission-issues}

Bağımlılık kurulumu sırasındaki bir okuma hatası; kayıt defteri URL'lerinin,
kapsam yapılandırmasının ve istenen sürümün kontrol edilmesini gerektirir. Genel
Xec paketleri bir yayıncı belirteci olmadan kullanılabilir. Bir yapıt veya
dağıtım izin hatası için etkilenen işi ve korumalı ortamı ayrı olarak inceleyin.

## İlgili Konular {#related-topics}

- [CI/CD ardışık düzenleri](../../guides/automation/ci-cd-pipelines.md)
- [Proje komutları](../../commands/custom/creating-commands.md)
- [Dağıtım otomasyonu](../../guides/automation/deployment.md)
