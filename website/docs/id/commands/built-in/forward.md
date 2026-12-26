---
title: "forward"
description: "Meneruskan port dari target jarak jauh ke mesin lokal"
slug: "/id/docs/commands/built-in/forward"
locale: "id"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Meneruskan port antara sistem lokal dan target jarak jauh (host SSH, kontainer Docker, pod Kubernetes).

## Sinopsis {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Deskripsi {#description}

Perintah `forward` membuat terowongan penerusan port antara mesin lokal Anda dan target jarak jauh. Perintah ini mendukung penerusan port SSH, pemetaan port kontainer Docker, dan penerusan port pod Kubernetes.

## Argumen {#arguments}

- `<target>` - Target asal penerusan (host SSH, kontainer Docker, atau pod Kubernetes)
- `<port-mapping>` - Spesifikasi pemetaan port (lihat Format Pemetaan Port di bawah)

### Format Pemetaan Port {#port-mapping-format}

Pemetaan port dapat ditentukan sebagai:
- `PORT` - Teruskan nomor port yang sama (local:PORT → remote:PORT)
- `LOCAL:REMOTE` - Teruskan port lokal ke port jarak jauh yang berbeda
- `0:REMOTE` - Pilih otomatis port lokal yang tersedia
- `PORT1,PORT2` - Teruskan beberapa port sekaligus (dipisahkan koma)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Beberapa pemetaan kustom

## Opsi {#options}

### Opsi Umum {#common-options}

- `-o, --output <format>` - Format keluaran: `text` (bawaan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Jalur ke berkas konfigurasi

### Opsi Tambahan {#general-options}

- `-p, --profile <profile>` - Profil konfigurasi yang digunakan
- `-i, --interactive` - Mode interaktif untuk menyiapkan penerusan port
- `-b, --bind <address>` - Alamat bind lokal (bawaan: 127.0.0.1)
- `-r, --reverse` - Penerusan port terbalik (jarak jauh ke lokal) - khusus target SSH
- `--background` - Jalankan penerusan port di latar belakang
- `-v, --verbose` - Aktifkan keluaran rinci
- `-q, --quiet` - Sembunyikan keluaran
- `--dry-run` - Pratinjau penerusan port tanpa membuatnya secara nyata

## Contoh {#examples}

### Penerusan Port Dasar {#basic-port-forwarding}

Teruskan port layanan yang umum digunakan:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Pemetaan Port Kustom {#custom-port-mapping}

Petakan ke port lokal yang berbeda:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Pemilihan Port Otomatis {#auto-port-selection}

Biarkan Xec memilih port lokal yang tersedia:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Alamat Bind yang Berbeda {#different-bind-addresses}

Kendalikan alamat bind lokal:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Mode Latar Belakang {#background-mode}

Jalankan penerusan port di latar belakang:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Mode Interaktif {#interactive-mode}

Gunakan dialog interaktif untuk konfigurasi:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Jenis Target {#target-types}

### Host SSH {#ssh-hosts}

Teruskan port melalui terowongan SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Kontainer Docker {#docker-containers}

Teruskan port dari kontainer Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pod Kubernetes {#kubernetes-pods}

Teruskan port dari pod Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Penggunaan Lanjutan {#advanced-usage}

### Penerusan Banyak Port {#multiple-port-forwarding}

Teruskan beberapa port secara bersamaan:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Rantai Terowongan {#tunnel-chains}

Buat skenario penerusan yang kompleks:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Penemuan Layanan {#service-discovery}

Gunakan dengan pola penemuan layanan:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Konfigurasi {#configuration}

Tetapkan opsi bawaan `forward` di `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Keamanan Jaringan {#network-security}

### Keamanan Alamat Bind {#bind-address-security}

- `127.0.0.1` (bawaan) - Hanya akses lokal
- `0.0.0.0` - Dapat diakses melalui jaringan (gunakan dengan hati-hati)
- IP spesifik - Bind ke antarmuka jaringan tertentu

### Pertimbangan Firewall {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

**Port sudah digunakan:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Izin ditolak (port < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Koneksi ditolak:**
- Pastikan layanan target sedang berjalan
- Periksa aturan firewall
- Konfirmasikan konfigurasi target

### Penelusuran Kesalahan {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Pembersihan {#cleanup}

Penerusan port dibersihkan secara otomatis ketika:
- Proses dihentikan (Ctrl+C)
- Sesi terminal berakhir
- Sistem dimatikan

Untuk penerusan di latar belakang:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Pertimbangan Kinerja {#performance-considerations}

- Penerusan SSH menambah beban enkripsi
- Penerusan Docker menggunakan socat untuk efisiensi
- Penerusan Kubernetes menggunakan kubectl bawaan
- Beberapa port berbagi terowongan yang sama jika memungkinkan

## Batasan {#limitations}

- Penerusan terbalik (`-r`) hanya tersedia untuk target SSH
- Penerusan UDP tidak didukung
- Penerusan port dinamis (SOCKS) tidak tersedia
- Maksimal 65535 port per target

## Perintah Terkait {#related-commands}

- [on](on.md) - Jalankan perintah di host SSH
- [in](in.md) - Jalankan perintah di kontainer/pod
- [copy](copy.md) - Transfer berkas ke/dari target

## Kode Keluar {#exit-codes}

- `0` - Berhasil, penerusan terbentuk
- `1` - Kesalahan umum
- `2` - Argumen tidak valid
- `3` - Target tidak ditemukan
- `4` - Pengikatan port gagal
- `5` - Kesalahan jaringan
