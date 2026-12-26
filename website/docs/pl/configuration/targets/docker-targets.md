---
title: "Cele Docker"
description: "Konfigurowanie celów kontenerowych Dockera do wykonywania zadań w kontenerach"
slug: "/pl/docs/configuration/targets/docker-targets"
locale: "pl"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Cele Docker {#docker-targets}

Cele Docker uruchamiają polecenia wewnątrz kontenerów. Deklaruje się je w sekcji `targets.containers` w pliku `.xec/config.yaml`, a odwołuje do nich jako `containers.<name>`.

Cel wskazuje istniejący kontener (`container:`) albo obraz (`image:`). Oba zachowują się inaczej.

## Istniejący kontener {#existing-container}

Przy użyciu `container:` każde polecenie działa jako `docker exec` w tym uruchomionym kontenerze:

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

Kontener musi być już uruchomiony; Xec sam go nie startuje.

## Kontener efemeryczny {#ephemeral-container}

Przy użyciu `image:` każde polecenie wykonuje się w nowym kontenerze utworzonym z tego obrazu, który jest usuwany po zakończeniu polecenia:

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

Dwa kolejne polecenia uruchamiają się w dwóch różnych kontenerach — stan nie utrzymuje się między nimi. Jeśli musi się utrzymywać, użyj `container:`.

## Referencja {#reference}

Pola przekazywane przez CLI do adaptera Docker:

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

Jeśli ustawiono zarówno `container`, jak i `image`, wygrywa `image`, a polecenia są uruchamiane w świeżych kontenerach.

Inne klucze w ramach wpisu kontenera (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, limity zasobów) są akceptowane przez parser, lecz nie są przekazywane do połączenia. Cykl życia kontenera — tworzenie, uruchamianie, sieciowanie, publikowanie portów — należy do [fluent API Dockera](../../targets/docker/overview.md) w skryptach albo do [polecenia docker](../../commands/built-in/docker.md), a nie do pliku YAML celów.

## Zmienne środowiskowe {#environment-variables}

`env` jest stosowane do każdego polecenia wykonywanego na tym celu:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Przykłady {#examples}

### Testy względem kontenera bazy danych {#tests-against-a-database-container}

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

### Powtarzalne środowisko budowania {#reproducible-build-environment}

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

## Rozwiązywanie problemów {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Typowe błędy:

- **Brak takiego kontenera** — nazwa `container:` nie odpowiada żadnemu uruchomionemu kontenerowi. Sprawdź `docker ps`.
- **Błędy pobierania obrazu** — obraz `image:` nie jest dostępny lokalnie i nie można go pobrać. Pobierz go wcześniej.
- **Odmowa dostępu do zamontowanych plików** — użytkownik kontenera nie jest właścicielem zamontowanej ścieżki. Ustaw `user:`, aby odpowiadało identyfikatorowi UID hosta.

## Następne kroki {#next-steps}

- [Cele Kubernetes](./kubernetes-targets.md) - Konfiguracja podów
- [Cele SSH](./ssh-targets.md) - Konfiguracja zdalnych hostów

## Zobacz także {#see-also}

- [Wykonywanie w Dockerze](../../targets/docker/overview.md) - Adapter Docker i fluent API
- [Polecenie in](../../commands/built-in/in.md) - Uruchamianie poleceń w kontenerach
- [Polecenie docker](../../commands/built-in/docker.md) - Zarządzanie kontenerami, obrazami i sieciami
