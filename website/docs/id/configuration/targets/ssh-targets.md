---
title: "Target SSH"
description: "Mengonfigurasi target host SSH untuk eksekusi jarak jauh"
slug: "/id/docs/configuration/targets/ssh-targets"
locale: "id"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Target SSH {#ssh-targets}

Target SSH menjalankan perintah pada host jarak jauh. Deklarasikan di bawah `targets.hosts` dalam `.xec/config.yaml`; rujuk sebagai `hosts.<name>`.

## Konfigurasi Dasar {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Referensi {#reference}

Bidang yang diteruskan CLI ke koneksi SSH:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

Kunci lain di bawah entri host diterima oleh parser tetapi tidak mengubah koneksi. Pengelompokan koneksi (connection pooling), sudo, konkurensi SFTP, dan keep-alive adalah konfigurasi adaptor tingkat proses di `@xec-sh/core`, bukan YAML per target — lihat [Konfigurasi Koneksi](../../targets/ssh/connection-config.md) dan [Sudo & Keamanan](../../targets/ssh/sudo-security.md).

## Autentikasi {#authentication}

### Kunci Privat {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` adalah satu jalur tunggal. Tidak ada integrasi agen SSH: sebuah target memerlukan kunci atau kata sandi.

### Kata Sandi {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Pemeriksaan Kunci Host {#host-key-checking}

`hostKeyChecking` secara default bernilai `accept-new`: kunci host dicatat pada koneksi pertama dan ketidakcocokan berikutnya akan ditolak.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Gunakan `off` hanya untuk host sementara seperti kontainer pengujian.

## Variabel Lingkungan {#environment-variables}

`env` diterapkan pada setiap perintah yang dijalankan pada target:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Mengorganisasi Host {#organizing-hosts}

Host yang saling terkait merupakan entri terpisah; konvensi penamaan menjaganya tetap mudah dirujuk:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

Tugas dapat menjalankan satu langkah di beberapa host sekaligus — lihat [Tugas Multi-Langkah](../tasks/multi-step-tasks.md).

## Contoh {#examples}

### Server Web Produksi {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Server Pengembangan {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Pemecahan Masalah {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Kegagalan umum:

- **Permission denied** — `user` salah, jalur kunci salah, atau izin kunci tidak sesuai. Kunci harus memiliki izin `chmod 600`.
- **Host key verification failed** — kunci host telah berubah sejak terakhir kali dicatat. Hapus entri lama dari `known_hosts`, atau arahkan `knownHostsPath` ke file yang tepat.
- **Connection refused** — `port` salah, atau sshd tidak berjalan di target.

## Praktik Keamanan {#security-practices}

- Utamakan autentikasi kunci dibandingkan kata sandi.
- Simpan kata sandi dan frasa sandi di [rahasia](../../commands/built-in/secrets.md) (`${secrets.name}`), jangan pernah langsung di dalam YAML.
- Gunakan `hostKeyChecking: strict` untuk target produksi.
- Masukkan hanya variabel yang diperlukan ke dalam `env`; rahasia tidak boleh diletakkan di sana.

## Langkah Selanjutnya {#next-steps}

- [Target Docker](./docker-targets.md) - Konfigurasi kontainer
- [Target Kubernetes](./kubernetes-targets.md) - Konfigurasi pod

## Lihat Juga {#see-also}

- [Eksekusi SSH](../../targets/ssh/overview.md) - Adaptor SSH itu sendiri: sudo, SFTP, tunnel
- [Perintah on](../../commands/built-in/on.md) - Menjalankan perintah pada host SSH
- [Perintah copy](../../commands/built-in/copy.md) - Menyalin file melalui SSH
- [Perintah forward](../../commands/built-in/forward.md) - Tunneling SSH
