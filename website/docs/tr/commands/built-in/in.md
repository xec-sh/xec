---
title: "in"
description: "Docker konteynerleri veya Kubernetes pod'ları içinde komut çalıştırın"
slug: "/tr/docs/commands/built-in/in"
locale: "tr"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Docker konteynerleri veya Kubernetes pod'ları içinde komutlar çalıştırın.

## Özet {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Açıklama {#description}

`in` komutu Docker konteynerleri ve Kubernetes pod'ları içinde komutlar, betikler veya görevler çalıştırır. Farklı konteyner çalışma zamanları genelinde konteyner içinde yürütme için birleşik bir arayüz sağlar.

## Argümanlar {#arguments}

- `<target>` - Hedef konteyner veya pod (desenleri destekler)
- `[command...]` - Çalıştırılacak komut (isteğe bağlı, varsayılan olarak etkileşimli kabuk açılır)

### Hedef Desenleri {#target-patterns}

- `containers.name` - Belirli bir Docker konteyneri
- `pods.name` - Belirli bir Kubernetes pod'u
- `containers.*` - Tüm Docker konteynerleri
- `pods.*` - Tüm Kubernetes pod'ları
- `{containers.web,containers.api}` - Birden fazla belirli hedef

## Seçenekler {#options}

### Ortak Seçenekler {#common-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu

### Genel Seçenekler {#general-options}

- `-p, --profile <profile>` - Kullanılacak yapılandırma profili
- `-i, --interactive` - Etkileşimli mod (konteynere bağlan)
- `--task <task>` - Hedefte yapılandırılmış bir görevi çalıştır
- `--repl` - `$target` kullanılabilir durumdayken bir REPL oturumu başlat
- `-t, --timeout <duration>` - Komut zaman aşımı (ör. 30s, 5m)
- `-e, --env <key=value>` - Ortam değişkenleri (birden fazla kez kullanılabilir)
- `-d, --cwd <path>` - Konteyner içindeki çalışma dizini
- `-u, --user <user>` - Komutun çalıştırılacağı kullanıcı
- `--parallel` - Birden fazla hedefte paralel olarak çalıştır
- `--max-concurrent <n>` - En fazla eşzamanlı yürütme (varsayılan: 10)
- `--fail-fast` - Paralel modda ilk hatada dur
- `--max-failures <n>` - `n` hatadan sonra veya filonun belirli bir yüzdesinde (`20%`) dur
- `-v, --verbose` - Ayrıntılı çıktıyı etkinleştir
- `-q, --quiet` - Çıktıyı bastır
- `--dry-run` - Çalıştırmadan yürütmeyi önizle

## Örnekler {#examples}

### Temel Komut Çalıştırma {#basic-command-execution}

Konteynerlerde basit komutlar çalıştırın:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Etkileşimli Kabuk {#interactive-shell}

Etkileşimli kabuk oturumları başlatın:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Betik Çalıştırma {#script-execution}

Betikleri konteyner bağlamıyla çalıştırın:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Görev Çalıştırma {#task-execution}

Konteynerlerde yapılandırılmış görevleri çalıştırın:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL Modu {#repl-mode}

Konteyner bağlamıyla REPL başlatın:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Çoklu Hedef Çalıştırma {#multiple-target-execution}

Birden fazla hedefte çalıştırın:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Ortam Değişkenleri {#environment-variables}

Yürütme için ortam değişkenlerini ayarlayın:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Gizli Depodan Gelen Değerler {#values-from-the-secret-store}

`secret://name` değeri bu makinenin deposundan okur ve uzak sürecin ortamı üzerinden iletir:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Değer hiçbir zaman bir komut satırının parçası haline gelmez — ne kabuk geçmişinde, ne çağrıyı yankılayan bir günlükte, ne de her iki makinedeki `ps` çıktısında — ve aktarılmadan önce maskeleyiciye kaydedilir; bu sayede komut değeri yazdırsa bile çıktıda, olaylarda ve hata mesajlarında sansürlenir.

Hiçbir şeyin tutmadığı bir anahtara yapılan başvuru, dağıtımın ortasında değil, hiçbir yerde hiçbir şey çalışmadan önce anahtarın adını vererek başarısız olur.

### Çalışma Dizini {#working-directory}

Komut için çalışma dizinini ayarlayın:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Zaman Aşımı Kontrolü {#timeout-control}

Yürütme zaman aşımlarını ayarlayın:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Kullanıcı Bağlamı {#user-context}

Komutları belirli bir kullanıcı olarak çalıştırın:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Hedef Türleri {#target-types}

### Docker Konteynerleri {#docker-containers}

Docker konteynerlerinde çalıştırın:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes Pod'ları {#kubernetes-pods}

Kubernetes pod'larında çalıştırın:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Gelişmiş Kullanım {#advanced-usage}

### Paralel Çalıştırma {#parallel-execution}

Birden fazla hedefte aynı anda komut çalıştırın:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Komut Zincirleme {#command-chaining}

Birden fazla komutu zincirleyin:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Betik Bağlamı {#script-context}

Betikler konteyner bağlamına erişebilir:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Etkileşimli Test {#interactive-testing}

Hata ayıklama için etkileşimli modu kullanın:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Yapılandırma {#configuration}

Varsayılanları `.xec/config.yaml` içinde yapılandırın:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Docker'a Özgü Özellikler {#docker-specific-features}

### Docker Exec Seçenekleri {#docker-exec-options}

Komut, seçeneklerle birlikte `docker exec` çağrısına eşlenir:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Konteyner Durumları {#container-states}

- Konteyner çalışıyor olmalıdır
- Konteyner adını veya kimliğini kullanın
- Adlar üzerinde desen eşleştirmeyi destekler

## Kubernetes'e Özgü Özellikler {#kubernetes-specific-features}

### Kubectl Exec Seçenekleri {#kubectl-exec-options}

Komut, seçeneklerle birlikte `kubectl exec` çağrısına eşlenir:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Pod Seçimi {#pod-selection}

- Pod `Running` durumunda olmalıdır
- Ad alanı (namespace) yapılandırmadan gelir
- Çok konteynerli pod'lar için konteyner seçimi yapılır

## Hata Yönetimi {#error-handling}

Komut yaygın hataları ele alır:

- Konteyner/pod bulunamadı
- Konteyner çalışmıyor
- Konteyner içinde komut bulunamadı
- İzin reddedildi
- Zaman aşımı aşıldı

Ayrıntılı hata bilgisi için `-v, --verbose` kullanın.

## Performans Notları {#performance-considerations}

- Komutlar doğrudan konteynerlerde çalışır (SSH ek yükü yoktur)
- Birden fazla hedef için paralel çalıştırma
- Büyük çıktılar için akış işleme
- Toplu işlemler için verimlidir

## Güvenlik Notları {#security-notes}

- Konteyner kullanıcı izinlerine saygı gösterir
- Ortam değişkenleri günlüğe kaydedilmez
- Hassas komutlar için `--quiet` kullanılmalıdır
- Güvenli girdi için etkileşimli mod kullanılır

## Sorun Giderme {#troubleshooting}

### Konteyner Bulunamadı {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod Hazır Değil {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### İzin Reddedildi {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## İlgili Komutlar {#related-commands}

- [on](on.md) - SSH sunucularında komut çalıştırın
- [run](run.md) - Betik ve görev çalıştırın
- [logs](logs.md) - Konteyner/pod günlüklerini görüntüleyin

## Çıktı {#output}

`stdout` yanıtı taşır; `stderr` ise bu yanıtın üretilmesine dair söylenen her şeyi taşır. Tek bir hedefle, hedefin `stdout` çıktısı bayt bayt doğrudan aktarılır; dolayısıyla `xec in app "cat /etc/hosts" > hosts` dosyayı başka hiçbir şey eklemeden yazar. Birden fazla hedefte aynı çıktılar gruplanır, böylece farklı sonuç veren hedef hemen görünür olur. Bir komutun kendi `stderr` çıktısı `--verbose` gerektirmeden her zaman `stderr`'e ulaşır.

`-o json` tüm bunları tek bir belgeyle değiştirir — [on](on.md) komutunun ürettiğiyle aynı biçimdedir, böylece birini okuyan betik diğerini de okuyabilir.

## Çıkış Kodları {#exit-codes}

- `0` - Her hedef başarılı oldu
- Yalnızca tek bir hedef çalıştırıldığında ve sıfırdan farklı bir kodla çıktığında komutun kendi çıkış kodu — böylece `xec in app "test -f /etc/passwd"` bir `if` içinde kullanılabilir
- `1` - Diğer her durum: ulaşılamayan bir hedef, hiçbir şeyle eşleşmeyen bir desen, bildirilecek tek bir çıkış kodu olmadan başarısız olan birden fazla hedef
