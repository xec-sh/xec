---
title: "SSH Hedefleri"
description: "Uzak yürütme için SSH ana bilgisayar hedeflerini yapılandırma"
slug: "/tr/docs/configuration/targets/ssh-targets"
locale: "tr"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH Hedefleri {#ssh-targets}

SSH hedefleri uzak ana bilgisayarlarda komut çalıştırır. Bunları `.xec/config.yaml` dosyasında `targets.hosts` altında tanımlayın; `hosts.<name>` olarak referans verin.

## Temel Yapılandırma {#basic-configuration}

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

## Referans {#reference}

CLI'nin SSH bağlantısına ilettiği alanlar:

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

Bir ana bilgisayar girişi altındaki diğer anahtarlar ayrıştırıcı tarafından kabul edilir ancak bağlantıyı değiştirmez. Bağlantı havuzlama, sudo, SFTP eşzamanlılığı ve keep-alive ayarları hedef bazlı YAML değil, `@xec-sh/core` içinde süreç genelinde geçerli bağdaştırıcı yapılandırmalarıdır — bkz. [Bağlantı Yapılandırması](../../targets/ssh/connection-config.md) ve [Sudo ve Güvenlik](../../targets/ssh/sudo-security.md).

## Kimlik Doğrulama {#authentication}

### Özel Anahtar {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` tek bir dosya yoludur. SSH aracı (agent) entegrasyonu yoktur: bir hedef için ya bir anahtar ya da bir parola gerekir.

### Parola {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Ana Bilgisayar Anahtarı Doğrulama {#host-key-checking}

`hostKeyChecking` varsayılan olarak `accept-new` değerini alır: ilk bağlantıda ana bilgisayarın anahtarı kaydedilir ve sonraki bir uyuşmazlık reddedilir.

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

`off` değerini yalnızca test kapsayıcıları gibi tek kullanımlık ana bilgisayarlar için kullanın.

## Ortam Değişkenleri {#environment-variables}

`env` hedefte yürütülen her komuta uygulanır:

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

## Ana Bilgisayarları Düzenleme {#organizing-hosts}

İlgili ana bilgisayarlar ayrı girişler olarak tanımlanır; bir adlandırma kuralı bunların adreslenebilir kalmasını sağlar:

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

Görevler tek bir adımı birden fazla ana bilgisayarda çalıştırabilir — bkz. [Çok Adımlı Görevler](../tasks/multi-step-tasks.md).

## Örnekler {#examples}

### Üretim Web Sunucusu {#production-web-server}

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

### Geliştirme Sunucusu {#development-server}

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

## Sorun Giderme {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Yaygın hatalar:

- **Permission denied** — yanlış `user`, yanlış anahtar yolu veya anahtar izinleri. Anahtarlar `chmod 600` izinlerine sahip olmalıdır.
- **Host key verification failed** — ana bilgisayarın anahtarı kaydedildikten sonra değişmiş. Eski girişi `known_hosts` dosyasından kaldırın veya `knownHostsPath` ile doğru dosyayı gösterin.
- **Connection refused** — yanlış `port` veya hedefte sshd çalışmıyor.

## Güvenlik Uygulamaları {#security-practices}

- Parolalar yerine anahtar tabanlı kimlik doğrulamayı tercih edin.
- Parolaları ve parolalı ifadeleri hiçbir zaman YAML içinde değil, [gizli bilgiler](../../commands/built-in/secrets.md) (`${secrets.name}`) içinde saklayın.
- Üretim hedefleri için `hostKeyChecking: strict` kullanın.
- `env` içine yalnızca gerekli değişkenleri koyun; gizli bilgilerin burada yeri yoktur.

## Sonraki Adımlar {#next-steps}

- [Docker Hedefleri](./docker-targets.md) - Kapsayıcı yapılandırması
- [Kubernetes Hedefleri](./kubernetes-targets.md) - Pod yapılandırması

## Ayrıca Bakınız {#see-also}

- [SSH Yürütme](../../targets/ssh/overview.md) - SSH bağdaştırıcısının kendisi: sudo, SFTP, tüneller
- [on Komutu](../../commands/built-in/on.md) - SSH ana bilgisayarlarında komut çalıştırma
- [copy Komutu](../../commands/built-in/copy.md) - SSH üzerinden dosya kopyalama
- [forward Komutu](../../commands/built-in/forward.md) - SSH tünelleme
