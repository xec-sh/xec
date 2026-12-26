---
title: "Hedeflere Genel Bakış"
description: "Xec'te çalıştırma hedeflerini anlama"
slug: "/tr/docs/configuration/targets/overview"
locale: "tr"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Hedeflere Genel Bakış {#targets-overview}

Hedefler (targets), komutların nerede çalıştırılacağını tanımlar. Bir hedef `.xec/config.yaml` içinde bir kez bildirilir ve ardından komut satırından, görevlerden ve betiklerden adıyla referans gösterilir.

## Hedef Türleri {#target-types}

Xec dört hedef türünü destekler:

### 1. Yerel {#1-local}

Xec'in üzerinde çalıştığı makine. Herhangi bir yapılandırma olmadan her zaman `local` olarak kullanılabilir:

```bash
xec in local "make build"
```

### 2. SSH Sunucuları {#2-ssh-hosts}

`targets.hosts` altında bildirilen uzak sunucular:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker Konteynerleri {#3-docker-containers}

`targets.containers` altında bildirilen konteynerler — mevcut bir konteyner veya her komut için yeni bir konteyner:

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

### 4. Kubernetes Pod'ları {#4-kubernetes-pods}

`targets.pods` altında bildirilen pod'lar:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Hedef Çözümleme {#target-resolution}

Hedeflere nokta gösterimi (dot notation) ile referans verilir:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Desenler aynı anda birden fazla hedefi seçer — hem joker karakterler (wildcards) hem de küme parantezi genişletme (brace expansion) çalışır:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Varsayılanlar {#defaults}

`targets.defaults` her hedefin miras aldığı değerleri belirler; türe özgü bloklar tür başına uygulanır. Tekil bir hedef her ikisini de geçersiz kılar:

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

## Ortam Değişkenleri {#environment-variables}

Her hedef türü, üzerinde çalıştırılan her komuta uygulanan `env` alanını kabul eder:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Görevlerde Çoklu Hedefler {#multiple-targets-in-tasks}

Bir görev adımı birden fazla hedef üzerinde çalıştırılabilir:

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

Bkz. [Çok Adımlı Görevler](../tasks/multi-step-tasks.md).

## Bağlantı Davranışı {#connection-behaviour}

SSH bağlantıları otomatik olarak havuzlanır ve yeniden kullanılır; Docker ve Kubernetes komutları `docker` ve `kubectl` üzerinden yürütülür. Havuz boyutları, sudo ve SFTP sınırları hedef başına YAML içinde değil, `@xec-sh/core` içinde süreç genelinde bağdaştırıcı (adapter) yapılandırmasıdır — bkz. [Bağlantı Yapılandırması](../../targets/ssh/connection-config.md).

## En İyi Uygulamalar {#best-practices}

### Anlamlı Adlar Kullanın {#use-meaningful-names}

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

### Kimlik Bilgilerini Gizli Verilerde Tutun {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Ortamları Profillerle Çeşitlendirin {#vary-environments-with-profiles}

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

Bkz. [Profiller](../profiles/overview.md).

## Sorun Giderme {#troubleshooting}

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

## Sonraki Adımlar {#next-steps}

- [SSH Hedefleri](./ssh-targets.md) - Uzak sunucu yapılandırması
- [Docker Hedefleri](./docker-targets.md) - Konteyner yapılandırması
- [Kubernetes Hedefleri](./kubernetes-targets.md) - Pod yapılandırması

## Ayrıca Bakınız {#see-also}

- [in Komutu](../../commands/built-in/in.md) - Hedeflerde komut çalıştırma
- [on Komutu](../../commands/built-in/on.md) - SSH sunucularında komut çalıştırma
