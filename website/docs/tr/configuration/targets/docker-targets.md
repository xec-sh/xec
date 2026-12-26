---
title: "Docker Hedefleri"
description: "Konteyner içinde yürütme için Docker konteyner hedeflerini yapılandırma"
slug: "/tr/docs/configuration/targets/docker-targets"
locale: "tr"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker Hedefleri {#docker-targets}

Docker hedefleri komutları konteynerlerin içinde çalıştırır. Bunları `.xec/config.yaml` dosyasında `targets.containers` altında bildirin; `containers.<name>` olarak başvurun.

Bir hedef ya mevcut bir konteyneri (`container:`) ya da bir imajı (`image:`) adlandırır. İkisi farklı davranır.

## Mevcut Konteyner {#existing-container}

`container:` ile her komut, çalışan o konteynerde bir `docker exec` işlemidir:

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

Konteyner zaten çalışıyor olmalıdır; Xec onu başlatmaz.

## Geçici Konteyner {#ephemeral-container}

`image:` ile her komut, o imajdan oluşturulan yeni bir konteynerde çalışır ve komut çıktıktan sonra kaldırılır:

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

Ardışık iki komut iki farklı konteynerde çalışır — durum aralarında kalıcı olmaz. Kalıcı olması gerektiğinde `container:` kullanın.

## Başvuru {#reference}

CLI'ın Docker bağdaştırıcısına ilettiği alanlar:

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

Hem `container` hem de `image` ayarlanırsa `image` kazanır ve komutlar yeni konteynerlerde çalışır.

Bir konteyner girdisi altındaki diğer anahtarlar (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, kaynak sınırları) ayrıştırıcı tarafından kabul edilir ancak bağlantıya iletilmez. Konteyner yaşam döngüsü — oluşturma, başlatma, ağ oluşturma, port yayınlama — hedef YAML'ına değil, betiklerdeki [Docker akıcı API'ına](../../targets/docker/overview.md) veya [docker komutuna](../../commands/built-in/docker.md) aittir.

## Ortam Değişkenleri {#environment-variables}

`env`, hedefte yürütülen her komuta uygulanır:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Örnekler {#examples}

### Bir Veritabanı Konteynerine Karşı Testler {#tests-against-a-database-container}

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

### Yeniden Üretilebilir Derleme Ortamı {#reproducible-build-environment}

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

## Sorun Giderme {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Yaygın hatalar:

- **Böyle bir konteyner yok** — `container:` adı çalışan bir konteynerle eşleşmiyor. `docker ps` çıktısını kontrol edin.
- **İmaj çekme hataları** — `image:` yerel olarak mevcut değil ve çekilemiyor. Önce imajı çekin.
- **Bağlanan dosyalarda izin reddedildi** — konteyner kullanıcısı bağlanan yolun sahibi değil. Ana bilgisayar UID'siyle eşleşecek şekilde `user:` ayarlayın.

## Sonraki Adımlar {#next-steps}

- [Kubernetes Hedefleri](./kubernetes-targets.md) - Pod yapılandırması
- [SSH Hedefleri](./ssh-targets.md) - Uzak ana bilgisayar yapılandırması

## Ayrıca Bakınız {#see-also}

- [Docker Yürütme](../../targets/docker/overview.md) - Docker bağdaştırıcısı ve akıcı API
- [in Komutu](../../commands/built-in/in.md) - Konteynerlerde komut çalıştırma
- [docker Komutu](../../commands/built-in/docker.md) - Konteynerleri, imajları ve ağları yönetme
