---
title: "copy"
description: "Kopiowanie plików i katalogów między celami"
slug: "/pl/docs/commands/built-in/copy"
locale: "pl"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Kopiuje pliki i katalogi między celami (lokalnym systemem plików, hostami SSH, kontenerami Docker oraz podami Kubernetes).

## Składnia {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Opis {#description}

Polecenie `copy` przesyła pliki i katalogi między różnymi celami w środowisku Xec. Obsługuje kopiowanie pomiędzy dowolną kombinacją lokalnego systemu plików, hostów SSH, kontenerów Docker oraz podów Kubernetes.

## Argumenty {#arguments}

- `<source>` - Ścieżka źródłowa w formacie `[target:]path`
- `<destination>` - Ścieżka docelowa w formacie `[target:]path`

### Format ścieżki {#path-format}

Ścieżki można określać jako:
- `path` - Ścieżka lokalna (względna lub bezwzględna)
- `local:path` - Jawna ścieżka lokalna
- `hosts.name:path` - Ścieżka na hoście SSH
- `containers.name:path` - Ścieżka w kontenerze Docker
- `pods.name:path` - Ścieżka w podzie Kubernetes

## Opcje {#options}

### Wspólne opcje {#common-options}

- `-o, --output <format>` - Format wyjściowy: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego

### Opcje ogólne {#general-options}

- `-p, --profile <profile>` - Profil konfiguracji do użycia
- `-i, --interactive` - Tryb interaktywny do wybierania plików i opcji
- `-r, --recursive` - Rekurencyjne kopiowanie katalogów
- `--preserve` - Zachowanie atrybutów plików (znaczników czasu, uprawnień)
- `-f, --force` - Wymuszenie nadpisania istniejących plików
- `--parallel` - Równoległe kopiowanie wielu plików
- `--max-concurrent <n>` - Maksymalna liczba współbieżnych operacji kopiowania (domyślnie: 4)
- `-v, --verbose` - Włączenie szczegółowego wyjścia
- `-q, --quiet` - Wyciszenie wyjścia
- `--dry-run` - Podgląd operacji kopiowania bez ich wykonywania

## Przykłady {#examples}

### Podstawowe kopiowanie pliku {#basic-file-copy}

Skopiuj pojedynczy plik z maszyny lokalnej na zdalny host:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Kopiowanie katalogów {#directory-copy}

Skopiuj całe katalogi za pomocą flagi `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Wiele celów {#multiple-targets}

Kopiuj z lub do wielu celów przy użyciu symboli wieloznacznych:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Kopiowanie między różnymi typami celów {#cross-target-copy}

Kopiuj bezpośrednio między różnymi typami celów:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Zaawansowane użycie {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Wzorce i symbole wieloznaczne {#patterns-and-wildcards}

Polecenie `copy` obsługuje różne mechanizmy dopasowywania wzorców:

- `*` - Dopasowuje dowolne znaki
- `?` - Dopasowuje pojedynczy znak
- `{a,b,c}` - Rozwinięcie nawiasów klamrowych
- `**` - Dopasowanie rekurencyjne (gdy używane w ścieżkach)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Rozwiązywanie celów {#target-resolution}

Cele są rozwiązywane na podstawie pliku `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Wydajność {#performance-considerations}

- Użyj `--parallel` przy operacjach na wielu plikach
- Dostosuj `--max-concurrent` do przepustowości sieci
- Duże pliki są przesyłane strumieniowo, a nie ładowane w całości do pamięci
- Dla długotrwałych operacji wyświetlany jest wskaźnik postępu

## Obsługa błędów {#error-handling}

Polecenie elegancko obsługuje typowe błędy:

- Nie znaleziono pliku źródłowego
- Brak uprawnień w miejscu docelowym
- Problemy z łącznością sieciową
- Cel nieosiągalny
- Brak miejsca na dysku

Użyj `-v, --verbose`, aby uzyskać szczegółowe informacje o błędach.

## Uwagi dotyczące bezpieczeństwa {#security-notes}

- Uwierzytelnianie kluczem SSH jest preferowane względem haseł
- Uprawnienia plików są zachowywane przy użyciu `--preserve`
- Pliki tymczasowe są usuwane w przypadku błędu
- Wrażliwe dane nie są logowane w trybie szczegółowym

## Powiązane polecenia {#related-commands}

- [on](on.md) - Wykonywanie poleceń na hostach SSH
- [in](in.md) - Wykonywanie poleceń w kontenerach/podach
- [watch](watch.md) - Obserwowanie zmian w plikach

## Konfiguracja {#configuration}

Domyślne ustawienia polecenia można skonfigurować w pliku `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Kody wyjścia {#exit-codes}

- `0` - Sukces
- `1` - Błąd ogólny
- `2` - Nieprawidłowe argumenty
- `3` - Nie znaleziono źródła
- `4` - Błąd miejsca docelowego
- `5` - Błąd sieci
