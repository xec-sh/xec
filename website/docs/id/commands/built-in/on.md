---
title: "on"
description: "Menjalankan perintah pada host SSH"
slug: "/id/docs/commands/built-in/on"
locale: "id"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Menjalankan perintah pada host SSH.

## Sinopsis {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Deskripsi {#description}

Perintah `on` menjalankan perintah, skrip, atau tugas pada host SSH jarak jauh. Perintah ini menyediakan eksekusi SSH terpadu dengan dukungan untuk operasi paralel, pencocokan pola, dan koneksi SSH langsung.

## Argumen {#arguments}

- `<hosts>` - Spesifikasi host SSH (mendukung pola)
- `[command...]` - Perintah yang akan dijalankan (opsional untuk mode REPL/interaktif)

### Spesifikasi Host {#host-specification}

Host dapat ditentukan sebagai:
- `hosts.name` - Host SSH yang terkonfigurasi
- `hosts.*` - Semua host SSH yang terkonfigurasi
- `hosts.web-*` - Pencocokan pola
- `{hosts.web1,hosts.web2}` - Beberapa host tertentu
- `user@hostname` - Koneksi SSH langsung
- `hostname` - Koneksi langsung (menggunakan pengguna saat ini)

## Opsi {#options}

### Opsi Umum {#common-options}

- `-o, --output <format>` - Format keluaran: `text` (bawaan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Jalur ke berkas konfigurasi

### Opsi Lainnya {#general-options}

- `-p, --profile <profile>` - Profil konfigurasi yang digunakan
- `-i, --interactive` - Mode interaktif untuk memilih host dan opsi
- `--task <task>` - Menjalankan tugas yang telah dikonfigurasi pada host
- `--repl` - Memulai sesi REPL dengan $target tersedia
- `-t, --timeout <duration>` - Batas waktu perintah (misalnya, 30s, 5m)
- `-e, --env <key=value>` - Variabel lingkungan (dapat digunakan beberapa kali)
- `-d, --cwd <path>` - Direktori kerja pada host jarak jauh
- `-u, --user <user>` - Pengguna untuk menjalankan perintah (menimpa konfigurasi)
- `--parallel` - Menjalankan pada beberapa host secara paralel
- `--max-concurrent <n>` - Eksekusi bersamaan maksimum (bawaan: 10)
- `--fail-fast` - Berhenti pada kegagalan pertama dalam mode paralel
- `--max-failures <n>` - Berhenti setelah `n` kegagalan, atau persentase dari keseluruhan host (`20%`)
- `-v, --verbose` - Mengaktifkan keluaran rinci
- `-q, --quiet` - Menekan keluaran
- `--dry-run` - Pratinjau eksekusi tanpa benar-benar menjalankannya

## Contoh {#examples}

### Eksekusi Perintah Dasar {#basic-command-execution}

Menjalankan perintah sederhana pada host SSH:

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

### Eksekusi Paralel {#parallel-execution}

Menjalankan perintah pada beberapa host secara bersamaan:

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

Keluaran yang identik dikelompokkan, sehingga mesin yang hasilnya berbeda langsung terlihat tanpa perlu Anda cari:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Kedua batas tersebut menghentikan host baru agar tidak *dimulai*. Host yang sudah berjalan diizinkan untuk selesai, sehingga hasilnya tetap dilaporkan alih-alih dibuang, dan setiap host yang belum pernah dimulai akan disebutkan namanya.

### Eksekusi Skrip {#script-execution}

Menjalankan skrip dengan konteks SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Eksekusi Tugas {#task-execution}

Menjalankan tugas yang terkonfigurasi pada host:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Mode REPL {#repl-mode}

Memulai REPL dengan konteks SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Mode Interaktif {#interactive-mode}

Menggunakan perintah interaktif untuk konfigurasi:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Variabel Lingkungan {#environment-variables}

Mengatur variabel lingkungan untuk eksekusi jarak jauh:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Direktori Kerja {#working-directory}

Mengatur direktori kerja jarak jauh:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Kontrol Batas Waktu {#timeout-control}

Mengatur batas waktu eksekusi:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Penimpaan Pengguna {#user-override}

Menjalankan sebagai pengguna yang berbeda:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Penggunaan Lanjutan {#advanced-usage}

### Pencocokan Pola {#pattern-matching}

Menggunakan pola untuk memilih beberapa host:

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

### Koneksi SSH Langsung {#direct-ssh-connections}

Terhubung ke host yang tidak ada dalam konfigurasi:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Kontrol Eksekusi Paralel {#parallel-execution-control}

Menyesuaikan eksekusi paralel secara terperinci:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Perangkaian Perintah {#command-chaining}

Menjalankan beberapa perintah:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Konteks Skrip {#script-context}

Skrip memiliki akses ke konteks SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Konfigurasi {#configuration}

Konfigurasikan host SSH di `.xec/config.yaml`:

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

## Fitur SSH {#ssh-features}

### Opsi Koneksi {#connection-options}

Perintah ini mematuhi konfigurasi SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Autentikasi {#authentication}

Mendukung beberapa metode autentikasi:
- Kunci SSH (diutamakan)
- Agen SSH
- Autentikasi kata sandi
- Konfigurasi SSH ProxyJump

### Pengumpulan Koneksi {#connection-pooling}

Koneksi dikumpulkan (pooling) untuk efisiensi:
- Menggunakan kembali koneksi yang sudah ada
- Perintah paralel berbagi koneksi
- Pembersihan otomatis saat keluar

## Penanganan Kesalahan {#error-handling}

Perintah ini menangani kesalahan SSH dengan baik:

- Koneksi ditolak
- Autentikasi gagal
- Host tidak dapat dijangkau
- Perintah tidak ditemukan
- Izin ditolak
- Batas waktu terlampaui

Gunakan `-v, --verbose` untuk informasi kesalahan yang terperinci.

## Pertimbangan Kinerja {#performance-considerations}

- Pengumpulan koneksi mengurangi overhead
- Eksekusi paralel untuk beberapa host
- Streaming untuk keluaran berukuran besar
- Efisien untuk operasi batch

## Catatan Keamanan {#security-notes}

- Kunci SSH lebih diutamakan daripada kata sandi
- Kata sandi dibaca dari variabel lingkungan
- Data sensitif tidak dicatat dalam log
- Mematuhi `known_hosts` SSH

## Pemecahan Masalah {#troubleshooting}

### Masalah Koneksi {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Masalah Autentikasi {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Masalah Batas Waktu {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Perintah Terkait {#related-commands}

- [in](in.md) - Menjalankan di dalam kontainer/pod
- [run](run.md) - Menjalankan skrip dan tugas
- [forward](forward.md) - Penerusan port SSH

## Keluaran {#output}

stdout membawa jawaban; stderr membawa segala sesuatu yang menjelaskan proses penghasilannya. Progres, peringatan, kegagalan per host, dan penghitungan akhir semuanya adalah diagnostik, sehingga `xec on web-1 "cat /etc/hosts" > hosts` hanya menulis berkas tersebut dan tidak ada yang lain.

Dengan satu host, stdout-nya diteruskan apa adanya byte demi byte — tanpa pemangkasan, tanpa awalan. Dengan beberapa host, keluaran dikelompokkan seperti yang ditunjukkan di atas, dan laporan yang dikelompokkan itu sendiri adalah jawabannya, sehingga dikirim ke stdout.

stderr milik perintah itu sendiri selalu mencapai stderr. Ini tidak memerlukan `--verbose`.

`-o json` mengganti semuanya dengan satu dokumen:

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

Setiap bidang selalu hadir, termasuk yang kosong.

## Kode Keluar {#exit-codes}

- `0` - Setiap host berhasil
- Kode keluar perintah itu sendiri, ketika tepat satu host berjalan dan keluar dengan nilai bukan nol — sehingga `xec on web-1 "test -f /etc/nginx.conf"` dapat digunakan di dalam `if`
- `1` - Hal lainnya: host yang tidak dapat dijangkau, pola yang tidak cocok dengan apa pun, atau beberapa host yang gagal tanpa satu kode tunggal untuk dilaporkan
