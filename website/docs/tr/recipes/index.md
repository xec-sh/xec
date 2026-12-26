---
title: "Xec Tarifleri El Kitabı"
description: "Yaygın Xec kullanım senaryoları için pratik tarifler ve gerçek dünya örnekleri"
slug: "/tr/docs/recipes"
locale: "tr"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec Tarifleri El Kitabı {#xec-recipes-cookbook}

Xec Tarifleri El Kitabı'na hoş geldiniz — Xec'in evrensel komut yürütme sistemini kullanarak yaygın otomasyon görevleri için uyarlanabilir tariflerden oluşan bir koleksiyon.

## 📚 Tarif Kategorileri {#-recipe-categories}

### 🚀 [Dağıtım](deployment/node-app-deploy.md) {#-deployment}
Dağıtım stratejileri ve açık kabul kontrolleri

- **[Node.js Uygulama Dağıtımı](deployment/node-app-deploy.md)** - Gözden geçirilmiş bir geçişle Node.js uygulamaları dağıtın
- **[Statik Site Dağıtımı](deployment/static-site-deploy.md)** - CDN'lere, S3'e, Nginx'e ve daha fazlasına dağıtım yapın
- **[Docker Konteyner Dağıtımı](deployment/docker-deploy.md)** - Konteyner orkestrasyonu ve yönetimi
- **[Kubernetes Dağıtımı](deployment/k8s-deploy.md)** - Helm ile Kubernetes kümelerine dağıtım yapın

### 🔧 [Bakım](maintenance/backup-restore.md) {#-maintenance}
Sistem bakımı ve operasyonel mükemmellik

- **[Günlük Toplama (Log Aggregation)](maintenance/log-aggregation.md)** - Kaynakları inceleyin ve merkezi teslimatı doğrulayın
- **[Yedekleme ve Geri Yükleme](maintenance/backup-restore.md)** - Kapsamlı yedekleme stratejileri
- **[Sağlık Kontrolleri](maintenance/health-checks.md)** - Servis izleme ve uyarı
- **[Sertifika Yenileme](maintenance/certificate-renewal.md)** - SSL/TLS sertifika yönetimi

### 💻 [Geliştirme](development/database-setup.md) {#-development}
Geliştirme iş akışları ve ortam kurulumu

- **[Veritabanı Kurulumu](development/database-setup.md)** - Yerel veritabanı yapılandırması
- **[API Taklit Etme (Mocking)](development/api-mocking.md)** - Geliştirme için sahte sunucular
- **[Test Verisi Üretimi](development/test-data.md)** - Deterministik test fikstürleri oluşturun
- **[Anında Yeniden Yükleme (Hot Reload) İş Akışları](development/hot-reload.md)** - Anında yeniden yükleme ile canlı geliştirme

### 🔌 [Entegrasyon](integration/github-actions.md) {#-integration}
Üçüncü taraf servis ve araç entegrasyonları

- **[GitHub Actions](integration/github-actions.md)** - GitHub Actions ile CI/CD
- **[GitLab CI](integration/gitlab-ci.md)** - GitLab CI/CD boru hatları
- **[Jenkins](integration/jenkins.md)** - Jenkins otomasyonu
- **[AWS Servisleri](integration/aws-integration.md)** - AWS servis entegrasyonu

## 🎯 Bu El Kitabı Nasıl Kullanılır {#-how-to-use-this-cookbook}

### Tarif Yapısı {#recipe-structure}

Her tarif tutarlı bir yapı izler:

1. **Sorun** - Ele alınan zorluk
2. **Çözüm** - Xec'in bunu nasıl çözdüğü
3. **Hızlı Örnek** - Çalışan en sade örnek
4. **Tam Tarif** - Tüm ayrıntılarıyla eksiksiz uygulama
5. **Kullanım Örnekleri** - Yaygın kullanım kalıpları
6. **En İyi Uygulamalar** - Önerilen yaklaşımlar
7. **Sorun Giderme** - Yaygın sorunlar ve çözümleri
8. **İlgili Konular** - İlgili tariflere bağlantılar

### Kod Doğrulama {#code-verification}

JavaScript ve TypeScript örnekleri Xec'in genel tiplerine karşı kontrol edilir. Uzak servisleri, veritabanlarını veya bulut sağlayıcılarını kullanan komutlar ayrıca adı geçen araçları, kimlik bilgilerini ve uygulamaya ait betikleri gerektirir. Tip denetimi bir üretim dağıtımı veya geri yükleme garantisi oluşturmaz: her tarifin kabul kontrollerini hedeflenen ortamda çalıştırın.

### Başlarken {#getting-started}

1. Kullanım senaryonuza uyan **bir tarif seçin**
2. **Yapılandırmayı** `.xec/config.yaml` dosyanıza kopyalayın
3. **Betikleri** özel ihtiyaçlarınıza göre uyarlayın
4. **Komutları** kullanım örneklerinde gösterildiği gibi çalıştırın

## 🔍 Doğru Tarifi Bulma {#-finding-the-right-recipe}

### Kullanım Senaryosuna Göre {#by-use-case}

**Uygulama Dağıtımı:**
- Web uygulamaları → [Node.js Dağıtımı](deployment/node-app-deploy.md)
- Statik web siteleri → [Statik Site Dağıtımı](deployment/static-site-deploy.md)
- Konteynerleştirilmiş uygulamalar → [Docker Dağıtımı](deployment/docker-deploy.md)
- Mikroservisler → [Kubernetes Dağıtımı](deployment/k8s-deploy.md)

**Altyapı Yönetimi:**
- Günlük yönetimi → [Günlük Toplama](maintenance/log-aggregation.md)
- Veri koruma → [Yedekleme ve Geri Yükleme](maintenance/backup-restore.md)
- İzleme → [Sağlık Kontrolleri](maintenance/health-checks.md)
- SSL sertifikaları → [Sertifika Yenileme](maintenance/certificate-renewal.md)

**Geliştirme İş Akışları:**
- Yerel geliştirme → [Anında Yeniden Yükleme](development/hot-reload.md)
- Veritabanı kurulumu → [Veritabanı Kurulumu](development/database-setup.md)
- API geliştirme → [API Taklit Etme](development/api-mocking.md)
- Test etme → [Test Verisi Üretimi](development/test-data.md)

**CI/CD Otomasyonu:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins Entegrasyonu](integration/jenkins.md)
- AWS → [AWS Entegrasyonu](integration/aws-integration.md)

### Teknolojiye Göre {#by-technology}

**Konteyner Teknolojileri:**
- Docker → [Docker Dağıtımı](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes Dağıtımı](deployment/k8s-deploy.md)
- Docker Compose → Bkz. Docker Dağıtımı tarifleri

**Bulut Platformları:**
- AWS → [AWS Entegrasyonu](integration/aws-integration.md), [Statik Site Dağıtımı](deployment/static-site-deploy.md)
- Google Cloud → Bkz. Kubernetes ve Docker tarifleri
- Azure → AWS kalıplarından uyarlanabilir

**Veritabanları:**
- PostgreSQL → [Yedekleme ve Geri Yükleme](maintenance/backup-restore.md)
- MySQL → [Veritabanı Kurulumu](development/database-setup.md)
- MongoDB → [Veritabanı Kurulumu](development/database-setup.md)
- Redis → [Veritabanı Kurulumu](development/database-setup.md)

## 💡 Yaygın Kalıplar {#-common-patterns}

### Paralel Yürütme {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Hata Yönetimi {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### İlerleme Takibi {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Bağlantı Yeniden Kullanımı {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Tariflere Katkıda Bulunma {#-contributing-recipes}

Katkılarınızı bekliyoruz! Yeni bir tarif eklemek için:

1. **Yapıyı izleyin** - Mevcut tarifleri şablon olarak kullanın
2. **Kodunuzu test edin** - Tüm örneklerin çalıştığından emin olun
3. **Kapsamlı şekilde belgeleyin** - Gerekli tüm ayrıntıları ekleyin
4. **Uygulamalara referans verin** - Gerçek Xec kaynak dosyalarına bağlantı verin
5. **Bir PR gönderin** - Kullanım senaryosunun bir açıklamasını ekleyin

## 🔗 Hızlı Bağlantılar {#-quick-links}

- [Xec Core Belgeleri](../core/execution-engine/overview.md)
- [Komut Referansı](../commands/overview.md)
- [Yapılandırma Kılavuzu](../configuration/overview.md)
- [Temel Kavramlar](../introduction/core-concepts.md)

## 📊 Tarif İstatistikleri {#-recipe-statistics}

El kitabı tarifleri dağıtım, bakım, geliştirme ve entegrasyon olarak gruplar. Örnekler paylaşılan Xec yürütme, yapılandırma ve yaşam döngüsü API'lerini kullanır; uygulamaya özgü şemalar ve servis politikaları açık girdiler olarak kalır.

## 🚦 Tarif Olgunluğu {#-recipe-maturity}

Gerçek hedef için kabul kriterlerini seçin: başarılı bir süreç çıkışı, sağlıklı bir konteyner, erişilebilir bir HTTP uç noktası ve doğrulanmış uygulama verileri birbirinden ayrı garantilerdir. Otomatik üretim değişikliklerini etkinleştirmeden önce seçilen tarifi uyarlayın ve test edin. Değiştirilen veriye ve servise uygun bir kurtarma yolunu koruyun.

## 🎓 Öğrenme Yolu {#-learning-path}

### Başlangıç {#beginner}
1. Yerel geliştirme için [Anında Yeniden Yükleme](development/hot-reload.md) ile başlayın
2. [Statik Site Dağıtımı](deployment/static-site-deploy.md) tarifini öğrenin
3. [GitHub Actions](integration/github-actions.md) entegrasyonunu keşfedin

### Orta Düzey {#intermediate}
1. [Node.js Dağıtımı](deployment/node-app-deploy.md) konusunda uzmanlaşın
2. [Günlük Toplama](maintenance/log-aggregation.md) uygulayın
3. [Yedekleme ve Geri Yükleme](maintenance/backup-restore.md) kurulumunu yapın

### İleri Düzey {#advanced}
1. [Docker](deployment/docker-deploy.md) ile dağıtım yapın
2. [Kubernetes](deployment/k8s-deploy.md) ile orkestre edin
3. Eksiksiz CI/CD boru hatları oluşturun

## 🆘 Yardım Alma {#-getting-help}

- **Belgeler**: Her tarif için ayrıntılı belgelere göz atın
- **Örnekler**: Her tarifteki eksiksiz örneklere bakın
- **Sorun Giderme**: Her tarif bir sorun giderme bölümü içerir
- **Destek**: Tarife özgü sorunlar için bir konu (issue) açın

---

*Bu el kitabı yeni tarifler ve iyileştirmelerle sürekli güncellenir. Tüm tarifler mevcut Xec uygulamasına karşı test edilir ve belge doğruluğu için hassasiyet gereksinimini izler.*
