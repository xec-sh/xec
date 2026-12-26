---
title: "in"
description: "Wykonywanie poleceń w kontenerach Docker lub podach Kubernetes"
slug: "/pl/docs/commands/built-in/in"
locale: "pl"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Wykonuje polecenia wewnątrz kontenerów Docker lub podów Kubernetes.

## Składnia {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Opis {#description}

Polecenie `in` wykonuje polecenia, skrypty lub zadania wewnątrz kontenerów Docker i podów Kubernetes. Zapewnia ujednolicony interfejs do wykonywania operacji w kontenerach w różnych środowiskach uruchomieniowych.

## Argumenty {#arguments}

- `<target>` - Docelowy kontener lub pod (obsługuje wzorce)
- `[command...]` - Polecenie do wykonania (opcjonalne, domyślnie uruchamia interaktywną powłokę)

### Wzorce celów {#target-patterns}

- `containers.name` - Konkretny kontener Docker
- `pods.name` - Konkretny pod Kubernetes
- `containers.*` - Wszystkie kontenery Docker
- `pods.*` - Wszystkie pody Kubernetes
- `{containers.web,containers.api}` - Wiele konkretnych celów

## Opcje {#options}

### Wspólne opcje {#common-options}

- `-o, --output <format>` - Format wyjściowy: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego

### Opcje ogólne {#general-options}

- `-p, --profile <profile>` - Profil konfiguracji do użycia
- `-i, --interactive` - Tryb interaktywny (podłączenie do kontenera)
- `--task <task>` - Wykonanie skonfigurowanego zadania na celu
- `--repl` - Uruchomienie sesji REPL z dostępnym $target
- `-t, --timeout <duration>` - Limit czasu polecenia (np. 30s, 5m)
- `-e, --env <key=value>` - Zmienne środowiskowe (można użyć wielokrotnie)
- `-d, --cwd <path>` - Katalog roboczy w kontenerze
- `-u, --user <user>` - Użytkownik, w kontekście którego uruchomione zostanie polecenie
- `--parallel` - Równoległe wykonanie na wielu celach
- `--max-concurrent <n>` - Maksymalna liczba współbieżnych wykonań (domyślnie: 10)
- `--fail-fast` - Zatrzymanie po pierwszym błędzie w trybie równoległym
- `--max-failures <n>` - Zatrzymanie po `n` błędach lub określonym procencie floty (`20%`)
- `-v, --verbose` - Włączenie szczegółowego wyjścia
- `-q, --quiet` - Wyciszenie wyjścia
- `--dry-run` - Podgląd wykonania bez uruchamiania

## Przykłady {#examples}

### Podstawowe wykonywanie poleceń {#basic-command-execution}

Wykonuj proste polecenia w kontenerach:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Powłoka interaktywna {#interactive-shell}

Uruchom sesje interaktywnej powłoki:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Wykonywanie skryptów {#script-execution}

Uruchamiaj skrypty z kontekstem kontenera:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Wykonywanie zadań {#task-execution}

Uruchamiaj skonfigurowane zadania w kontenerach:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Tryb REPL {#repl-mode}

Uruchom REPL z kontekstem kontenera:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Wykonywanie na wielu celach {#multiple-target-execution}

Wykonuj polecenia na wielu celach:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Zmienne środowiskowe {#environment-variables}

Ustaw zmienne środowiskowe dla wykonania:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Wartości z magazynu sekretów {#values-from-the-secret-store}

`secret://name` odczytuje wartość z magazynu na tej maszynie i przekazuje ją
przez środowisko zdalnego procesu:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Wartość nigdy nie trafia do wiersza poleceń — nie pojawia się w historii
powłoki, w logu powtarzającym wywołanie ani w `ps` na żadnej z maszyn — i jest
rejestrowana w mechanizmie maskowania jeszcze przed wysłaniem, dzięki czemu jest
cenzurowana w danych wyjściowych, zdarzeniach i komunikatach błędów, nawet
jeśli polecenie ją wypisze.

Odwołanie do klucza, którego żaden wpis nie zawiera, kończy się błędem zanim
cokolwiek zostanie gdziekolwiek uruchomione, wskazując nazwę klucza zamiast
przerywać w połowie wdrożenia.

### Katalog roboczy {#working-directory}

Ustaw katalog roboczy dla polecenia:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Kontrola limitów czasu {#timeout-control}

Ustaw limity czasu wykonania:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Kontekst użytkownika {#user-context}

Uruchamiaj polecenia jako określony użytkownik:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Typy celów {#target-types}

### Kontenery Docker {#docker-containers}

Wykonuj w kontenerach Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pody Kubernetes {#kubernetes-pods}

Wykonuj w podach Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Zaawansowane użycie {#advanced-usage}

### Wykonywanie równoległe {#parallel-execution}

Uruchamiaj polecenia na wielu celach jednocześnie:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Łączenie poleceń {#command-chaining}

Łącz wiele poleceń:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Kontekst skryptu {#script-context}

Skrypty mają dostęp do kontekstu kontenera:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Testowanie interaktywne {#interactive-testing}

Użyj trybu interaktywnego do debugowania:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Konfiguracja {#configuration}

Skonfiguruj wartości domyślne w `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Funkcje specyficzne dla Dockera {#docker-specific-features}

### Opcje Docker Exec {#docker-exec-options}

Polecenie mapuje się na `docker exec` z opcjami:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Stany kontenera {#container-states}

- Kontener musi być uruchomiony
- Użyj nazwy lub ID kontenera
- Obsługuje dopasowywanie nazw za pomocą wzorców

## Funkcje specyficzne dla Kubernetesa {#kubernetes-specific-features}

### Opcje Kubectl Exec {#kubectl-exec-options}

Polecenie mapuje się na `kubectl exec` z opcjami:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Wybór podu {#pod-selection}

- Pod musi znajdować się w stanie Running
- Przestrzeń nazw pochodzi z konfiguracji
- Wybór kontenera dla podów wielokontenerowych

## Obsługa błędów {#error-handling}

Polecenie obsługuje typowe błędy:

- Nie znaleziono kontenera/podu
- Kontener nie jest uruchomiony
- Nie znaleziono polecenia w kontenerze
- Brak uprawnień
- Przekroczono limit czasu

Użyj `-v, --verbose`, aby uzyskać szczegółowe informacje o błędach.

## Wydajność {#performance-considerations}

- Polecenia wykonują się bezpośrednio w kontenerach (bez narzutu SSH)
- Wykonywanie równoległe dla wielu celów
- Przetwarzanie strumieniowe dla dużych danych wyjściowych
- Wydajne w operacjach wsadowych

## Uwagi dotyczące bezpieczeństwa {#security-notes}

- Respektuje uprawnienia użytkownika kontenera
- Zmienne środowiskowe nie są logowane
- Wrażliwe polecenia powinny używać `--quiet`
- Tryb interaktywny do bezpiecznego wprowadzania danych

## Rozwiązywanie problemów {#troubleshooting}

### Nie znaleziono kontenera {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod nie jest gotowy {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Brak uprawnień {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Powiązane polecenia {#related-commands}

- [on](on.md) - Wykonywanie poleceń na hostach SSH
- [run](run.md) - Uruchamianie skryptów i zadań
- [logs](logs.md) - Wyświetlanie logów kontenera/podu

## Dane wyjściowe {#output}

stdout przenosi właściwą odpowiedź; stderr przenosi wszystko, co dotyczy sposobu
jej uzyskania. W przypadku jednego celu jego stdout jest przekazywane bajt po
bajcie, więc `xec in app "cat /etc/hosts" > hosts` zapisuje wyłącznie ten plik
i nic więcej. W przypadku kilku celów identyczne wyjście jest grupowane, aby
cel o odmiennym wyniku był od razu widoczny. Własne stderr polecenia zawsze
trafia na stderr bez konieczności podawania `--verbose`.

`-o json` zastępuje wszystko jednym dokumentem — o tym samym kształcie, jaki
generuje [on](on.md), dzięki czemu skrypt czytający jeden format odczyta też
drugi.

## Kody wyjścia {#exit-codes}

- `0` - Każdy cel zakończył się sukcesem
- Własny kod wyjścia polecenia, gdy uruchomiono je dokładnie na jednym celu
  i zakończyło się kodem różnym od zera — dzięki temu `xec in app "test -f /etc/passwd"`
  można użyć w instrukcji `if`
- `1` - Wszystko inne: cel nieosiągalny, wzorzec niedopasowany do niczego,
  kilka celów zakończonych niepowodzeniem bez jednego wspólnego kodu do zgłoszenia
