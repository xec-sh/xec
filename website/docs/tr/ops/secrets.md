---
sidebar_position: 9
sidebar_label: "Gizli Bilgiler"
title: "Gizli Bilgi Yönetimi"
description: "Şifrelenmiş gizli bilgi depolama ve SecretManager API'si"
slug: "/tr/docs/ops/secrets"
locale: "tr"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Gizli Bilgi Yönetimi {#secret-management}

Birden fazla sağlayıcı arka ucuyla şifrelenmiş gizli bilgi depolama.

## Kullanım {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## Sağlayıcılar {#providers}

| Sağlayıcı | Açıklama |
|----------|-------------|
| `local` | Şifrelenmiş dosya depolama (AES-256-GCM) |
| `env` | Ortam değişkenleri |
| `dotenv` | .env dosyası |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Yapılandırma {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## Yapılandırma Dosyalarında {#in-config-files}

YAML yapılandırmasında gizli bilgilere başvurun:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

`${secret:name}` sözdizimi, yapılandırma yükleme sırasında `VariableInterpolator` tarafından çözümlenir.

## Şifreleme {#encryption}

`local` sağlayıcısı, gizli bilgi başına rastgele bir tuzdan (salt) **scrypt** ile anahtar türeterek **AES-256-GCM** ile şifreler. Dosyalar yalnızca sahibin okuyabileceği (`0600`) şekilde, yalnızca sahibin erişebileceği bir dizine (`0700`) yazılır.

### Anahtarın neden oluştuğu ve neyi koruduğu {#what-the-key-is-made-of-and-what-that-protects}

Varsayılan olarak anahtar materyali bir makine tanımlayıcısıdır — macOS'te donanım UUID'si, Linux'ta `/etc/machine-id`. Bu, depolanan dosyayı başka bir yerde işe yaramaz hale getirmek için yeterlidir: bir yedekte, senkronize edilmiş bir klasörde, asla girmemesi gereken bir depoda veya çalınmış bir diskte.

Bu, o makinedeki dosyayı zaten okuyabilen birine karşı bir savunma **değildir**. Tanımlayıcı bir sır değildir — `/etc/machine-id` herkes tarafından okunabilir — dolayısıyla şifreli metne *ve* yerel erişime sahip olan herkes her iki yarıya da sahiptir. Onları durduran şey dosya izin modudur ve şifreleme bunun arkasındaki ikinci katmandır.

Anahtarın makinenin tutmadığı bir şeye bağlı olmasına ihtiyaç duyduğunuzda bir parola (passphrase) ekleyin:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Parola makine tanımlayıcısıyla birleştirilir; böylece şifreyi çözmek için her ikisi de gerekir. `changePassphrase()` her gizli bilgiyi yeniden şifreler; ya hepsini yazar ya da hiçbirini yazmaz, böylece yarı yolda girilen yanlış bir parola deponun iki anahtar arasında bölünmesine neden olamaz.

Makine kaybından kurtulması gereken veya birden fazla kişi tarafından paylaşılacak gizli bilgiler için bunun için tasarlanmış bir sağlayıcı kullanın — `vault`, `aws-secrets` veya `1password`.
