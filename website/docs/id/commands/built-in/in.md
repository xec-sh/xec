---
title: "in"
description: "Menjalankan perintah di dalam kontainer Docker atau pod Kubernetes"
slug: "/id/docs/commands/built-in/in"
locale: "id"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Menjalankan perintah di dalam kontainer Docker atau pod Kubernetes.

## Sinopsis {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Deskripsi {#description}

Perintah `in` mengeksekusi perintah, skrip, atau tugas di dalam kontainer Docker dan pod Kubernetes. Perintah ini menyediakan antarmuka terpadu untuk eksekusi kontainer di berbagai runtime kontainer.

## Argumen {#arguments}

- `<target>` - Kontainer atau pod target (mendukung pola)
- `[command...]` - Perintah yang akan dijalankan (opsional, default ke shell interaktif)

### Pola Target {#target-patterns}

- `containers.name` - Kontainer Docker tertentu
- `pods.name` - Pod Kubernetes tertentu
- `containers.*` - Semua kontainer Docker
- `pods.*` - Semua pod Kubernetes
- `{containers.web,containers.api}` - Beberapa target tertentu

## Opsi {#options}

### Opsi Bersama {#common-options}

- `-o, --output <format>` - Format keluaran: `text` (default), `json`, `yaml`, `csv`
- `-c, --config <path>` - Path ke file konfigurasi

### Opsi Umum {#general-options}

- `-p, --profile <profile>` - Profil konfigurasi yang digunakan
- `-i, --interactive` - Mode interaktif (attach ke kontainer)
- `--task <task>` - Menjalankan tugas yang dikonfigurasi pada target
- `--repl` - Memulai sesi REPL dengan $target tersedia
- `-t, --timeout <duration>` - Batas waktu perintah (misalnya, 30s, 5m)
- `-e, --env <key=value>` - Variabel lingkungan (dapat digunakan berkali-kali)
- `-d, --cwd <path>` - Direktori kerja di dalam kontainer
- `-u, --user <user>` - Pengguna untuk menjalankan perintah
- `--parallel` - Menjalankan pada beberapa target secara paralel
- `--max-concurrent <n>` - Jumlah maksimum eksekusi bersamaan (default: 10)
- `--fail-fast` - Berhenti pada kegagalan pertama dalam mode paralel
- `--max-failures <n>` - Berhenti setelah `n` kegagalan, atau persentase dari armada (`20%`)
- `-v, --verbose` - Aktifkan keluaran terperinci
- `-q, --quiet` - Sembunyikan keluaran
- `--dry-run` - Pratinjau eksekusi tanpa menjalankannya

## Contoh {#examples}

### Eksekusi Perintah Dasar {#basic-command-execution}

Menjalankan perintah sederhana di dalam kontainer:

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

### Shell Interaktif {#interactive-shell}

Memulai sesi shell interaktif:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Eksekusi Skrip {#script-execution}

Menjalankan skrip dengan konteks kontainer:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Eksekusi Tugas {#task-execution}

Menjalankan tugas yang dikonfigurasi di dalam kontainer:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Mode REPL {#repl-mode}

Memulai REPL dengan konteks kontainer:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Eksekusi Banyak Target {#multiple-target-execution}

Menjalankan pada beberapa target:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Variabel Lingkungan {#environment-variables}

Mengatur variabel lingkungan untuk eksekusi:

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

#### Nilai dari penyimpanan rahasia {#values-from-the-secret-store}

`secret://name` membaca nilai dari penyimpanan di mesin ini dan mengirimkannya melalui lingkungan proses remote:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Nilainya tidak pernah menjadi bagian dari baris perintah — tidak di riwayat shell, tidak di log yang menggemakan pemanggilan, tidak di `ps` pada mesin mana pun — dan nilai tersebut didaftarkan ke masker sebelum dikirim, sehingga diredaksi di keluaran, event, dan pesan error meskipun perintah mencetaknya.

Referensi ke kunci yang tidak dimiliki penyimpanan mana pun akan gagal sebelum apa pun berjalan di mana saja, dengan menyebutkan nama kuncinya, alih-alih gagal di tengah proses deployment.

### Direktori Kerja {#working-directory}

Mengatur direktori kerja untuk perintah:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Kontrol Batas Waktu {#timeout-control}

Mengatur batas waktu eksekusi:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Konteks Pengguna {#user-context}

Menjalankan perintah sebagai pengguna tertentu:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Tipe Target {#target-types}

### Kontainer Docker {#docker-containers}

Menjalankan di dalam kontainer Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pod Kubernetes {#kubernetes-pods}

Menjalankan di dalam pod Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Penggunaan Lanjutan {#advanced-usage}

### Eksekusi Paralel {#parallel-execution}

Menjalankan perintah pada beberapa target secara bersamaan:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Perantaian Perintah {#command-chaining}

Merangkai beberapa perintah:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Konteks Skrip {#script-context}

Skrip memiliki akses ke konteks kontainer:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Pengujian Interaktif {#interactive-testing}

Menggunakan mode interaktif untuk debugging:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Konfigurasi {#configuration}

Mengonfigurasi nilai default di `.xec/config.yaml`:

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

## Fitur Khusus Docker {#docker-specific-features}

### Opsi Docker Exec {#docker-exec-options}

Perintah ini dipetakan ke `docker exec` beserta opsinya:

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

### Status Kontainer {#container-states}

- Kontainer harus sedang berjalan
- Gunakan nama atau ID kontainer
- Mendukung pencocokan pola pada nama

## Fitur Khusus Kubernetes {#kubernetes-specific-features}

### Opsi Kubectl Exec {#kubectl-exec-options}

Perintah ini dipetakan ke `kubectl exec` beserta opsinya:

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

### Pemilihan Pod {#pod-selection}

- Pod harus berada dalam status Running
- Namespace diambil dari konfigurasi
- Pemilihan kontainer untuk pod multi-kontainer

## Penanganan Error {#error-handling}

Perintah ini menangani error umum:

- Kontainer/pod tidak ditemukan
- Kontainer tidak berjalan
- Perintah tidak ditemukan di dalam kontainer
- Izin ditolak
- Batas waktu terlampaui

Gunakan `-v, --verbose` untuk informasi error yang lebih terperinci.

## Pertimbangan Performa {#performance-considerations}

- Perintah berjalan langsung di dalam kontainer (tanpa overhead SSH)
- Eksekusi paralel untuk banyak target
- Pemrosesan stream untuk keluaran berukuran besar
- Efisien untuk operasi batch

## Catatan Keamanan {#security-notes}

- Menghormati izin pengguna kontainer
- Variabel lingkungan tidak dicatat ke log
- Perintah sensitif sebaiknya menggunakan `--quiet`
- Mode interaktif untuk masukan yang aman

## Pemecahan Masalah {#troubleshooting}

### Kontainer Tidak Ditemukan {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod Belum Siap {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Izin Ditolak {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Perintah Terkait {#related-commands}

- [on](on.md) - Menjalankan perintah pada host SSH
- [run](run.md) - Menjalankan skrip dan tugas
- [logs](logs.md) - Melihat log kontainer/pod

## Keluaran {#output}

stdout membawa jawabannya; stderr membawa segala sesuatu yang dikatakan tentang cara menghasilkannya. Dengan satu target, stdout-nya diteruskan byte demi byte, sehingga `xec in app "cat /etc/hosts" > hosts` menulis file tersebut dan tidak ada yang lain. Dengan beberapa target, keluaran yang identik dikelompokkan sehingga satu target yang berbeda dapat terlihat jelas. stderr milik perintah itu sendiri selalu mencapai stderr, tanpa memerlukan `--verbose`.

`-o json` menggantikan semuanya dengan satu dokumen — bentuk yang sama dengan yang dihasilkan [on](on.md), sehingga skrip yang membaca salah satunya dapat membaca yang lainnya.

## Kode Keluar {#exit-codes}

- `0` - Setiap target berhasil
- Kode keluar dari perintah itu sendiri, ketika tepat satu target dijalankan dan keluar dengan nilai bukan nol — sehingga `xec in app "test -f /etc/passwd"` dapat digunakan di dalam blok `if`
- `1` - Hal lainnya: target yang tidak dapat dijangkau, pola yang tidak cocok dengan apa pun, atau beberapa target gagal tanpa satu kode tunggal untuk dilaporkan
