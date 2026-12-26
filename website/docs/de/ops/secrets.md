---
sidebar_position: 9
sidebar_label: "Secrets"
title: "Secret-Verwaltung"
description: "Verschlüsselte Speicherung von Secrets und die SecretManager-API"
slug: "/de/docs/ops/secrets"
locale: "de"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Secret-Verwaltung {#secret-management}

Verschlüsselte Speicherung von Secrets mit mehreren Provider-Backends.

## Verwendung {#usage}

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

| Provider | Beschreibung |
|----------|-------------|
| `local` | Verschlüsselte Dateispeicherung (AES-256-GCM) |
| `env` | Umgebungsvariablen |
| `dotenv` | .env-Datei |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Konfiguration {#configuration}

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

## In Konfigurationsdateien {#in-config-files}

Referenzieren Sie Secrets in der YAML-Konfiguration:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Die Syntax `${secret:name}` wird beim Laden der Konfiguration durch den `VariableInterpolator` aufgelöst.

## Verschlüsselung {#encryption}

Der `local`-Provider verschlüsselt mit **AES-256-GCM** und leitet den Schlüssel mit **scrypt** aus einem zufälligen Salt pro Secret ab. Dateien werden mit Zugriffsrechten nur für den Eigentümer (`0600`) in ein Verzeichnis geschrieben, das ebenfalls nur für den Eigentümer zugänglich ist (`0700`).

### Woraus der Schlüssel besteht und was er schützt {#what-the-key-is-made-of-and-what-that-protects}

Standardmäßig ist das Schlüsselmaterial eine Maschinenkennung — die Hardware-UUID unter macOS, `/etc/machine-id` unter Linux. Das reicht aus, um die gespeicherte Datei an jedem anderen Ort unbrauchbar zu machen: in einem Backup, einem synchronisierten Ordner, einem Repository, in das sie niemals hätte gelangen dürfen, oder auf einem gestohlenen Datenträger.

Sie bietet **keinen** Schutz gegen jemanden, der die Datei auf derselben Maschine bereits lesen kann. Die Kennung ist kein Geheimnis — `/etc/machine-id` ist für alle lesbar — sodass jeder mit dem Chiffretext *und* lokalem Zugriff beide Hälften besitzt. Die Dateiberechtigungen halten sie auf, und die Verschlüsselung bildet die zweite Schutzebene dahinter.

Fügen Sie eine Passphrase hinzu, wenn der Schlüssel von etwas abhängen soll, das nicht auf der Maschine gespeichert ist:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Die Passphrase wird mit der Maschinenkennung kombiniert, sodass beide zur Entschlüsselung erforderlich sind. `changePassphrase()` verschlüsselt jedes Secret neu; es schreibt entweder alle oder keines, sodass eine falsche Passphrase auf halbem Weg den Speicher nicht zwischen zwei Schlüsseln gespalten zurücklassen kann.

Für Secrets, die den Verlust der Maschine überdauern oder von mehr als einer Person gemeinsam genutzt werden müssen, verwenden Sie einen dafür vorgesehenen Provider — `vault`, `aws-secrets` oder `1password`.
