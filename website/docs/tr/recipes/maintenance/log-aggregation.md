---
title: "Günlük Toplama"
description: "Xec'in yapılandırılmış hedefleri aracılığıyla günlükleri inceleme ve ilişkilendirme"
slug: "/tr/docs/recipes/maintenance/log-aggregation"
locale: "tr"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Günlük Toplama {#log-aggregation}

## Sorun {#problem}

Bir olay yerel dosyaları, SSH sunucularını, Docker konteynerlerini ve Kubernetes pod'larını kapsayabilir. Operatörlerin, uygulamanın günlükleme sistemini bir dağıtım betiği içinde yeniden inşa etmeden açık kaynak seçimine ve kullanışlı zaman damgalarına ihtiyacı vardır.

## Çözüm {#solution}

İnceleme için Xec'in `logs` komutunu kullanın. Kalıcı teslimat, saklama ve uyarı işlemlerinin sahibi ayrı olarak yapılandırılmış bir toplayıcı (collector) ve depolama servisidir. Bir akışı görüntülemek, her kaydın kalıcı depolamaya ulaştığının kanıtı değildir.

## Hızlı Örnek {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Eksiksiz Günlük Toplama Tarifleri {#complete-log-aggregation-recipes}

### Yapılandırma {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Hedef kimlik bilgilerini ve okuma izinlerini ayrı olarak sağlayın. Docker ve Kubernetes günlük komutları ilgili istemciye sahip denetleyicide çalışır; hedef konteyner içinde yürütülmezler.

### Çoklu Kaynak Günlük Toplama {#multi-source-log-aggregation}

Sınırlı bir olay görünümü için tırnak içine alınmış bir hedef deseni kullanın:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Toplama işlemi tanınan zaman damgalarını sıralar; saat senkronizasyonu uydurmaz. Tanınan bir zaman damgası olmayan satırlar kendi kaynaklarıyla ilişkili kalır. Çoklu hedef incelemesi başarılı çıktıyı korur ve seçilen kaynaklardan herhangi biri başarısız olursa komutu başarısız kılar. Tam kapsam iddiasında bulunmadan önce her kaynağın tanılamasını gözden geçirin.

Katı bir betik için bildirilen her kaynak için bir komutu bekleyin (await). Tek bir hedefin başarısız olması komutu reddeder:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Aynı kaynakları izlemek için, paylaşılan yürütme yaşam döngüsünün üç CLI sürecinin tamamına sahip olmasına izin verin:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Merkezi Günlükleme Yığını Kurulumu {#setup-centralized-logging-stack}

Uygulamada gözden geçirilmiş bir dağıtım bildirimi tutun. Toplayıcı ve depolama görüntülerini sabitleyin, dinleme adreslerini kısıtlayın, kimlik doğrulamayı yapılandırın ve sağlık kontrolleriyle kalıcı birimleri orada tanımlayın. Xec bu bildirimi başlatır ve doğrular:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` bildirilen konteyner sağlık kontrollerini doğrular. Uçtan uca alımı (ingestion) yalnızca uygulamanın teslimat yoklaması doğrulayabilir; Xec tarafından örtük olarak hiçbir ELK veya Loki yapılandırması oluşturulmaz.

### Günlük Analizi ve Uyarı {#log-analysis-and-alerting}

Halihazırda yakalanmış bir uygulama NDJSON dosyası için, saymadan önce her kaydı doğrulayın. Bu örnek yalnızca sayıları raporlar; hassas olabilecek günlük iletilerini başka bir servise iletmez.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Uyarı eşikleri, bildirim kimlik bilgileri ve tekilleştirme izleme sistemine aittir. Bozuk biçimli bir dosya, gözlemlenen hata sayısını sessizce azaltmak yerine bu analizi başarısız kılar.

## Kullanım Örnekleri {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## En İyi Uygulamalar {#best-practices}

- Kaynak, zaman damgası ve korelasyon kimliği içeren yapılandırılmış uygulama kayıtları kullanın.
- Olay zaman damgasını alım (ingestion) zamanından ayırt edin ve saat belirsizliğini kaydedin.
- Saklama ve gizleme (redaction) politikalarını rastgele kabuk temizliğinde değil, toplayıcı/depoda tutun.
- Bir günlükleme dağıtımını kabul etmeden önce benzersiz bir yoklama kullanarak teslimatı doğrulayın.
- Olay sorgularını sınırlayın ve günlük okuma erişimini kısıtlayın.

## Sorun Giderme {#troubleshooting}

### Yüksek Günlük Hacmi {#high-log-volume}

Toplayıcı geri basıncını (backpressure), alım gecikmesini ve disk kullanımını inceleyin. Uygulamanın günlük düzeyini desteklenen yapılandırması üzerinden değiştirin. Çalışan bir yazıcının hâlâ sahip olduğu dosyaları sıkıştırmayın veya silmeyin.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Eksik Günlükler {#missing-logs}

Önce tek bir adlandırılmış kaynağı, ardından toplayıcıyı ve son olarak depolama sorgusunu denetleyin. Başarısız bir kaynak, geçersiz bir zaman damgası ve boş bir başarılı sorgu farklı gözlemlerdir. Olay raporlarında bu ayrımı koruyun.

## İlgili Konular {#related-topics}

- [Sağlık Kontrolleri](health-checks.md)
- [Yedekleme ve Geri Yükleme](backup-restore.md)
- [GitHub Actions Entegrasyonu](../integration/github-actions.md)
