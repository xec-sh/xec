---
title: "logs"
description: "Lihat dan streaming log dari target mana pun"
slug: "/id/docs/commands/built-in/logs"
locale: "id"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Lihat dan streaming log dari target lokal, host SSH, kontainer Docker, dan pod Kubernetes dengan kemampuan penyaringan serta analisis tingkat lanjut.

## Sinopsis {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Deskripsi {#description}

Perintah `logs` menyediakan tampilan dan streaming log terpadu di seluruh tipe target dalam lingkungan Xec Anda. Perintah ini mendukung streaming log real-time, penyaringan pola, kueri berbasis waktu, dan tugas analisis log. Jika tidak ada target yang ditentukan, perintah ini meluncurkan mode interaktif untuk membantu Anda memilih target dan mengonfigurasi opsi tampilan.

## Argumen {#arguments}

- `[target]` - Spesifikasi target (opsional untuk mode interaktif)
- `[path]` - Path file log (wajib untuk target SSH/lokal, opsional untuk kontainer/pod)

### Format Target {#target-format}

- `local` - Sistem file lokal
- `hosts.name` - Host SSH
- `containers.name` - Kontainer Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Semua kontainer (dukungan wildcard)
- `hosts.web-*` - Pencocokan pola

## Opsi {#options}

### Opsi Umum {#common-options}

- `-o, --output <format>` - Format output: `text` (bawaan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Path ke file konfigurasi

### Opsi Keseluruhan {#general-options}

- `-p, --profile <profile>` - Profil konfigurasi yang digunakan
- `-v, --verbose` - Aktifkan output verbose dengan informasi debug
- `-q, --quiet` - Sembunyikan output progres dan metadata
- `--dry-run` - Pratinjau operasi log tanpa mengeksekusinya

### Opsi Tampilan Log {#log-viewing-options}

- `-f, --follow` - Ikuti output log (streaming log baru secara real-time)
- `-n, --tail <lines>` - Jumlah baris yang ditampilkan dari bagian akhir (bawaan: 50)
- `--since <time>` - Tampilkan log sejak stempel waktu tertentu (misalnya 10m, 1h, 2d)
- `--until <time>` - Tampilkan log hingga stempel waktu tertentu
- `-t, --timestamps` - Tampilkan stempel waktu bersama baris log
- `--previous` - Tampilkan log kontainer sebelumnya (khusus Kubernetes)

### Opsi Khusus Kontainer/Pod {#containerpod-specific-options}

- `--container <name>` - Nama kontainer (untuk pod dengan beberapa kontainer)

### Opsi Penyaringan {#filtering-options}

- `-g, --grep <pattern>` - Saring log berdasarkan pola regex
- `-v, --invert` - Balikkan kecocokan grep (kecualikan baris yang cocok)
- `-A, --after <lines>` - Tampilkan N baris setelah kecocokan grep
- `-B, --before <lines>` - Tampilkan N baris sebelum kecocokan grep
- `-C, --context <lines>` - Tampilkan N baris sebelum dan sesudah kecocokan grep

### Opsi Format Output {#output-format-options}

- `--no-color` - Nonaktifkan output berwarna untuk tingkat log
- `--json` - Keluarkan log sebagai JSON dengan metadata
- `--prefix` - Awali setiap baris dengan nama target
- `--timestamps` - Tambahkan stempel waktu ke baris log

### Opsi Multi-Target {#multi-target-options}

- `--parallel` - Lihat log dari beberapa target secara paralel
- `--aggregate` - Gabungkan log dari beberapa sumber (diurutkan berdasarkan waktu)

### Integrasi Tugas {#task-integration}

- `--task <task>` - Jalankan tugas analisis log pada log tersebut

## Contoh {#examples}

### Tampilan Log Dasar {#basic-log-viewing}

Lihat log terbaru dari berbagai tipe target:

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

### Streaming Log Real-time {#real-time-log-streaming}

Streaming log langsung dengan flag `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Penyaringan Berbasis Waktu {#time-based-filtering}

Saring log berdasarkan rentang waktu:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Penyaringan Pola dan Pencarian {#pattern-filtering-and-search}

Gunakan penyaringan bergaya grep untuk analisis log:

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

### Melihat Log Multi-Target {#multi-target-log-viewing}

Lihat log dari beberapa target secara bersamaan:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Pembacaan paralel dan teragregasi yang berbatas waktu menunggu setiap sumber yang diterima. Sumber yang gagal membuat perintah gagal sambil tetap mempertahankan output dari sumber yang berhasil. Mengikuti beberapa sumber dengan `--parallel --follow` akan membatalkan dan menggabungkan stream lainnya jika salah satu gagal.

`--aggregate` mengurutkan hasil yang berbatas waktu. Menggabungkannya dengan `--follow` akan ditolak sebelum terhubung. Gunakan `--parallel --follow --prefix` untuk output multi-sumber secara langsung. `--dry-run` menampilkan operasi yang dipilih tanpa membuka stream log.

### Fitur Khusus Kontainer dan Pod {#container-and-pod-specific-features}

Manfaatkan kemampuan khusus kontainer/pod:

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

### Pemformatan Output {#output-formatting}

Kendalikan format dan tampilan output:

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

### Tugas Analisis Log {#log-analysis-tasks}

Jalankan tugas analisis pada data log:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Mode Interaktif {#interactive-mode}

Gunakan mode interaktif untuk melihat log dengan panduan:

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

### Kasus Penggunaan Lanjutan {#advanced-use-cases}

Operasi dan alur kerja log yang kompleks:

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

## Konfigurasi Target {#target-configuration}

Target diselesaikan dari file `.xec/config.yaml` Anda:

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

## Spesifikasi Waktu {#time-specifications}

Nilai waktu mendukung beberapa format:

### Waktu Relatif {#relative-time}
- `5s`, `30s` - Detik
- `10m`, `45m` - Menit
- `2h`, `12h` - Jam
- `1d`, `7d` - Hari

### Waktu Absolut {#absolute-time}
- `2024-01-01T10:00:00Z` - Format ISO 8601
- `2024-01-01 10:00:00` - Format standar
- `Jan 1 10:00` - Format Syslog

### Format Ramah Manusia {#human-friendly}
- `1h ago`, `30m ago` - Deskripsi relatif
- `yesterday`, `today` - Referensi hari

## Penyaringan Pola Log {#log-pattern-filtering}

Opsi `--grep` mendukung pola regex lengkap:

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

## Format Output {#output-formats}

Jika stdout bukan terminal (pipe, CI, `NO_COLOR`), outputnya hanya berupa baris log saja: tanpa warna, tanpa spinner, tanpa banner, dan kecocokan grep tidak dibungkus dengan ANSI. `--no-color` memaksakan perilaku yang sama pada terminal. Mode follow mengalirkan baris ke dalam pipe begitu tiba.

### Output Standar {#standard-output}
Format bawaan yang mudah dibaca manusia dengan pewarnaan opsional:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Output JSON {#json-output}
Output terstruktur untuk pemrosesan terprogram:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Output Berawalan {#prefixed-output}
Output multi-target dengan identifikasi target:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Tugas Analisis Log {#log-analysis-tasks-1}

Buat tugas analisis kustom di konfigurasi Anda:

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

## Pertimbangan Performa {#performance-considerations}

### Performa Streaming {#streaming-performance}
- Gunakan `--tail` untuk membatasi volume log awal
- Terapkan filter `--grep` untuk mengurangi output
- Pertimbangkan `--since` untuk kueri yang dibatasi waktu

### Operasi Multi-Target {#multi-target-operations}
- `--parallel` meningkatkan performa untuk beberapa target
- Latensi jaringan memengaruhi performa target SSH

### File Log Berukuran Besar {#large-log-files}
- Streaming (`-f`) lebih efisien daripada pembacaan batch besar
- Penyaringan berbasis waktu (`--since`, `--until`) mengurangi pemrosesan
- Penyaringan grep dilakukan di sumbernya jika memungkinkan

## Penanganan Error {#error-handling}

Skenario error umum dan solusinya:

### Target Tidak Ditemukan {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### File Log Tidak Ditemukan {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Izin Ditolak {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Kontainer Tidak Berjalan {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Pertimbangan Keamanan {#security-considerations}

### Autentikasi SSH {#ssh-authentication}
- Gunakan autentikasi kunci SSH bila memungkinkan
- Hindari autentikasi kata sandi dalam otomasi
- Konfigurasikan verifikasi host-key SSH dengan benar

### Konten Log {#log-content}
- Data sensitif di dalam log ditampilkan apa adanya
- Gunakan `--grep` untuk menyaring informasi sensitif jika diperlukan
- Pertimbangkan kebijakan rotasi dan retensi log

### Akses File {#file-access}
- Pengguna SSH memerlukan izin baca ke file log
- Log kontainer dapat diakses melalui daemon Docker
- Log Kubernetes memerlukan izin RBAC yang sesuai

## Perintah Terkait {#related-commands}

- [on](on.md) - Jalankan perintah di host SSH
- [in](in.md) - Jalankan perintah di dalam kontainer/pod
- [copy](copy.md) - Salin file antar target
- [forward](forward.md) - Penerusan port (port forwarding)

## Konfigurasi {#configuration}

Tetapkan pengaturan bawaan perintah di `.xec/config.yaml`:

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

## Kode Keluar {#exit-codes}

- `0` - Berhasil
- `1` - Error umum (target tidak ditemukan, file tidak dapat diakses)
- `2` - Argumen atau opsi tidak valid
- `3` - Error konfigurasi
- `4` - Error jaringan/koneksi
- `5` - Error pemrosesan log

## Tips dan Praktik Terbaik {#tips-and-best-practices}

### Pemantauan Log yang Efisien {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Alur Kerja Analisis Log {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integrasi Otomasi {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
