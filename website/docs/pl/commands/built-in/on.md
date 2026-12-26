---
title: "on"
description: "Wykonywanie poleceń na hostach SSH"
slug: "/pl/docs/commands/built-in/on"
locale: "pl"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Wykonywanie poleceń na hostach SSH.

## Składnia {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Opis {#description}

Polecenie `on` wykonuje polecenia, skrypty lub zadania na zdalnych hostach SSH. Zapewnia ujednolicone wykonywanie przez SSH z obsługą operacji równoległych, dopasowywania wzorców oraz bezpośrednich połączeń SSH.

## Argumenty {#arguments}

- `<hosts>` - Specyfikacja hostów SSH (obsługiwane są wzorce)
- `[command...]` - Polecenie do wykonania (opcjonalne w trybach REPL i interaktywnym)

### Specyfikacja hostów {#host-specification}

Hosty można podawać w następujących formatach:
- `hosts.name` - Skonfigurowany host SSH
- `hosts.*` - Wszystkie skonfigurowane hosty SSH
- `hosts.web-*` - Dopasowywanie wzorców
- `{hosts.web1,hosts.web2}` - Wiele konkretnych hostów
- `user@hostname` - Bezpośrednie połączenie SSH
- `hostname` - Bezpośrednie połączenie (używa bieżącego użytkownika)

## Opcje {#options}

### Wspólne opcje {#common-options}

- `-o, --output <format>` - Format wyjścia: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego

### Opcje ogólne {#general-options}

- `-p, --profile <profile>` - Profil konfiguracji do użycia
- `-i, --interactive` - Tryb interaktywny do wybierania hostów i opcji
- `--task <task>` - Wykonanie skonfigurowanego zadania na hostach
- `--repl` - Uruchomienie sesji REPL z dostępnym obiektem $target
- `-t, --timeout <duration>` - Limit czasu wykonania polecenia (np. 30s, 5m)
- `-e, --env <key=value>` - Zmienne środowiskowe (można podać wielokrotnie)
- `-d, --cwd <path>` - Katalog roboczy na zdalnym hoście
- `-u, --user <user>` - Użytkownik, jako który ma zostać wykonane polecenie (nadpisuje konfigurację)
- `--parallel` - Równoległe wykonywanie na wielu hostach
- `--max-concurrent <n>` - Maksymalna liczba równoległych wykonań (domyślnie: 10)
- `--fail-fast` - Zatrzymanie po pierwszym błędzie w trybie równoległym
- `--max-failures <n>` - Zatrzymanie po `n` błędach lub po określonym odsetku floty (`20%`)
- `-v, --verbose` - Włączenie szczegółowego wyjścia
- `-q, --quiet` - Wyciszenie wyjścia
- `--dry-run` - Podgląd wykonania bez faktycznego uruchamiania

## Przykłady {#examples}

### Podstawowe wykonywanie poleceń {#basic-command-execution}

Wykonywanie prostych poleceń na hostach SSH:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Wykonywanie równoległe {#parallel-execution}

Jednoczesne uruchamianie poleceń na wielu hostach:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Identyczne wyjście jest grupowane, dzięki czemu od razu widać maszynę, której wynik odbiega od pozostałych, bez konieczności jej szukania:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Oba limity powstrzymują *uruchamianie* kolejnych hostów. Hosty, które już działają, mogą zakończyć pracę, więc ich wyniki są raportowane zamiast zostać odrzucone, a każdy host, który nie został uruchomiony, zostaje wymieniony z nazwy.

### Wykonywanie skryptów {#script-execution}

Uruchamianie skryptów z kontekstem SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Wykonywanie zadań {#task-execution}

Uruchamianie skonfigurowanych zadań na hostach:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Tryb REPL {#repl-mode}

Uruchamianie REPL z kontekstem SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Tryb interaktywny {#interactive-mode}

Korzystanie z interaktywnych pytań do konfiguracji:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Zmienne środowiskowe {#environment-variables}

Ustawianie zmiennych środowiskowych do zdalnego wykonania:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Katalog roboczy {#working-directory}

Ustawianie zdalnego katalogu roboczego:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Kontrola limitu czasu {#timeout-control}

Ustawianie limitów czasu wykonania:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Nadpisanie użytkownika {#user-override}

Wykonywanie jako inny użytkownik:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Zaawansowane użycie {#advanced-usage}

### Dopasowywanie wzorców {#pattern-matching}

Używanie wzorców do wyboru wielu hostów:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Bezpośrednie połączenia SSH {#direct-ssh-connections}

Łączenie się z hostami spoza konfiguracji:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Kontrola wykonywania równoległego {#parallel-execution-control}

Precyzyjne dostrajanie wykonywania równoległego:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Łączenie poleceń {#command-chaining}

Wykonywanie wielu poleceń:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Kontekst skryptu {#script-context}

Skrypty mają dostęp do kontekstu SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Konfiguracja {#configuration}

Skonfiguruj hosty SSH w pliku `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Funkcje SSH {#ssh-features}

### Opcje połączenia {#connection-options}

Polecenie respektuje konfigurację SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Uwierzytelnianie {#authentication}

Obsługuje wiele metod uwierzytelniania:
- Klucze SSH (preferowane)
- Agent SSH
- Uwierzytelnianie hasłem
- ProxyJump z konfiguracji SSH

### Pulowanie połączeń {#connection-pooling}

Połączenia są gromadzone w puli w celu zwiększenia wydajności:
- Ponowne użycie istniejących połączeń
- Polecenia równoległe współdzielą połączenia
- Automatyczne czyszczenie przy zakończeniu

## Obsługa błędów {#error-handling}

Polecenie obsługuje błędy SSH w kontrolowany sposób:

- Połączenie odrzucone
- Niepowodzenie uwierzytelniania
- Host nieosiągalny
- Nie znaleziono polecenia
- Odmowa dostępu
- Przekroczenie limitu czasu

Użyj flagi `-v, --verbose`, aby uzyskać szczegółowe informacje o błędach.

## Kwestie wydajności {#performance-considerations}

- Pulowanie połączeń zmniejsza narzut
- Wykonywanie równoległe dla wielu hostów
- Strumieniowanie dla dużych strumieni wyjściowych
- Wysoka wydajność w operacjach wsadowych

## Uwagi dotyczące bezpieczeństwa {#security-notes}

- Klucze SSH są preferowane względem haseł
- Hasła są odczytywane ze zmiennych środowiskowych
- Wrażliwe dane nie są logowane
- Respektuje plik `known_hosts` SSH

## Rozwiązywanie problemów {#troubleshooting}

### Problemy z połączeniem {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Problemy z uwierzytelnianiem {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Problemy z limitem czasu {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Powiązane polecenia {#related-commands}

- [in](in.md) - Wykonywanie w kontenerach/podach
- [run](run.md) - Uruchamianie skryptów i zadań
- [forward](forward.md) - Przekierowywanie portów SSH

## Wyjście {#output}

`stdout` przenosi właściwy wynik; `stderr` przenosi wszystko, co dotyczy jego wytworzenia. Postęp, ostrzeżenia, błędy poszczególnych hostów oraz końcowe podsumowanie to komunikaty diagnostyczne, więc `xec on web-1 "cat /etc/hosts" > hosts` zapisuje do pliku wyłącznie samą zawartość i nic poza nią.

Dla pojedynczego hosta jego `stdout` jest przekazywane bajt po bajcie — bez przycinania i bez prefiksów. Dla wielu hostów wyjście jest grupowane w sposób pokazany wyżej, a taki pogrupowany raport sam w sobie stanowi wynik, więc trafia na `stdout`.

Własne `stderr` polecenia zawsze trafia na `stderr`. Nie wymaga to użycia flagi `--verbose`.

Opcja `-o json` zastępuje całość jednym dokumentem:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Każde pole jest zawsze obecne, włącznie z polami pustymi.

## Kody wyjścia {#exit-codes}

- `0` - Każdy host zakończył pracę pomyślnie
- Własny kod wyjścia polecenia, gdy wykonano je na dokładnie jednym hoście i zakończyło się kodem niezerowym — dzięki czemu `xec on web-1 "test -f /etc/nginx.conf"` można użyć w instrukcji `if`
- `1` - W każdym innym przypadku: nieosiągalny host, wzorzec niedopasowujący żadnego hosta, awaria kilku hostów bez jednego wspólnego kodu do zwrócenia
