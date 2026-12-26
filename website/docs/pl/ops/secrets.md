---
sidebar_position: 9
sidebar_label: "Sekrety"
title: "Zarządzanie sekretami"
description: "Szyfrowane przechowywanie sekretów i interfejs API SecretManager"
slug: "/pl/docs/ops/secrets"
locale: "pl"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Zarządzanie sekretami {#secret-management}

Szyfrowane przechowywanie sekretów z obsługą wielu dostawców zaplecza.

## Użycie {#usage}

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

## Dostawcy {#providers}

| Dostawca | Opis |
|----------|------|
| `local` | Szyfrowany magazyn plikowy (AES-256-GCM) |
| `env` | Zmienne środowiskowe |
| `dotenv` | Plik `.env` |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Konfiguracja {#configuration}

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

## W plikach konfiguracyjnych {#in-config-files}

Odwołuj się do sekretów w konfiguracji YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Składnia `${secret:name}` jest rozwiązywana przez `VariableInterpolator` podczas wczytywania konfiguracji.

## Szyfrowanie {#encryption}

Dostawca `local` szyfruje dane algorytmem **AES-256-GCM**, wyprowadzając klucz funkcją **scrypt** z losowej soli generowanej osobno dla każdego sekretu. Pliki są zapisywane z uprawnieniami wyłącznie dla właściciela (`0600`) w katalogu dostępnym wyłącznie dla właściciela (`0700`).

### Z czego powstaje klucz i przed czym to chroni {#what-the-key-is-made-of-and-what-that-protects}

Domyślnie materiałem klucza jest identyfikator maszyny — sprzętowy UUID w systemie macOS lub `/etc/machine-id` w systemie Linux. To wystarcza, aby zapisany plik był bezużyteczny w innym miejscu: w kopii zapasowej, zsynchronizowanym folderze, repozytorium, do którego nigdy nie powinien był trafić, czy na skradzionym dysku.

Nie jest to jednak **żadna** ochrona przed kimś, kto już potrafi odczytać plik na tej samej maszynie. Identyfikator nie jest tajemnicą — `/etc/machine-id` może odczytać każdy użytkownik systemu — więc osoba mająca zarówno szyfrogram, *jak i* lokalny dostęp posiada obie połowy. Przed nią chronią uprawnienia pliku, a szyfrowanie stanowi drugą warstwę obrony.

Dodaj hasło (passphrase), gdy klucz musi zależeć od czegoś, czego nie przechowuje sama maszyna:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Hasło jest łączone z identyfikatorem maszyny, więc do odszyfrowania potrzebne są oba elementy. Metoda `changePassphrase()` ponownie szyfruje każdy sekret; zapisuje wszystkie z nich albo żaden, dzięki czemu podanie błędnego hasła w trakcie operacji nie pozostawi magazynu podzielonego pomiędzy dwa różne klucze.

W przypadku sekretów, które muszą przetrwać utratę maszyny lub być współdzielone przez więcej niż jedną osobę, użyj dostawcy stworzonego do tego celu — `vault`, `aws-secrets` lub `1password`.
