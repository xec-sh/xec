---
title: "Yapılandırma Sorun Giderme"
description: "Yaygın Xec yapılandırma sorunları için sorun giderme kılavuzu"
slug: "/tr/docs/configuration/advanced/troubleshooting"
locale: "tr"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Yapılandırma Sorun Giderme {#configuration-troubleshooting}

Bu kılavuz, Xec'teki yaygın yapılandırma sorunlarını teşhis etmenize ve çözmenize yardımcı olur. Her bölüm belirli sorunları, nedenlerini ve çözümlerini kapsar.

## Tanılama Araçları {#diagnostic-tools}

### Yapılandırma Hata Ayıklama {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Yerleşik Tanılamalar {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Yaygın Sorunlar {#common-issues}

## YAML Sözdizimi Hataları {#yaml-syntax-errors}

### Sorun: Geçersiz YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Çözüm {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Hata Ayıklama İpuçları {#debugging-tips}

```bash
# Validate YAML syntax
yamllint .xec/config.yaml

# Use YAML validator
python -c "import yaml; yaml.safe_load(open('.xec/config.yaml'))"

# Common YAML issues:
# - Tabs instead of spaces
# - Inconsistent indentation
# - Missing colons
# - Unclosed quotes
```

## Değişken Çözümleme Sorunları {#variable-resolution-issues}

### Sorun: Tanımsız Değişken {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Çözümler {#solutions}

#### 1. Değişkeni Tanımlayın {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Varsayılan Değer Sağlayın {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Değişken Yolunu Kontrol Edin {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Sorun: Döngüsel Değişken Başvurusu {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Çözüm {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Hedef Bağlantı Sorunları {#target-connection-issues}

### Sorun: SSH Bağlantısı Başarısız {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Tanılama Adımları {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Yaygın Çözümler {#common-solutions}

#### 1. SSH Yapılandırmasını Kontrol Edin {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Anahtar İzinlerini Düzeltin {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Ana Bilgisayarı Known Hosts'a Ekleyin {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Sorun: Docker Bağlantısı Başarısız {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Çözümler {#solutions-1}

#### 1. Docker Hizmetini Kontrol Edin {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Docker Soketini Yapılandırın {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Sorun: Kubernetes Bağlantısı Başarısız {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Çözümler {#solutions-2}

#### 1. Kubeconfig'i Kontrol Edin {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Bağlamı Yapılandırın {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Görev Yürütme Sorunları {#task-execution-issues}

### Sorun: Görev Bulunamadı {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Çözümler {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Sorun: Görev Parametreleri Eksik {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Çözüm {#solution-2}

```bash
# Provide parameter
xec run deploy --param version=1.2.3
# or, when running the task by name:
xec deploy --version 1.2.3
```

```yaml
# Or set a default in the task definition
tasks:
  deploy:
    params:
      - name: version
        default: "latest"
```

### Sorun: Görev Adımı Başarısız Oldu {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Hata Ayıklama Adımları {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Profil Sorunları {#profile-issues}

### Sorun: Profil Bulunamadı {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Çözümler {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Sorun: Profil Kalıtımı Hatası {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Çözüm {#solution-3}

```yaml
# Ensure base profile exists
profiles:
  base:
    vars:
      environment: base
  
  production:
    extends: base  # Now valid
    vars:
      environment: production
```

## Ortam Değişkeni Sorunları {#environment-variable-issues}

### Sorun: Ortam Değişkeni Ayarlanmamış {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Çözümler {#solutions-5}

#### 1. Ortam Değişkenini Ayarlayın {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. .env Dosyası Kullanın {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Varsayılan Değer Sağlayın {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## İzin Sorunları {#permission-issues}

### Sorun: İzin Reddedildi {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Çözümler {#solutions-6}

#### 1. Sudo Kullanın {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Dosya İzinlerini Düzeltin {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Farklı Bir Kullanıcı Olarak Çalıştırın {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Gizli Veri Yönetimi Sorunları {#secret-management-issues}

### Sorun: Gizli Veri Bulunamadı {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Çözümler {#solutions-7}

#### 1. Gizli Veri Ekleyin {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Gizli Veri Sağlayıcısını Yapılandırın {#2-configure-secret-provider}

Desteklenen sağlayıcılar `local` (şifreli dosya depolama, varsayılan), `env` (ortam değişkenleri) ve `git` (depodaki şifreli dosya) şeklindedir:

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Performans Sorunları {#performance-issues}

### Sorun: Yavaş Yapılandırma Yükleme {#problem-slow-configuration-loading}

### Çözümler {#solutions-8}

#### 1. Pahalı Komut Yerine Koymalardan Kaçının {#1-avoid-expensive-command-substitutions}

Her `${cmd:...}` başvurusu, yapılandırma yükleme sırasında bir kabuk komutu çalıştırır. Bu komutları hızlı tutun veya bunları statik değerler ya da ortam değişkenleriyle değiştirin:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Darboğazı Bulmak İçin Hata Ayıklama Günlüğünü Etkinleştirin {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Sorun: Bağlantı Havuzu Tükendi {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Çözüm {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Doğrulama Hataları {#validation-errors}

### Sorun: Şema Doğrulaması Başarısız {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Çözüm {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Sorun: Tür Uyuşmazlığı {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Çözüm {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## İçe Aktarma ve Modül Sorunları {#import-and-module-issues}

### Sorun: İçe Aktarma Dosyası Bulunamadı {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Çözümler {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Hata Ayıklama Stratejileri {#debugging-strategies}

### 1. Artımlı Test Etme {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. İzolasyon Testi {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Ayrıntılı Çıktı {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Yapılandırma İncelemesi {#4-configuration-inspection}

```bash
# Show resolved configuration
xec config view

# Show specific sections
xec config targets list
xec config tasks list
xec config vars list

# Export configuration as JSON
xec config list --json > config-snapshot.json
```

## Kurtarma Prosedürleri {#recovery-procedures}

### Yapılandırma Yedekleme {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Yapılandırmayı Sıfırlama {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Yardım Alma {#getting-help}

### Yerleşik Yardım {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Destek Kaynakları {#support-resources}

1. **Belgelendirme**: [Xec belgelendirmesi](../../introduction/index.md)
2. **GitHub Sorunları**: https://github.com/xec-sh/xec/issues

### Sorun Bildirme {#reporting-issues}

Sorun bildirirken şunları ekleyin:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Önleme İpuçları {#prevention-tips}

### 1. Sürüm Kontrolü Kullanın {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Değişiklikleri Test Edin {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Değişiklikleri Belgelendirin {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Profilleri Kullanın {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Yapılandırmayı İzleyin {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Sonraki Adımlar {#next-steps}

- [Doğrulama](./validation.md) - Yapılandırma doğrulama
- [En İyi Uygulamalar](./best-practices.md) - Yaygın sorunlardan kaçının

## Ayrıca Bakınız {#see-also}

- [Yapılandırma Genel Bakış](../overview.md) - Yapılandırma temelleri
- [Bilinen Sorunlar](https://github.com/xec-sh/xec/issues) - GitHub sorunları
