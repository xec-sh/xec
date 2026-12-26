---
title: "Przegląd celów"
description: "Zrozumienie celów wykonania w Xec"
slug: "/pl/docs/configuration/targets/overview"
locale: "pl"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Przegląd celów {#targets-overview}

Cele (targets) określają, gdzie wykonywane są polecenia. Cel deklaruje się raz w pliku `.xec/config.yaml`, a następnie odwołuje się do niego po nazwie z poziomu wiersza poleceń, zadań i skryptów.

## Typy celów {#target-types}

Xec obsługuje cztery typy celów:

### 1. Lokalny {#1-local}

Maszyna, na której uruchomiony jest Xec. Zawsze dostępna jako `local` bez żadnej konfiguracji:

```bash
xec in local "make build"
```

### 2. Hosty SSH {#2-ssh-hosts}

Zdalne serwery deklarowane w sekcji `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Kontenery Docker {#3-docker-containers}

Kontenery deklarowane w sekcji `targets.containers` — istniejący kontener lub nowy tworzony dla każdego polecenia:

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

### 4. Pody Kubernetes {#4-kubernetes-pods}

Pody deklarowane w sekcji `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Rozwiązywanie celów {#target-resolution}

Odwołania do celów wykorzystują notację z kropką:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Wzorce pozwalają wybrać wiele celów jednocześnie — działają zarówno znaki wieloznaczne (wildcards), jak i rozwijanie nawiasów klamrowych (brace expansion):

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Wartości domyślne {#defaults}

`targets.defaults` ustawia wartości dziedziczone przez każdy cel; bloki specyficzne dla typu mają zastosowanie do danego typu. Pojedynczy cel nadpisuje oba poziomy:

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

## Zmienne środowiskowe {#environment-variables}

Każdy typ celu akceptuje klucz `env`, stosowany dla każdego wykonywanego na nim polecenia:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Wiele celów w zadaniach {#multiple-targets-in-tasks}

Krok zadania może działać na wielu celach:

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

Zobacz [Zadania wieloetapowe](../tasks/multi-step-tasks.md).

## Zachowanie połączeń {#connection-behaviour}

Połączenia SSH są automatycznie grupowane w pulę i ponownie wykorzystywane; polecenia dla Docker i Kubernetes przechodzą przez `docker` oraz `kubectl`. Rozmiary puli, ustawienia `sudo` oraz limity SFTP są konfiguracją adaptera na poziomie procesu w `@xec-sh/core`, a nie ustawieniami YAML dla pojedynczego celu — zobacz [Konfiguracja połączeń](../../targets/ssh/connection-config.md).

## Najlepsze praktyki {#best-practices}

### Stosuj czytelne nazwy {#use-meaningful-names}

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

### Przechowuj poświadczenia w sekretach {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Różnicuj środowiska za pomocą profili {#vary-environments-with-profiles}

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

Zobacz [Profile](../profiles/overview.md).

## Rozwiązywanie problemów {#troubleshooting}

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

## Następne kroki {#next-steps}

- [Cele SSH](./ssh-targets.md) - Konfiguracja zdalnych serwerów
- [Cele Docker](./docker-targets.md) - Konfiguracja kontenerów
- [Cele Kubernetes](./kubernetes-targets.md) - Konfiguracja podów

## Zobacz także {#see-also}

- [Polecenie in](../../commands/built-in/in.md) - Wykonywanie poleceń na celach
- [Polecenie on](../../commands/built-in/on.md) - Wykonywanie poleceń na hostach SSH
