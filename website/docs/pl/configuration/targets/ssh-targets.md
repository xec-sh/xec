---
title: "Cele SSH"
description: "Konfiguracja docelowych hostów SSH na potrzeby zdalnego wykonywania poleceń"
slug: "/pl/docs/configuration/targets/ssh-targets"
locale: "pl"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Cele SSH {#ssh-targets}

Cele SSH uruchamiają polecenia na zdalnych hostach. Zadeklaruj je w sekcji `targets.hosts` w pliku `.xec/config.yaml`; odwołuj się do nich jako `hosts.<name>`.

## Podstawowa konfiguracja {#basic-configuration}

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

## Dokumentacja pól {#reference}

Pola przekazywane przez CLI do połączenia SSH:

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

Inne klucze w ramach wpisu hosta są akceptowane przez parser, ale nie zmieniają parametrów połączenia. Pula połączeń, sudo, współbieżność SFTP oraz utrzymywanie aktywności połączenia (keep-alive) stanowią konfigurację adaptera na poziomie całego procesu w `@xec-sh/core`, a nie ustawienia YAML dla pojedynczego celu — zobacz [Konfiguracja połączenia](../../targets/ssh/connection-config.md) oraz [Sudo i bezpieczeństwo](../../targets/ssh/sudo-security.md).

## Uwierzytelnianie {#authentication}

### Klucz prywatny {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` to pojedyncza ścieżka do pliku. Brak tu integracji z agentem SSH: cel wymaga podania klucza albo hasła.

### Hasło {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Weryfikacja klucza hosta {#host-key-checking}

Opcja `hostKeyChecking` ma domyślną wartość `accept-new`: klucz hosta jest zapisywany przy pierwszym połączeniu, a późniejsza niezgodność skutkuje odrzuceniem połączenia.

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

Używaj wartości `off` wyłącznie dla jednorazowych hostów, takich jak kontenery testowe.

## Zmienne środowiskowe {#environment-variables}

Sekcja `env` jest stosowana do każdego polecenia wykonywanego na danym celu:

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

## Organizacja hostów {#organizing-hosts}

Powiązane hosty są osobnymi wpisami; odpowiednia konwencja nazewnictwa ułatwia adresowanie:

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

Zadania mogą uruchamiać pojedynczy krok na kilku hostach jednocześnie — zobacz [Zadania wieloetapowe](../tasks/multi-step-tasks.md).

## Przykłady {#examples}

### Produkcyjny serwer WWW {#production-web-server}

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

### Serwer deweloperski {#development-server}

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

## Rozwiązywanie problemów {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Typowe błędy:

- **Permission denied** — nieprawidłowa wartość `user`, błędna ścieżka do klucza lub niewłaściwe uprawnienia klucza. Klucze muszą mieć uprawnienia `chmod 600`.
- **Host key verification failed** — klucz hosta uległ zmianie od czasu jego zapisania. Usuń nieaktualny wpis z pliku `known_hosts` lub wskaż w `knownHostsPath` właściwy plik.
- **Connection refused** — błędny `port` lub usługa sshd nie jest uruchomiona na hoście docelowym.

## Praktyki bezpieczeństwa {#security-practices}

- Preferuj uwierzytelnianie kluczem zamiast hasła.
- Przechowuj hasła i frazy dostępowe w [sekretach](../../commands/built-in/secrets.md) (`${secrets.name}`), nigdy bezpośrednio w pliku YAML.
- Używaj `hostKeyChecking: strict` dla celów produkcyjnych.
- W `env` umieszczaj wyłącznie niezbędne zmienne; sekrety nie powinny się tam znajdować.

## Następne kroki {#next-steps}

- [Cele Docker](./docker-targets.md) - Konfiguracja kontenerów
- [Cele Kubernetes](./kubernetes-targets.md) - Konfiguracja podów

## Zobacz także {#see-also}

- [Wykonywanie SSH](../../targets/ssh/overview.md) - Sam adapter SSH: sudo, SFTP, tunele
- [Polecenie on](../../commands/built-in/on.md) - Uruchamianie poleceń na hostach SSH
- [Polecenie copy](../../commands/built-in/copy.md) - Kopiowanie plików przez SSH
- [Polecenie forward](../../commands/built-in/forward.md) - Tunelowanie SSH
