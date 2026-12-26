---
title: "Pemecahan Masalah Konfigurasi"
description: "Panduan pemecahan masalah untuk isu konfigurasi Xec yang umum"
slug: "/id/docs/configuration/advanced/troubleshooting"
locale: "id"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Pemecahan Masalah Konfigurasi {#configuration-troubleshooting}

Panduan ini membantu Anda mendiagnosis dan menyelesaikan masalah konfigurasi yang umum terjadi di Xec. Setiap bagian membahas masalah spesifik, penyebabnya, serta solusinya.

## Alat Diagnostik {#diagnostic-tools}

### Debugging Konfigurasi {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Diagnostik Bawaan {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Masalah Umum {#common-issues}

## Kesalahan Sintaks YAML {#yaml-syntax-errors}

### Masalah: YAML Tidak Valid {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Solusi {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Tips Debugging {#debugging-tips}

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

## Masalah Resolusi Variabel {#variable-resolution-issues}

### Masalah: Variabel Tidak Terdefinisi {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Solusi {#solutions}

#### 1. Definisikan Variabel {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Sediakan Nilai Default {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Periksa Jalur Variabel {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Masalah: Referensi Variabel Melingkar {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Solusi {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Masalah Koneksi Target {#target-connection-issues}

### Masalah: Koneksi SSH Gagal {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Langkah Diagnostik {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Solusi Umum {#common-solutions}

#### 1. Periksa Konfigurasi SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Perbaiki Izin Kunci {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Tambahkan Host ke Known Hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Masalah: Koneksi Docker Gagal {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Solusi {#solutions-1}

#### 1. Periksa Layanan Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Konfigurasikan Soket Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Masalah: Koneksi Kubernetes Gagal {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Solusi {#solutions-2}

#### 1. Periksa Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Konfigurasikan Konteks {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Masalah Eksekusi Tugas {#task-execution-issues}

### Masalah: Tugas Tidak Ditemukan {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Solusi {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Masalah: Parameter Tugas Hilang {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Solusi {#solution-2}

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

### Masalah: Langkah Tugas Gagal {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Langkah Debugging {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Masalah Profil {#profile-issues}

### Masalah: Profil Tidak Ditemukan {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Solusi {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Masalah: Kesalahan Pewarisan Profil {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Solusi {#solution-3}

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

## Masalah Variabel Lingkungan {#environment-variable-issues}

### Masalah: Variabel Lingkungan Tidak Diatur {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Solusi {#solutions-5}

#### 1. Atur Variabel Lingkungan {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Gunakan Berkas .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Sediakan Default {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Masalah Izin {#permission-issues}

### Masalah: Izin Ditolak {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Solusi {#solutions-6}

#### 1. Gunakan Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Perbaiki Izin Berkas {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Jalankan sebagai Pengguna Berbeda {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Masalah Manajemen Rahasia {#secret-management-issues}

### Masalah: Rahasia Tidak Ditemukan {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Solusi {#solutions-7}

#### 1. Tambahkan Rahasia {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Konfigurasikan Penyedia Rahasia {#2-configure-secret-provider}

Penyedia yang didukung adalah `local` (penyimpanan berkas terenkripsi, default), `env` (variabel lingkungan), dan `git` (berkas terenkripsi di dalam repositori):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Masalah Performa {#performance-issues}

### Masalah: Pemuatan Konfigurasi Lambat {#problem-slow-configuration-loading}

### Solusi {#solutions-8}

#### 1. Hindari Substitusi Perintah yang Mahal {#1-avoid-expensive-command-substitutions}

Setiap referensi `${cmd:...}` mengeksekusi perintah shell pada waktu pemuatan konfigurasi. Pastikan perintah tersebut tetap cepat, atau ganti dengan nilai statis maupun variabel lingkungan:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Aktifkan Pencatatan Debug untuk Menemukan Bottleneck {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Masalah: Pool Koneksi Penuh {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Solusi {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Kesalahan Validasi {#validation-errors}

### Masalah: Validasi Skema Gagal {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Solusi {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Masalah: Ketidakcocokan Tipe {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Solusi {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Masalah Impor dan Modul {#import-and-module-issues}

### Masalah: Berkas Impor Tidak Ditemukan {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Solusi {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Strategi Debugging {#debugging-strategies}

### 1. Pengujian Bertahap {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Pengujian Isolasi {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Output Verbose {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Inspeksi Konfigurasi {#4-configuration-inspection}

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

## Prosedur Pemulihan {#recovery-procedures}

### Pencadangan Konfigurasi {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Atur Ulang Konfigurasi {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Mendapatkan Bantuan {#getting-help}

### Bantuan Bawaan {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Sumber Daya Dukungan {#support-resources}

1. **Dokumentasi**: [Dokumentasi Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Melaporkan Masalah {#reporting-issues}

Saat melaporkan masalah, sertakan:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Tips Pencegahan {#prevention-tips}

### 1. Gunakan Kontrol Versi {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Uji Perubahan {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Dokumentasikan Perubahan {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Gunakan Profil {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Pantau Konfigurasi {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Langkah Selanjutnya {#next-steps}

- [Validasi](./validation.md) - Validasi konfigurasi
- [Praktik Terbaik](./best-practices.md) - Hindari masalah umum

## Lihat Juga {#see-also}

- [Ikhtisar Konfigurasi](../overview.md) - Dasar-dasar konfigurasi
- [Masalah yang Diketahui](https://github.com/xec-sh/xec/issues) - GitHub issues
