---
title: "Target Docker"
description: "Mengonfigurasi target kontainer Docker untuk eksekusi terkontainerisasi"
slug: "/id/docs/configuration/targets/docker-targets"
locale: "id"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Target Docker {#docker-targets}

Target Docker menjalankan perintah di dalam kontainer. Deklarasikan di bawah `targets.containers` dalam `.xec/config.yaml`; referensikan sebagai `containers.<name>`.

Sebuah target menyebutkan kontainer yang sudah ada (`container:`) atau sebuah image (`image:`). Keduanya berperilaku berbeda.

## Kontainer yang Sudah Ada {#existing-container}

Dengan `container:`, setiap perintah adalah `docker exec` di dalam kontainer yang sedang berjalan tersebut:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

Kontainer harus sudah berjalan; Xec tidak memulainya.

## Kontainer Sementara {#ephemeral-container}

Dengan `image:`, setiap perintah berjalan di dalam kontainer baru dari image tersebut, dan dihapus setelah perintah keluar:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

Dua perintah berturut-turut berjalan di dua kontainer yang berbeda — state tidak bertahan di antara keduanya. Gunakan `container:` jika state harus bertahan.

## Referensi {#reference}

Bidang yang diteruskan CLI ke adaptor Docker:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

Jika `container` dan `image` sama-sama disetel, `image` yang menang dan perintah berjalan di kontainer baru.

Kunci lain di bawah entri kontainer (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, batas sumber daya) diterima oleh parser tetapi tidak diteruskan ke koneksi. Siklus hidup kontainer — membuat, memulai, jaringan, menerbitkan port — merupakan milik [API fluent Docker](../../targets/docker/overview.md) di dalam skrip atau milik [perintah docker](../../commands/built-in/docker.md), bukan di YAML target.

## Variabel Lingkungan {#environment-variables}

`env` diterapkan ke setiap perintah yang dijalankan pada target:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Contoh {#examples}

### Pengujian Terhadap Kontainer Basis Data {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### Lingkungan Build yang Dapat Direproduksi {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## Pemecahan Masalah {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Kegagalan umum:

- **No such container** — nama `container:` tidak cocok dengan kontainer yang sedang berjalan. Periksa `docker ps`.
- **Kegagalan pull image** — `image:` tidak tersedia secara lokal dan tidak dapat di-pull. Pull terlebih dahulu.
- **Permission denied pada berkas yang di-mount** — pengguna kontainer tidak memiliki jalur yang di-mount tersebut. Atur `user:` agar cocok dengan UID host.

## Langkah Selanjutnya {#next-steps}

- [Target Kubernetes](./kubernetes-targets.md) - Konfigurasi pod
- [Target SSH](./ssh-targets.md) - Konfigurasi host jarak jauh

## Lihat Juga {#see-also}

- [Eksekusi Docker](../../targets/docker/overview.md) - Adaptor Docker dan API fluent
- [Perintah in](../../commands/built-in/in.md) - Menjalankan perintah di dalam kontainer
- [Perintah docker](../../commands/built-in/docker.md) - Mengelola kontainer, image, dan jaringan
