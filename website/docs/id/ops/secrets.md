---
sidebar_position: 9
sidebar_label: "Rahasia"
title: "Manajemen Rahasia"
description: "Penyimpanan rahasia terenkripsi dan API SecretManager"
slug: "/id/docs/ops/secrets"
locale: "id"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Manajemen Rahasia {#secret-management}

Penyimpanan rahasia (*secret*) terenkripsi dengan berbagai backend penyedia.

## Penggunaan {#usage}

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

## Penyedia {#providers}

| Penyedia | Deskripsi |
|----------|-------------|
| `local` | Penyimpanan file terenkripsi (AES-256-GCM) |
| `env` | Variabel lingkungan |
| `dotenv` | File .env |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Konfigurasi {#configuration}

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

## Dalam File Konfigurasi {#in-config-files}

Referensikan rahasia dalam konfigurasi YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Sintaks `${secret:name}` diselesaikan oleh `VariableInterpolator` saat pemuatan konfigurasi.

## Enkripsi {#encryption}

Penyedia `local` mengenkripsi dengan **AES-256-GCM**, menurunkan kunci menggunakan **scrypt** dari salt acak per-rahasia. File ditulis khusus-pemilik (`0600`) ke dalam direktori khusus-pemilik (`0700`).

### Bahan pembuat kunci, dan apa yang dilindunginya {#what-the-key-is-made-of-and-what-that-protects}

Secara bawaan bahan kuncinya adalah pengidentifikasi mesin — UUID perangkat keras di macOS, `/etc/machine-id` di Linux. Itu cukup untuk membuat file yang tersimpan tidak berguna di tempat lain: cadangan (*backup*), folder tersinkronisasi, repositori yang seharusnya tidak pernah dimasukinya, atau disk yang dicuri.

Hal tersebut **bukan** pertahanan terhadap seseorang yang sudah dapat membaca file di mesin itu. Pengidentifikasi tersebut bukanlah sebuah rahasia — `/etc/machine-id` dapat dibaca oleh siapa saja (*world-readable*) — sehingga siapa pun yang memiliki *ciphertext* *dan* akses lokal memiliki kedua bagiannya. Mode file itulah yang menghentikan mereka, dan enkripsi adalah lapisan kedua di belakangnya.

Tambahkan frasa sandi (*passphrase*) ketika Anda memerlukan kunci yang bergantung pada sesuatu yang tidak disimpan oleh mesin:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Frasa sandi digabungkan dengan pengidentifikasi mesin, sehingga keduanya diperlukan untuk mendekripsi. `changePassphrase()` mengenkripsi ulang setiap rahasia; metode ini menulis semuanya atau tidak sama sekali, sehingga frasa sandi yang salah di tengah jalan tidak dapat meninggalkan penyimpanan terpecah di antara dua kunci.

Untuk rahasia yang harus bertahan jika mesin hilang, atau dibagikan oleh lebih dari satu orang, gunakan penyedia yang dibangun untuk itu — `vault`, `aws-secrets`, atau `1password`.
