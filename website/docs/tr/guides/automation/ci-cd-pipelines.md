---
sidebar_position: 2
title: "CI/CD İşlem Hatları Oluşturma"
description: "Yerelde ve CI'da tek bir Xec görevi çalıştırın, hata yolunu test edin ve kabul edilen yapıtı dağıtıma aktarın."
slug: "/tr/docs/guides/automation/ci-cd-pipelines"
locale: "tr"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# CI/CD İşlem Hatları Oluşturma {#building-cicd-pipelines}

Katkıda bulunanlara ve CI çalıştırıcısına aynı komutu verin: `pnpm exec xec run ci`.
Sıralı bir görevle başlayın. Tiplenmiş bir arayüze, bağımlılık grafiğine veya
makine tarafından okunabilir bir rapora ihtiyaç duyduğunuzda bir proje komutu
ekleyin.

## CI/CD İçin Neden Xec? {#why-xec-for-cicd}

Bir gözden geçiren, başarısız bir işi aynı commit ve kilit dosyasından (lockfile)
yeniden üretebilmelidir. Neyin kontrol edileceğini depo tanımlar. CI sağlayıcısı
çalıştırıcıyı, olayı, izinleri ve yapıt (artifact) depolamasını sağlar. Turbo gibi
bir paket derleme sistemi çalışma alanı sıralamasını ve önbelleklemeyi yönetmeye
devam edebilir.

## Temel İşlem Hattı Yapısı {#basic-pipeline-structure}

### Basit Derleme İşlem Hattı {#simple-build-pipeline}

`src/index.mjs` ve `test/unit.test.mjs` dosyalarına sahip bir Node projesi
kullanın. [Katalog kontrolünü](./first-automation.md) yeni tamamladıysanız,
onun `check` görevini koruyabilir ve aşağıdaki birim testi adımı yerine
`task: check` kullanabilirsiniz. Örnekte yazıldığı haliyle her iki dosya da
gereklidir. Yayınlanan CLI'yi sabitlemek ve kilit dosyasını commit etmek için
[proje kurulumu](../../introduction/installation.md#project-installation)
adımlarını izleyin. Aşağıdaki görevleri `.xec/config.yaml` dosyasına birleştirin.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Depo kök dizininden çalıştırın. Temiz bir kopyada (checkout) önce kilitli
bağımlılıkları kurun.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Önizleme, testleri çalıştırmadan yapılandırılmış adımları açıklar. Tek kullanımlık
bir kopyada hata yönetimini denemek için `src/index.mjs` içine bir sözdizimi hatası
ekleyin. Komut, test çalıştırıcısı başlamadan başarısız olmalıdır. Hatayı düzeltip
yeniden çalıştırın. Başarısız olan bir paketi yalıtmak için `pnpm exec xec run ci:unit`
kullanın.

### Aşamalı İşlem Hattı {#pipeline-with-stages}

Adımlar sırayla çalışır ve varsayılan olarak işlenmemiş bir hatada durur.
Çalıştırılabilir dosyası belirli bir son tarih gerektiriyorsa her alt göreve bir
zaman aşımı verin. Tüm CI işi için ayrı bir bütçe belirleyin. Projenizde zaten bir
derleme komutu varsa, bunu kontrollerden sonra görev içinde bir kez çağırın.
Derleme grafiğine sahip bir çalışma alanında ön koşulları derleme aracının
çözümlemesine izin verin.

Sıralı kontroller veya bağımsız gruplar için
[çok adımlı görevleri](../../configuration/tasks/multi-step-tasks.md) kullanın.
Belirli adımlar arasındaki bağımlılıklar için bir proje komutu içinde
`@xec-sh/ops/pipeline` modülünden `Pipeline` kullanın.
[Test örneği](./testing.md#test-suite-manager), bir CI çalıştırıcısı olmadan
bağımlılık hatasının nasıl test edileceğini gösterir.

## GitHub Actions Entegrasyonu {#github-actions-integration}

### Xec Destekli GitHub Action {#xec-powered-github-action}

[GitHub Actions tarifi](../../recipes/integration/github-actions.md#complete-cicd-workflow),
kaynağı alır, araç zincirini hazırlar, dondurulmuş kilit dosyasından kurulum yapar
ve `ci` görevini çalıştırır. Test paketindeki bir değişiklik görev içinde yer
almalıdır.

### CI İşlem Hattı Betiği {#ci-pipeline-script}

Seçeneklere sahip bir örnek için Xec deposu `.xec/commands/verify.ts` içinde
`verify` komutunu kaydeder. Bağımlılıkları kurulmuş bir Xec kopyasında her iki
planı da inceleyin.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Yerel plan proje tiplerini denetler ve doğrulama komutu ile giriş örneklerini
çalıştırır. CI planı paket derlemesini ve sürüm fikstürlerini ekler. `--dry-run`
bayrağını kaldırarak her iki planı da çalıştırabilirsiniz. Her iki komut da hatada
durur. `pnpm exec xec verify --audit`, OSV'ye karşı çalışan ayrı bir çevrimiçi
kontroldür. Kısıtlı bir işte kullanmadan önce `--audit --dry-run` ile önizleyin.
Bu seçenekler bu deponun komutuna aittir. Kendi komutlarınızı
[`.xec/commands`](../../commands/custom/creating-commands.md) altında tanımlayın.

## Çok Ortamlı Dağıtımlar {#multi-environment-deployments}

### Aşamalı Dağıtım İşlem Hattı {#progressive-deployment-pipeline}

1. Adayı bir kez derleyin. Kaynak commit'ini, araç zincirini ve yapıt özetini
   (digest) kaydedin.
2. Gerçek yapıtı test edin. Sonuçları özetiyle birlikte saklayın.
3. Hedeflenen ortam ve önceki revizyon için onay isteyin. Aktarımdan sonra ve
   etkinleştirmeden önce özeti doğrulayın.
4. Kalan hedefleri kabul etmeden önce ilk hedefteki hizmet veren revizyonu ve
   sağlığı kontrol edin. [Başarısız bir kanarya dağıtımını yerelde prova edin](./deployment.md#simple-file-based-deployment).

## Docker Tabanlı CI/CD {#docker-based-cicd}

### Konteynerlerde Derleme ve Test {#building-and-testing-in-containers}

Gözden geçirilmiş bir derleme imajı ve iş başına yalıtılmış bir çalışma alanı
kullanın. Aynı görevi imaj içinde çalıştırın. Yerel (native) bağımlılıkları
işletim sistemi, mimari ve çalışma zamanı sürümleri arasında ayrı tutun. Son
imajın duman testi (smoke test), iş imaj özetini kaydetmeden önce gerçek giriş
noktasını başlatmalı ve hazırlık durumunu doğrulamalıdır.

### Kubernetes Dağıtım İşlem Hattı {#kubernetes-deployment-pipeline}

Korumalı bir dağıtım işine kabul edilmiş imaj özetini ve tam küme, ad alanı
(namespace) ve iş yükü bilgisini verin. Yuvarlanan dağıtımı (rollout) küme
denetleyicisinin yürütmesine izin verin. İşi başarılı işaretlemeden önce istenen
nesli (generation) ve hazır replikaları gözlemleyin. Dağıtım kimlik bilgilerini
pull-request işlerinden uzak tutun.

## Gelişmiş İşlem Hattı Özellikleri {#advanced-pipeline-features}

### Koşullu Yürütme {#conditional-execution}

`Pipeline` içinde yanlış (false) bir `condition` değeri başarılı ancak atlanmış
bir adım üretir. Sonraki adımlar çalışmaya devam edebilir. Başarısız bir ön koşul
normalde kendisine bağlı adımları `success: false` ile atlar. Bir onay zorunluysa,
dağıtım eyleminden önce pozitif kanıt isteyin. Atlanmış bir kontrol bu kanıtı
sağlayamaz.

### Matris Testi {#matrix-testing}

Farklı Node sürümleri veya işletim sistemleri sağlamak için sağlayıcı matrisini
kullanın. Aynı çalıştırıcıyı paylaşabilen girdi kombinasyonları için Pipeline
`matrix` özelliğini kullanın. Varyantlar kendi adım grupları içinde sırayla
çalışır. `concurrency` seçeneği eşzamanlı grupları sınırlar.

### İşlem Hattı İzleme {#pipeline-monitoring}

`Pipeline.run`, `step-start`, `step-output` ve `step-complete` olayları için
bir `onEvent` gözlemcisi kabul eder. Hassas çıktıları günlüklerden uzak tutun.
Başarısız bir gözlemci çalışmayı reddedebilir. Döndürülen sonuçlarda bir yapıtı
kabul etmeden önce `success`, `status` ve tekil adımları kontrol edin.

## CI/CD Platformlarıyla Entegrasyon {#integration-with-cicd-platforms}

### GitLab CI Entegrasyonu {#gitlab-ci-integration}

Sabitlenmiş Node ve pnpm'in bulunduğu bir işte, iki iş komutu olarak dondurulmuş
kurulumu ve `pnpm exec xec run ci` komutunu kullanın. Tek kullanımlık raporları
işin yapıt dizininde saklayın ve korunan değişkenlerin kapsamını yalnızca
dağıtımla sınırlayın.

### Jenkins İşlem Hattı {#jenkins-pipeline}

Temiz bir aracı (agent) çalışma alanında aynı komutları kullanın. Kabuk adımının
çıkış durumunu yaymasına izin verin. İş sayısal bir durum yakalıyorsa, sıfır
dışındaki bir değerde aşamayı açıkça başarısız kılın. Raporları işin sonlandırma
aşamasında toplayın.

## En İyi Uygulamalar {#best-practices}

### 1. Kod Olarak İşlem Hattı {#1-pipeline-as-code}

Görevi, proje komutlarını ve kilit dosyasını birlikte gözden geçirin. En kısa
yeniden üretim komutunu başarısız işin çıktısının bir parçası haline getirin.

### 2. Ortam Yapılandırması {#2-environment-configuration}

Çalışma zamanı sürümlerini ve servis gereksinimlerini bildirin. Eşzamanlı
çalışmalar için ayrı portlar, geçici dizinler ve veritabanı adları ayırın.

### 3. Gizli Bilgi Yönetimi {#3-secrets-management}

Herkese açık bağımlılıklar için anonim okumalar kullanın. Yayıncı kimliğini
yalnızca korumalı yükleme işlemine sağlayın. Bir pull request'ten gelen koda
güvenilmez olarak yaklaşın.

### 4. Yapıt Yönetimi {#4-artifact-management}

Yeniden denemeler boyunca kabul edilen baytları ve doğrulama kayıtlarını koruyun.
Paket yayınları için aynı yığını hazırlamak, yayınlamak ve uzlaştırmak üzere
[Ops sürüm API'sini](../../ops/release.md) kullanın. Tek başına bir önbellek
isabeti kabulü kanıtlayamaz.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

| Belirti | İlk kontrol |
| --- | --- |
| Görev eksik | Depo kök dizinini ve `.xec/config.yaml` içindeki görev adını doğrulayın. |
| Önizleme geçti ancak yürütme başarısız oldu | İlk gerçek komutu, kurulu araçları ve test fikstürlerini inceleyin. |
| Zorunlu bir kontrol atlandı | Bağımlılık sonucunu, koşulları ve iptal durumunu inceleyin. |
| Etkinleştirme zaman aşımına uğradı | Yeniden denemeyi düşünmeden önce özgün işlemi ve hizmet veren revizyonu okuyun. |

## Sonraki Adımlar {#next-steps}

- [Bir proje iş akışı tasarlayın](./workflow-design.md)
- [Test otomasyonu](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## Özet {#summary}

Aynı depo komutu bir CI hatasını yerelde yeniden üretebilmelidir. Dağıtım, bu
komutun doğrulanmış çıktısını alır ve her hedefe neyin ulaştığını kaydeder.
