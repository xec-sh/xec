---
title: "docker"
description: "Kelola kontainer, image, jaringan, dan volume Docker dari CLI Xec"
slug: "/id/docs/commands/built-in/docker"
locale: "id"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Kelola kontainer, image, jaringan, dan volume Docker.

## Sinopsis {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Deskripsi {#description}

Perintah `docker` membungkus operasi Docker yang umum digunakan: siklus hidup kontainer, pembuatan image, jaringan, volume, Compose, Swarm, serta sekumpulan layanan pengembangan prakonfigurasi (Redis, PostgreSQL, Kafka, dan lainnya) yang dapat dijalankan dalam satu baris.

Docker harus sudah terpasang dan daemon-nya dalam keadaan berjalan.

## Opsi Global {#global-options}

- `-o, --output <format>` - Format output: `text` (bawaan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Path ke file konfigurasi
- `--dry-run` - Pratinjau operasi tanpa mengeksekusinya

## Subperintah {#subcommands}

### Kontainer {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Jalankan kontainer baru
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Jalankan perintah di dalam kontainer yang sedang berjalan
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Hentikan kontainer (`-t, --time <seconds>`, bawaan 10)
- `remove [options] <containers...>` - Hapus kontainer (`-f, --force`); alias `rm`
- `logs [options] <container>` - Lihat log (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Image {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Bangun image dari Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Tarik image dari registri
- `remove [options] <images...>` - Hapus image (`-f, --force`); alias `rmi`
- `list` - Tampilkan daftar image; alias `ls`

### Layanan Prakonfigurasi {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Layanan pengembangan satu baris. Masing-masing menerima `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent`, dan `--data-path <path>`; flag khusus layanan tercantum di bawah ini.

`--persistent` saja sudah cukup: tanpa `--data-path`, data akan disimpan ke volume Docker bernama yang diturunkan dari nama kontainer, yang bertahan lebih lama daripada kontainernya sendiri. Menghapus layanan tetap mempertahankan path data dan volume yang disediakan oleh pengguna. Klaster Redis hanya menghapus jaringan yang dibuat oleh instans tersebut; jaringan bersama yang sudah ada tetap dipertahankan. Operasi penghentian atau penghapusan yang gagal dilaporkan sebagai kegagalan, termasuk node yang tertinggal akibat proses startup yang tidak selesai.

Proses startup klaster Redis memeriksa setiap node dan keanggotaan yang diharapkan sebelum selesai. Memulai ulang node yang tersimpan mempertahankan konfigurasi klasternya alih-alih mengeluarkan perintah pembuatan klaster baru.

Preset SSH menggunakan transpor SSH/SFTP Core untuk perintah dan transfer file. Opsi `connection` terprogramnya menggunakan kebijakan host-key yang sama dengan target SSH biasa, termasuk `knownHostsPath` dan `hostKeyChecking`; preset ini tidak menonaktifkan verifikasi maupun memanggil pembantu kata sandi terpisah.

- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Klaster Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka dengan Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Satu kontainer hanya dapat berjalan sebagai single node, sehingga `--no-single-node` ditolak alih-alih diabaikan secara diam-diam; untuk klaster sungguhan, definisikan node-node tersebut dalam file compose atau sebagai target terpisah.
- `ssh` - Kontainer server SSH untuk pengujian (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Tampilkan daftar layanan yang tersedia; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Buat dan jalankan layanan (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Hentikan dan hapus layanan (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Jaringan {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Buat jaringan (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Hapus jaringan; alias `rm`

### Volume {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Buat volume (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Hapus volume (`-f, --force`); alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Inisialisasi swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Keluar dari swarm (`-f, --force`)

### Pintasan {#shortcuts}

- `ps [options]` - Tampilkan daftar kontainer (`-a, --all`)
- `images` - Tampilkan daftar image
- `prune [options]` - Hapus data yang tidak terpakai (`-a, --all` termasuk image, `-v, --volumes`)
- `quick-start` - Pemulai layanan interaktif

## Contoh {#examples}

### Kontainer dan Image {#containers-and-images}

```bash
# Run a container with ports and a mounted volume
xec docker container run nginx:alpine -n web -p 8080:80 -v ./html:/usr/share/nginx/html -d

# Execute a command inside it
xec docker container exec web "nginx -t"

# Follow its logs
xec docker container logs web -f

# Build and tag an image
xec docker image build . -t my-app:latest

# Clean up
xec docker container stop web
xec docker container rm web
```

### Layanan Pengembangan {#development-services}

```bash
# Redis on the default port
xec docker service redis

# PostgreSQL with a persistent data directory
xec docker service postgres --password secret --persistent --data-path ./pgdata

# A three-master Redis cluster
xec docker service redis-cluster --masters 3 --replicas 1

# See what is available
xec docker service list
```

### Compose {#compose-1}

```bash
xec docker compose up --build
xec docker compose down -v
```

### Pemeliharaan {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Perintah Terkait {#related-commands}

- [in](./in.md) - Jalankan perintah di dalam kontainer yang dideklarasikan sebagai target
- [logs](./logs.md) - Streaming log dari target mana pun
- [copy](./copy.md) - Salin file ke dan dari kontainer

## Lihat Juga {#see-also}

- [Target Docker](../../configuration/targets/docker-targets.md) - Mendeklarasikan kontainer di `.xec/config.yaml`
- [Eksekusi Docker](../../targets/docker/overview.md) - Adapter Docker dan fluent API
