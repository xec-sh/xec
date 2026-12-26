---
title: "Ikhtisar Target"
description: "Memahami target eksekusi di Xec"
slug: "/id/docs/configuration/targets/overview"
locale: "id"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Ikhtisar Target {#targets-overview}

Target menentukan tempat perintah dijalankan. Sebuah target dideklarasikan satu kali di `.xec/config.yaml` lalu direferensikan berdasarkan namanya dari baris perintah, tugas, dan skrip.

## Jenis Target {#target-types}

Xec mendukung empat jenis target:

### 1. Lokal {#1-local}

Mesin tempat Xec berjalan. Selalu tersedia sebagai `local` tanpa konfigurasi apa pun:

```bash
xec in local "make build"
```

### 2. Host SSH {#2-ssh-hosts}

Server jarak jauh, dideklarasikan di bawah `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Kontainer Docker {#3-docker-containers}

Kontainer, dideklarasikan di bawah `targets.containers` — dapat berupa kontainer yang sudah ada atau kontainer baru untuk setiap perintah:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Pod Kubernetes {#4-kubernetes-pods}

Pod, dideklarasikan di bawah `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Resolusi Target {#target-resolution}

Target direferensikan menggunakan notasi titik:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Pola dapat memilih beberapa target sekaligus — wildcard dan ekspansi kurung kurawal (brace expansion) sama-sama berfungsi:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Default {#defaults}

`targets.defaults` menetapkan nilai yang diwarisi oleh setiap target; blok khusus jenis berlaku per jenis. Target individual menimpa keduanya:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## Variabel Lingkungan {#environment-variables}

Setiap jenis target menerima `env`, yang diterapkan pada setiap perintah yang dijalankan di atasnya:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Beberapa Target dalam Tugas {#multiple-targets-in-tasks}

Satu langkah tugas dapat berjalan di beberapa target:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

Lihat [Tugas Multi-Langkah](../tasks/multi-step-tasks.md).

## Perilaku Koneksi {#connection-behaviour}

Koneksi SSH dikumpulkan dalam pool dan digunakan ulang secara otomatis; perintah Docker dan Kubernetes berjalan melalui `docker` dan `kubectl`. Ukuran pool, sudo, dan batas SFTP merupakan konfigurasi adaptor tingkat proses di `@xec-sh/core`, bukan YAML per target — lihat [Konfigurasi Koneksi](../../targets/ssh/connection-config.md).

## Praktik Terbaik {#best-practices}

### Gunakan Nama yang Bermakna {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### Simpan Kredensial di Rahasia {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Variasikan Lingkungan dengan Profil {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

Lihat [Profil](../profiles/overview.md).

## Pemecahan Masalah {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## Langkah Selanjutnya {#next-steps}

- [Target SSH](./ssh-targets.md) - Konfigurasi server jarak jauh
- [Target Docker](./docker-targets.md) - Konfigurasi kontainer
- [Target Kubernetes](./kubernetes-targets.md) - Konfigurasi pod

## Lihat Juga {#see-also}

- [Perintah in](../../commands/built-in/in.md) - Menjalankan perintah pada target
- [Perintah on](../../commands/built-in/on.md) - Menjalankan perintah pada host SSH
