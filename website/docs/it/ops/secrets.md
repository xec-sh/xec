---
sidebar_position: 9
sidebar_label: "Segreti"
title: "Gestione dei segreti"
description: "Archiviazione cifrata dei segreti e API SecretManager"
slug: "/it/docs/ops/secrets"
locale: "it"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Gestione dei segreti {#secret-management}

Archiviazione cifrata dei segreti con più backend provider.

## Utilizzo {#usage}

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

## Provider {#providers}

| Provider | Descrizione |
|----------|-------------|
| `local` | Archiviazione su file cifrato (AES-256-GCM) |
| `env` | Variabili d'ambiente |
| `dotenv` | File .env |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Configurazione {#configuration}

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

## Nei file di configurazione {#in-config-files}

Fai riferimento ai segreti nella configurazione YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

La sintassi `${secret:name}` viene risolta dal `VariableInterpolator` durante il caricamento della configurazione.

## Cifratura {#encryption}

Il provider `local` cifra con **AES-256-GCM**, derivando la chiave con
**scrypt** da un salt casuale per singolo segreto. I file vengono scritti con accesso riservato al proprietario
(`0600`) in una directory riservata al proprietario (`0700`).

### Da cosa è composta la chiave e cosa protegge {#what-the-key-is-made-of-and-what-that-protects}

Per impostazione predefinita, il materiale della chiave è un identificatore della macchina — l'UUID hardware su
macOS, `/etc/machine-id` su Linux. Questo è sufficiente per rendere il file archiviato
inutilizzabile altrove: in un backup, in una cartella sincronizzata, in un repository in cui non
sarebbe mai dovuto finire, su un disco rubato.

**Non** è una difesa contro qualcuno che può già leggere il file su
quella macchina. L'identificatore non è un segreto — `/etc/machine-id` è
leggibile da tutti — quindi chiunque disponga del testo cifrato *e* dell'accesso locale ha entrambe
le metà. I permessi del file sono ciò che lo ferma, e la cifratura è il secondo
livello alle spalle.

Aggiungi una passphrase quando hai bisogno che la chiave dipenda da qualcosa che la macchina
non conserva:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

La passphrase viene combinata con l'identificatore della macchina, quindi servono entrambi
per decifrare. `changePassphrase()` ricifra ogni segreto; li scrive tutti
o nessuno, in modo che una passphrase errata a metà percorso non possa lasciare l'archivio
diviso tra due chiavi.

Per i segreti che devono sopravvivere alla perdita della macchina o essere condivisi da più
persone, usa un provider progettato per questo scopo — `vault`, `aws-secrets` o
`1password`.
