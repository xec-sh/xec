---
title: "on"
description: "SSH ana bilgisayarlarında komut çalıştırın"
slug: "/tr/docs/commands/built-in/on"
locale: "tr"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

SSH ana bilgisayarlarında komut çalıştırın.

## Özet {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Açıklama {#description}

`on` komutu, uzak SSH ana bilgisayarlarında komutları, betikleri veya görevleri çalıştırır. Paralel işlemler, desen eşleştirme ve doğrudan SSH bağlantıları desteğiyle birleşik bir SSH yürütme deneyimi sunar.

## Argümanlar {#arguments}

- `<hosts>` - SSH ana bilgisayar belirtimi (desenler desteklenir)
- `[command...]` - Çalıştırılacak komut (REPL/etkileşimli modlar için isteğe bağlıdır)

### Ana Bilgisayar Belirtimi {#host-specification}

Ana bilgisayarlar şu şekillerde belirtilebilir:
- `hosts.name` - Yapılandırılmış SSH ana bilgisayarı
- `hosts.*` - Yapılandırılmış tüm SSH ana bilgisayarları
- `hosts.web-*` - Desen eşleştirme
- `{hosts.web1,hosts.web2}` - Birden fazla belirli ana bilgisayar
- `user@hostname` - Doğrudan SSH bağlantısı
- `hostname` - Doğrudan bağlantı (geçerli kullanıcıyı kullanır)

## Seçenekler {#options}

### Ortak Seçenekler {#common-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu

### Genel Seçenekler {#general-options}

- `-p, --profile <profile>` - Kullanılacak yapılandırma profili
- `-i, --interactive` - Ana bilgisayarları ve seçenekleri seçmek için etkileşimli mod
- `--task <task>` - Ana bilgisayarlarda yapılandırılmış bir görevi çalıştır
- `--repl` - $target erişilebilir durumda olacak şekilde bir REPL oturumu başlat
- `-t, --timeout <duration>` - Komut zaman aşımı (ör. 30s, 5m)
- `-e, --env <key=value>` - Ortam değişkenleri (birden çok kez kullanılabilir)
- `-d, --cwd <path>` - Uzak ana bilgisayardaki çalışma dizini
- `-u, --user <user>` - Komutun çalıştırılacağı kullanıcı (yapılandırmayı geçersiz kılar)
- `--parallel` - Birden fazla ana bilgisayarda paralel olarak çalıştır
- `--max-concurrent <n>` - Maksimum eşzamanlı yürütme sayısı (varsayılan: 10)
- `--fail-fast` - Paralel modda ilk hatada dur
- `--max-failures <n>` - `n` hatadan sonra veya filonun belirli bir oranında (`20%`) dur
- `-v, --verbose` - Ayrıntılı çıktıyı etkinleştir
- `-q, --quiet` - Çıktıyı bastır
- `--dry-run` - Çalıştırmadan yürütmeyi önizle

## Örnekler {#examples}

### Temel Komut Çalıştırma {#basic-command-execution}

SSH ana bilgisayarlarında basit komutlar çalıştırın:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Paralel Çalıştırma {#parallel-execution}

Komutları aynı anda birden fazla ana bilgisayarda çalıştırın:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Özdeş çıktılar gruplanır; böylece farklı davranan makineyi aramak zorunda
kalmaz, doğrudan görürsünüz:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Her iki sınır da yeni ana bilgisayarların *başlatılmasını* durdurur. Halihazırda
çalışmakta olan ana bilgisayarların tamamlanmasına izin verilir; böylece sonuçları
atılmak yerine raporlanır ve hiç başlatılmayan her ana bilgisayarın adı belirtilir.

### Betik Çalıştırma {#script-execution}

SSH bağlamıyla betikler çalıştırın:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Görev Çalıştırma {#task-execution}

Ana bilgisayarlarda yapılandırılmış görevleri çalıştırın:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL Modu {#repl-mode}

SSH bağlamıyla REPL başlatın:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Etkileşimli Mod {#interactive-mode}

Yapılandırma için etkileşimli istemleri kullanın:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Ortam Değişkenleri {#environment-variables}

Uzak yürütme için ortam değişkenlerini ayarlayın:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Çalışma Dizini {#working-directory}

Uzak çalışma dizinini ayarlayın:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Zaman Aşımı Kontrolü {#timeout-control}

Yürütme zaman aşımlarını ayarlayın:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Kullanıcı Geçersiz Kılma {#user-override}

Farklı bir kullanıcı olarak çalıştırın:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Gelişmiş Kullanım {#advanced-usage}

### Desen Eşleştirme {#pattern-matching}

Birden fazla ana bilgisayar seçmek için desenleri kullanın:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Doğrudan SSH Bağlantıları {#direct-ssh-connections}

Yapılandırmada yer almayan ana bilgisayarlara bağlanın:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Paralel Çalıştırma Kontrolü {#parallel-execution-control}

Paralel yürütmede ince ayar yapın:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Komut Zincirleme {#command-chaining}

Birden fazla komut çalıştırın:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Betik Bağlamı {#script-context}

Betikler SSH bağlamına erişebilir:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Yapılandırma {#configuration}

`.xec/config.yaml` dosyasında SSH ana bilgisayarlarını yapılandırın:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## SSH Özellikleri {#ssh-features}

### Bağlantı Seçenekleri {#connection-options}

Komut, SSH yapılandırmasına uyar:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Kimlik Doğrulama {#authentication}

Birden fazla kimlik doğrulama yöntemini destekler:
- SSH anahtarları (tercih edilen)
- SSH agent
- Parola ile kimlik doğrulama
- SSH config ProxyJump

### Bağlantı Havuzlama {#connection-pooling}

Bağlantılar verimlilik için havuzlanır:
- Mevcut bağlantıları yeniden kullanır
- Paralel komutlar bağlantıları paylaşır
- Çıkışta otomatik temizlik yapar

## Hata Yönetimi {#error-handling}

Komut, SSH hatalarını düzgün bir şekilde ele alır:

- Bağlantı reddedildi
- Kimlik doğrulama başarısız
- Ana bilgisayara ulaşılamıyor
- Komut bulunamadı
- İzin reddedildi
- Zaman aşımı aşıldı

Ayrıntılı hata bilgileri için `-v, --verbose` seçeneğini kullanın.

## Performans Değerlendirmeleri {#performance-considerations}

- Bağlantı havuzlama ek yükü azaltır
- Birden fazla ana bilgisayar için paralel yürütme sunar
- Büyük çıktılar için akış (streaming) kullanır
- Toplu işlemler için verimlidir

## Güvenlik Notları {#security-notes}

- Parolalar yerine SSH anahtarları tercih edilir
- Parolalar ortam değişkenlerinden okunur
- Hassas veriler günlüğe kaydedilmez
- SSH known_hosts dosyasına uyar

## Sorun Giderme {#troubleshooting}

### Bağlantı Sorunları {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Kimlik Doğrulama Sorunları {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Zaman Aşımı Sorunları {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## İlgili Komutlar {#related-commands}

- [in](in.md) - Konteynerlerde/podlarda çalıştır
- [run](run.md) - Betikleri ve görevleri çalıştır
- [forward](forward.md) - SSH port yönlendirme

## Çıktı {#output}

stdout sonucu taşır; stderr ise onu üretmek hakkında söylenen her şeyi taşır.
İlerleme durumu, uyarılar, ana bilgisayar bazlı hatalar ve son özet birer tanılama
çıktısıdır; bu nedenle `xec on web-1 "cat /etc/hosts" > hosts` dosyaya yalnızca
içeriği yazar, başka hiçbir şey yazmaz.

Tek bir ana bilgisayarda stdout bayt bayt doğrudan aktarılır — kırpma veya ön ek
eklenmez. Birden fazla ana bilgisayarda çıktı yukarıda gösterildiği gibi gruplanır
ve gruplanmış raporun kendisi yanıt olduğundan stdout'a yazılır.

Komutun kendi stderr çıktısı her zaman stderr'e ulaşır. Bunun için `--verbose`
gerekmez.

`-o json` tüm bunların yerini tek bir belgeyle değiştirir:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Boş olanlar da dahil olmak üzere her alan her zaman mevcuttur.

## Çıkış Kodları {#exit-codes}

- `0` - Her ana bilgisayar başarılı oldu
- Tam olarak bir ana bilgisayar çalıştırıldığında ve sıfırdan farklı bir kodla
  çıktığında komutun kendi çıkış kodu — böylece `xec on web-1 "test -f /etc/nginx.conf"`
  bir `if` içinde kullanılabilir
- `1` - Diğer her durum: ulaşılamayan bir ana bilgisayar, hiçbir şeyle eşleşmeyen
  bir desen veya bildirilecek tek bir çıkış kodu olmayan birden fazla başarısız
  ana bilgisayar
