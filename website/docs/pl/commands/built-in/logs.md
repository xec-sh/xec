---
title: "logs"
description: "Przeglądaj i strumieniuj logi z dowolnego celu"
slug: "/pl/docs/commands/built-in/logs"
locale: "pl"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Przeglądaj i strumieniuj logi z celów lokalnych, hostów SSH, kontenerów Dockera i podów Kubernetes z zaawansowanymi możliwościami filtrowania i analizy.

## Składnia {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Opis {#description}

Polecenie `logs` zapewnia ujednolicone przeglądanie i strumieniowanie logów ze wszystkich typów celów w środowisku Xec. Obsługuje strumieniowanie w czasie rzeczywistym, filtrowanie wzorcem, zapytania czasowe oraz zadania analizy logów. Gdy nie podano celu, uruchamia tryb interaktywny pomagający wybrać cele i skonfigurować opcje podglądu.

## Argumenty {#arguments}

- `[target]` - Specyfikacja celu (opcjonalna w trybie interaktywnym)
- `[path]` - Ścieżka do pliku logów (wymagana dla celów SSH/lokalnych, opcjonalna dla kontenerów/podów)

### Format celu {#target-format}

- `local` - Lokalny system plików
- `hosts.name` - Host SSH
- `containers.name` - Kontener Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Wszystkie kontenery (obsługa symboli wieloznacznych)
- `hosts.web-*` - Dopasowanie do wzorca

## Opcje {#options}

### Opcje wspólne {#common-options}

- `-o, --output <format>` - Format wyjścia: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego

### Opcje ogólne {#general-options}

- `-p, --profile <profile>` - Profil konfiguracji do użycia
- `-v, --verbose` - Włącz szczegółowe wyjście z informacjami debugowania
- `-q, --quiet` - Pomiń komunikaty o postępie i metadane
- `--dry-run` - Podgląd operacji logowania bez ich wykonywania

### Opcje przeglądania logów {#log-viewing-options}

- `-f, --follow` - Śledź wyjście logów (strumieniuj nowe wpisy w czasie rzeczywistym)
- `-n, --tail <lines>` - Liczba linii do wyświetlenia od końca (domyślnie: 50)
- `--since <time>` - Pokaż logi od podanego znacznika czasu (np. 10m, 1h, 2d)
- `--until <time>` - Pokaż logi do podanego znacznika czasu
- `-t, --timestamps` - Wyświetlaj znaczniki czasu przy liniach logów
- `--previous` - Pokaż logi poprzedniego kontenera (tylko Kubernetes)

### Opcje specyficzne dla kontenerów i podów {#containerpod-specific-options}

- `--container <name>` - Nazwa kontenera (dla podów z wieloma kontenerami)

### Opcje filtrowania {#filtering-options}

- `-g, --grep <pattern>` - Filtruj logi według wyrażenia regularnego
- `-v, --invert` - Odwróć dopasowanie grep (wyklucz pasujące linie)
- `-A, --after <lines>` - Pokaż N linii po dopasowaniu grep
- `-B, --before <lines>` - Pokaż N linii przed dopasowaniem grep
- `-C, --context <lines>` - Pokaż N linii przed i po dopasowaniu grep

### Opcje formatowania wyjścia {#output-format-options}

- `--no-color` - Wyłącz kolorowanie poziomów logów
- `--json` - Zwracaj logi jako JSON z metadanymi
- `--prefix` - Poprzedź każdą linię nazwą celu
- `--timestamps` - Dodaj znaczniki czasu do linii logów

### Opcje wielu celów {#multi-target-options}

- `--parallel` - Przeglądaj logi z wielu celów równolegle
- `--aggregate` - Agreguj logi z wielu źródeł (posortowane chronologicznie)

### Integracja z zadaniami {#task-integration}

- `--task <task>` - Uruchom zadanie analizy logów na pobranych logach

## Przykłady {#examples}

### Podstawowe przeglądanie logów {#basic-log-viewing}

Wyświetl ostatnie logi z różnych typów celów:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Strumieniowanie logów w czasie rzeczywistym {#real-time-log-streaming}

Strumieniuj logi na żywo za pomocą flagi `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Filtrowanie według czasu {#time-based-filtering}

Filtruj logi według zakresu czasu:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Filtrowanie wzorcem i wyszukiwanie {#pattern-filtering-and-search}

Użyj filtrowania w stylu grep do analizy logów:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Przeglądanie logów z wielu celów {#multi-target-log-viewing}

Przeglądaj logi z wielu celów jednocześnie:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Skończone odczyty równoległe i zagregowane czekają na każde dopuszczone źródło. Awaria jednego źródła powoduje błąd polecenia przy jednoczesnym zachowaniu wyjścia ze źródeł zakończonych powodzeniem. Śledzenie wielu źródeł za pomocą `--parallel --follow` anuluje i dołącza pozostałe strumienie, jeśli jedno ze źródeł ulegnie awarii.

`--aggregate` sortuje wynik skończony. Łączenie go z `--follow` jest odrzucane przed nawiązaniem połączenia. Do wyjścia na żywo z wielu źródeł użyj `--parallel --follow --prefix`. `--dry-run` wyświetla wybrane operacje bez otwierania strumienia logów.

### Funkcje specyficzne dla kontenerów i podów {#container-and-pod-specific-features}

Wykorzystaj możliwości specyficzne dla kontenerów i podów:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Formatowanie wyjścia {#output-formatting}

Kontroluj format i wygląd wyjścia:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Zadania analizy logów {#log-analysis-tasks}

Uruchamiaj zadania analizy na danych z logów:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Tryb interaktywny {#interactive-mode}

Użyj trybu interaktywnego do prowadzonego przeglądania logów:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Zaawansowane przypadki użycia {#advanced-use-cases}

Złożone operacje na logach i przepływy pracy:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Konfiguracja celów {#target-configuration}

Cele są rozwiązywane z pliku `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Specyfikacje czasu {#time-specifications}

Wartości czasu obsługują wiele formatów:

### Czas względny {#relative-time}
- `5s`, `30s` - Sekundy
- `10m`, `45m` - Minuty
- `2h`, `12h` - Godziny
- `1d`, `7d` - Dni

### Czas bezwzględny {#absolute-time}
- `2024-01-01T10:00:00Z` - Format ISO 8601
- `2024-01-01 10:00:00` - Format standardowy
- `Jan 1 10:00` - Format syslog

### Format przyjazny dla człowieka {#human-friendly}
- `1h ago`, `30m ago` - Opisy względne
- `yesterday`, `today` - Odniesienia do dni

## Filtrowanie wzorcem logów {#log-pattern-filtering}

Opcja `--grep` obsługuje pełne wyrażenia regularne:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Formaty wyjścia {#output-formats}

Gdy stdout nie jest terminalem (potok, CI, `NO_COLOR`), wyjściem są wyłącznie same linie logów: bez kolorów, bez spinnera, bez banera, a dopasowania grep nie są owijane sekwencjami ANSI. `--no-color` wymusza takie samo zachowanie w terminalu. Tryb śledzenia strumieniuje linie do potoku w miarę ich napływania.

### Wyjście standardowe {#standard-output}
Domyślny format czytelny dla człowieka z opcjonalnym kolorowaniem:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Wyjście JSON {#json-output}
Ustrukturyzowane wyjście do przetwarzania programowego:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Wyjście z prefiksem {#prefixed-output}
Wyjście z wielu celów z identyfikacją źródła:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Zadania analizy logów {#log-analysis-tasks-1}

Twórz własne zadania analizy w konfiguracji:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Kwestie wydajności {#performance-considerations}

### Wydajność strumieniowania {#streaming-performance}
- Użyj `--tail`, aby ograniczyć początkową objętość logów
- Zastosuj filtry `--grep`, aby zmniejszyć rozmiar wyjścia
- Rozważ `--since` dla zapytań ograniczonych czasowo

### Operacje na wielu celach {#multi-target-operations}
- `--parallel` poprawia wydajność przy wielu celach
- Opóźnienia sieciowe wpływają na wydajność celów SSH

### Duże pliki logów {#large-log-files}
- Strumieniowanie (`-f`) jest wydajniejsze niż odczyt dużych partii naraz
- Filtrowanie czasowe (`--since`, `--until`) ogranicza przetwarzanie
- Filtrowanie grep odbywa się po stronie źródła, gdy tylko jest to możliwe

## Obsługa błędów {#error-handling}

Typowe scenariusze błędów i ich rozwiązania:

### Nie znaleziono celu {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Nie znaleziono pliku logów {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Odmowa dostępu {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Kontener nie jest uruchomiony {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Kwestie bezpieczeństwa {#security-considerations}

### Uwierzytelnianie SSH {#ssh-authentication}
- Gdy to możliwe, używaj uwierzytelniania kluczem SSH
- Unikaj uwierzytelniania hasłem w automatyzacji
- Skonfiguruj prawidłową weryfikację klucza hosta SSH

### Zawartość logów {#log-content}
- Wrażliwe dane w logach są wyświetlane w niezmienionej postaci
- W razie potrzeby użyj `--grep`, aby odfiltrować poufne informacje
- Uwzględnij polityki rotacji i retencji logów

### Dostęp do plików {#file-access}
- Użytkownicy SSH muszą mieć uprawnienia odczytu do plików logów
- Logi kontenerów są dostępne za pośrednictwem demona Dockera
- Logi Kubernetes wymagają odpowiednich uprawnień RBAC

## Powiązane polecenia {#related-commands}

- [on](on.md) - Wykonywanie poleceń na hostach SSH
- [in](in.md) - Wykonywanie poleceń w kontenerach/podach
- [copy](copy.md) - Kopiowanie plików między celami
- [forward](forward.md) - Przekierowanie portów

## Konfiguracja {#configuration}

Ustaw domyślne wartości polecenia w `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Kody wyjścia {#exit-codes}

- `0` - Powodzenie
- `1` - Błąd ogólny (nie znaleziono celu, brak dostępu do pliku)
- `2` - Nieprawidłowe argumenty lub opcje
- `3` - Błąd konfiguracji
- `4` - Błąd sieci/połączenia
- `5` - Błąd przetwarzania logów

## Wskazówki i dobre praktyki {#tips-and-best-practices}

### Wydajne monitorowanie logów {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Przepływy pracy analizy logów {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integracja z automatyzacją {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
