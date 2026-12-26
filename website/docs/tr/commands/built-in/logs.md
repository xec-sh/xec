---
title: "logs"
description: "Herhangi bir hedeften günlükleri görüntüleyin ve akış olarak izleyin"
slug: "/tr/docs/commands/built-in/logs"
locale: "tr"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Gelişmiş filtreleme ve analiz yetenekleriyle yerel sistem, SSH sunucuları, Docker konteynerleri ve Kubernetes pod'ları genelindeki hedeflerden günlükleri görüntüleyin ve akış olarak izleyin.

## Söz Dizimi {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Açıklama {#description}

`logs` komutu, Xec ortamınızdaki tüm hedef türleri genelinde birleşik günlük görüntüleme ve akış izleme olanağı sağlar. Gerçek zamanlı günlük akışı, desen filtreleme, zamana dayalı sorgular ve günlük analiz görevlerini destekler. Hiçbir hedef belirtilmediğinde, hedefleri seçmenize ve görüntüleme seçeneklerini yapılandırmanıza yardımcı olmak için etkileşimli bir mod başlatır.

## Argümanlar {#arguments}

- `[target]` - Hedef belirtimi (etkileşimli mod için isteğe bağlı)
- `[path]` - Günlük dosyası yolu (SSH/yerel hedefler için zorunlu, konteynerler/pod'lar için isteğe bağlı)

### Hedef Biçimi {#target-format}

- `local` - Yerel dosya sistemi
- `hosts.name` - SSH sunucusu
- `containers.name` - Docker konteyneri
- `pods.name` - Kubernetes pod'u
- `containers.*` - Tüm konteynerler (joker karakter desteği)
- `hosts.web-*` - Desen eşleştirme

## Seçenekler {#options}

### Ortak Seçenekler {#common-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu

### Genel Seçenekler {#general-options}

- `-p, --profile <profile>` - Kullanılacak yapılandırma profili
- `-v, --verbose` - Hata ayıklama bilgileriyle ayrıntılı çıktıyı etkinleştirin
- `-q, --quiet` - İlerleme ve üst veri çıktısını gizleyin
- `--dry-run` - Günlük işlemlerini yürütmeden önizleyin

### Günlük Görüntüleme Seçenekleri {#log-viewing-options}

- `-f, --follow` - Günlük çıktısını takip edin (yeni günlükleri gerçek zamanlı olarak akışta izleyin)
- `-n, --tail <lines>` - Sondan gösterilecek satır sayısı (varsayılan: 50)
- `--since <time>` - Zaman damgasından sonraki günlükleri gösterin (ör. 10m, 1h, 2d)
- `--until <time>` - Zaman damgasına kadar olan günlükleri gösterin
- `-t, --timestamps` - Günlük satırlarıyla birlikte zaman damgalarını gösterin
- `--previous` - Önceki konteyner günlüklerini gösterin (yalnızca Kubernetes)

### Konteyner/Pod'a Özel Seçenekler {#containerpod-specific-options}

- `--container <name>` - Konteyner adı (birden fazla konteynere sahip pod'lar için)

### Filtreleme Seçenekleri {#filtering-options}

- `-g, --grep <pattern>` - Günlükleri regex desenine göre filtreleyin
- `-v, --invert` - Grep eşleşmesini tersine çevirin (eşleşen satırları hariç tutun)
- `-A, --after <lines>` - Grep eşleşmesinden sonraki N satırı gösterin
- `-B, --before <lines>` - Grep eşleşmesinden önceki N satırı gösterin
- `-C, --context <lines>` - Grep eşleşmesinden önceki ve sonraki N satırı gösterin

### Çıktı Biçimi Seçenekleri {#output-format-options}

- `--no-color` - Günlük düzeyleri için renkli çıktıyı devre dışı bırakın
- `--json` - Günlükleri üst verilerle birlikte JSON olarak çıktılayın
- `--prefix` - Her satırın başına hedef adını ekleyin
- `--timestamps` - Günlük satırlarına zaman damgası ekleyin

### Çoklu Hedef Seçenekleri {#multi-target-options}

- `--parallel` - Birden fazla hedeften günlükleri paralel olarak görüntüleyin
- `--aggregate` - Birden fazla kaynaktan gelen günlükleri birleştirin (zamana göre sıralı)

### Görev Entegrasyonu {#task-integration}

- `--task <task>` - Günlükler üzerinde bir günlük analiz görevi çalıştırın

## Örnekler {#examples}

### Temel Günlük Görüntüleme {#basic-log-viewing}

Farklı hedef türlerinden son günlükleri görüntüleyin:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Gerçek Zamanlı Günlük Akışı {#real-time-log-streaming}

`--follow` bayrağıyla canlı günlük akışını izleyin:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Zamana Dayalı Filtreleme {#time-based-filtering}

Günlükleri zaman aralığına göre filtreleyin:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Desen Filtreleme ve Arama {#pattern-filtering-and-search}

Günlük analizi için grep tarzı filtreleme kullanın:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Çoklu Hedefli Günlük Görüntüleme {#multi-target-log-viewing}

Birden fazla hedeften günlükleri aynı anda görüntüleyin:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Sonlu paralel ve birleştirilmiş okumalar, kabul edilen her kaynağı bekler. Başarısız bir kaynak, başarılı kaynaklardan gelen çıktıyı korurken komutun başarısız olmasına neden olur. Birden fazla kaynağı `--parallel --follow` ile takip etmek, biri başarısız olursa diğer akışları iptal eder ve birleştirir.

`--aggregate` sonlu bir sonucu sıralar. Bunu `--follow` ile birleştirmek bağlanmadan önce reddedilir. Canlı çok kaynaklı çıktı için `--parallel --follow --prefix` kullanın. `--dry-run`, bir günlük akışı açmadan seçilen işlemleri gösterir.

### Konteyner ve Pod'a Özel Özellikler {#container-and-pod-specific-features}

Konteyner/pod'a özgü yeteneklerden yararlanın:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Çıktı Biçimlendirme {#output-formatting}

Çıktı biçimini ve görünümünü denetleyin:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Günlük Analiz Görevleri {#log-analysis-tasks}

Günlük verileri üzerinde analiz görevleri çalıştırın:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Etkileşimli Mod {#interactive-mode}

Rehberli günlük görüntüleme için etkileşimli modu kullanın:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Gelişmiş Kullanım Senaryoları {#advanced-use-cases}

Karmaşık günlük işlemleri ve iş akışları:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Hedef Yapılandırması {#target-configuration}

Hedefler `.xec/config.yaml` dosyanızdan çözümlenir:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Zaman Belirtimleri {#time-specifications}

Zaman değerleri birden fazla biçimi destekler:

### Göreli Zaman {#relative-time}
- `5s`, `30s` - Saniye
- `10m`, `45m` - Dakika  
- `2h`, `12h` - Saat
- `1d`, `7d` - Gün

### Mutlak Zaman {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO 8601 biçimi
- `2024-01-01 10:00:00` - Standart biçim
- `Jan 1 10:00` - Syslog biçimi

### İnsan Dostu Biçim {#human-friendly}
- `1h ago`, `30m ago` - Göreli açıklamalar
- `yesterday`, `today` - Gün referansları

## Günlük Desen Filtreleme {#log-pattern-filtering}

`--grep` seçeneği tam regex desenlerini destekler:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Çıktı Biçimleri {#output-formats}

Stdout bir terminal olmadığında (bir pipe, CI, `NO_COLOR`), çıktı yalnızca günlük
satırlarından oluşur: renk yok, döndürücü (spinner) yok, başlık bandı yok ve grep
eşleşmeleri ANSI içine sarılmaz. `--no-color` bir terminalde de aynısını zorlar.
Takip modu, satırlar geldikçe pipe'a aktarır.

### Standart Çıktı {#standard-output}
İsteğe bağlı renklendirmeyle varsayılan insan tarafından okunabilir biçim:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON Çıktısı {#json-output}
Programatik işleme için yapılandırılmış çıktı:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Ön Ekli Çıktı {#prefixed-output}
Hedef tanımlamasıyla çoklu hedef çıktısı:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Günlük Analiz Görevleri {#log-analysis-tasks-1}

Yapılandırmanızda özel analiz görevleri oluşturun:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Performans Değerlendirmeleri {#performance-considerations}

### Akış Performansı {#streaming-performance}
- Başlangıç günlük hacmini sınırlamak için `--tail` kullanın
- Çıktıyı azaltmak için `--grep` filtreleri uygulayın
- Zamana bağlı sorgular için `--since` kullanmayı düşünün

### Çoklu Hedef İşlemleri {#multi-target-operations}
- `--parallel` birden fazla hedef için performansı artırır
- Ağ gecikmesi SSH hedef performansını etkiler

### Büyük Günlük Dosyaları {#large-log-files}
- Akış (`-f`), büyük toplu okumalardan daha verimlidir
- Zamana dayalı filtreleme (`--since`, `--until`) işlemeyi azaltır
- Grep filtreleme mümkün olduğunda kaynakta gerçekleşir

## Hata İşleme {#error-handling}

Yaygın hata senaryoları ve çözümleri:

### Hedef Bulunamadı {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Günlük Dosyası Bulunamadı {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### İzin Reddedildi {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Konteyner Çalışmıyor {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Güvenlik Değerlendirmeleri {#security-considerations}

### SSH Kimlik Doğrulaması {#ssh-authentication}
- Mümkün olduğunda SSH anahtar kimlik doğrulaması kullanın
- Otomasyonda parola kimlik doğrulamasından kaçının
- Uygun SSH ana bilgisayar anahtarı doğrulamasını yapılandırın

### Günlük İçeriği {#log-content}
- Günlüklerdeki hassas veriler olduğu gibi görüntülenir
- Gerekirse hassas bilgileri filtrelemek için `--grep` kullanın
- Günlük döndürme ve saklama politikalarını göz önünde bulundurun

### Dosya Erişimi {#file-access}
- SSH kullanıcılarının günlük dosyalarına okuma erişimi olması gerekir
- Konteyner günlüklerine Docker daemon aracılığıyla erişilebilir
- Kubernetes günlükleri uygun RBAC izinleri gerektirir

## İlgili Komutlar {#related-commands}

- [on](on.md) - SSH sunucularında komut yürütün
- [in](in.md) - Konteynerlerde/pod'larda komut yürütün  
- [copy](copy.md) - Hedefler arasında dosya kopyalayın
- [forward](forward.md) - Port yönlendirme

## Yapılandırma {#configuration}

`.xec/config.yaml` içinde komut varsayılanlarını ayarlayın:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Çıkış Kodları {#exit-codes}

- `0` - Başarı
- `1` - Genel hata (hedef bulunamadı, dosyaya erişilemiyor)
- `2` - Geçersiz argümanlar veya seçenekler
- `3` - Yapılandırma hatası
- `4` - Ağ/bağlantı hatası
- `5` - Günlük işleme hatası

## İpuçları ve En İyi Uygulamalar {#tips-and-best-practices}

### Verimli Günlük İzleme {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Günlük Analiz İş Akışları {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Otomasyon Entegrasyonu {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
