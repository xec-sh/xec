---
title: "copy"
description: "Menyalin file dan direktori antar target"
slug: "/id/docs/commands/built-in/copy"
locale: "id"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Menyalin file dan direktori antar target (lokal, host SSH, kontainer Docker, pod Kubernetes).

## Sinopsis {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Deskripsi {#description}

Perintah `copy` mentransfer file dan direktori antara berbagai target di lingkungan Xec Anda. Perintah ini mendukung penyalinan antara kombinasi apa pun dari sistem file lokal, host SSH, kontainer Docker, dan pod Kubernetes.

## Argumen {#arguments}

- `<source>` - Path sumber dalam format `[target:]path`
- `<destination>` - Path tujuan dalam format `[target:]path`

### Format Path {#path-format}

Path dapat ditentukan sebagai:
- `path` - Path lokal (relatif atau absolut)
- `local:path` - Path lokal eksplisit
- `hosts.name:path` - Path host SSH
- `containers.name:path` - Path kontainer Docker
- `pods.name:path` - Path pod Kubernetes

## Opsi {#options}

### Opsi Bersama {#common-options}

- `-o, --output <format>` - Format keluaran: `text` (default), `json`, `yaml`, `csv`
- `-c, --config <path>` - Path ke file konfigurasi

### Opsi Umum {#general-options}

- `-p, --profile <profile>` - Profil konfigurasi yang digunakan
- `-i, --interactive` - Mode interaktif untuk memilih file dan opsi
- `-r, --recursive` - Salin direktori secara rekursif
- `--preserve` - Pertahankan atribut file (stempel waktu, izin)
- `-f, --force` - Paksa penimpaan file yang sudah ada
- `--parallel` - Salin beberapa file secara paralel
- `--max-concurrent <n>` - Jumlah maksimum operasi penyalinan bersamaan (default: 4)
- `-v, --verbose` - Aktifkan keluaran terperinci
- `-q, --quiet` - Sembunyikan keluaran
- `--dry-run` - Pratinjau operasi penyalinan tanpa mengeksekusinya

## Contoh {#examples}

### Penyalinan File Dasar {#basic-file-copy}

Menyalin satu file dari lokal ke remote:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Penyalinan Direktori {#directory-copy}

Menyalin seluruh direktori dengan flag `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Beberapa Target {#multiple-targets}

Menyalin dari/ke beberapa target menggunakan wildcard:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Penyalinan Lintas Target {#cross-target-copy}

Menyalin langsung antara tipe target yang berbeda:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Penggunaan Lanjutan {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Pola dan Wildcard {#patterns-and-wildcards}

Perintah `copy` mendukung berbagai pencocokan pola:

- `*` - Mencocokkan karakter apa pun
- `?` - Mencocokkan satu karakter
- `{a,b,c}` - Ekspansi kurung kurawal
- `**` - Pencocokan rekursif (saat digunakan dalam path)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Resolusi Target {#target-resolution}

Target diresolusi dari file `.xec/config.yaml` Anda:

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Pertimbangan Performa {#performance-considerations}

- Gunakan `--parallel` untuk operasi banyak file
- Sesuaikan `--max-concurrent` berdasarkan kapasitas jaringan
- File berukuran besar di-stream, tidak dimuat ke memori
- Indikator progres ditampilkan untuk operasi yang lama

## Penanganan Error {#error-handling}

Perintah ini menangani error umum dengan baik:

- File sumber tidak ditemukan
- Izin tujuan ditolak
- Masalah konektivitas jaringan
- Target tidak dapat diakses
- Masalah ruang disk

Gunakan `-v, --verbose` untuk informasi error yang lebih terperinci.

## Catatan Keamanan {#security-notes}

- Autentikasi kunci SSH lebih diutamakan daripada kata sandi
- Izin file dipertahankan dengan `--preserve`
- File sementara dibersihkan jika terjadi kegagalan
- Data sensitif tidak dicatat dalam mode verbose

## Perintah Terkait {#related-commands}

- [on](on.md) - Menjalankan perintah pada host SSH
- [in](in.md) - Menjalankan perintah di dalam kontainer/pod
- [watch](watch.md) - Memantau perubahan pada file

## Konfigurasi {#configuration}

Nilai default perintah dapat diatur di `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Kode Keluar {#exit-codes}

- `0` - Berhasil
- `1` - Error umum
- `2` - Argumen tidak valid
- `3` - Sumber tidak ditemukan
- `4` - Error tujuan
- `5` - Error jaringan
