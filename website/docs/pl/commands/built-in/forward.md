---
title: "forward"
description: "Przekierowuj porty ze zdalnych celów na maszynę lokalną"
slug: "/pl/docs/commands/built-in/forward"
locale: "pl"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Przekierowuje porty między lokalnym systemem a zdalnymi celami (hostami SSH, kontenerami Docker, podami Kubernetes).

## Składnia {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Opis {#description}

Polecenie `forward` ustanawia tunele przekierowania portów między maszyną lokalną a zdalnymi celami. Obsługuje przekierowanie portów SSH, mapowanie portów kontenerów Docker oraz przekierowanie portów podów Kubernetes.

## Argumenty {#arguments}

- `<target>` - Cel, z którego następuje przekierowanie (host SSH, kontener Docker lub pod Kubernetes)
- `<port-mapping>` - Specyfikacja mapowania portów (zobacz Format mapowania portów poniżej)

### Format mapowania portów {#port-mapping-format}

Mapowania portów można określać jako:
- `PORT` - Przekierowanie tego samego numeru portu (local:PORT → remote:PORT)
- `LOCAL:REMOTE` - Przekierowanie portu lokalnego na inny port zdalny
- `0:REMOTE` - Automatyczny wybór dostępnego portu lokalnego
- `PORT1,PORT2` - Przekierowanie wielu portów (rozdzielonych przecinkami)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Wiele niestandardowych mapowań

## Opcje {#options}

### Wspólne opcje {#common-options}

- `-o, --output <format>` - Format wyjścia: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego

### Opcje ogólne {#general-options}

- `-p, --profile <profile>` - Profil konfiguracyjny do użycia
- `-i, --interactive` - Tryb interaktywny do konfigurowania przekierowania portów
- `-b, --bind <address>` - Lokalny adres nasłuchiwania (domyślnie: 127.0.0.1)
- `-r, --reverse` - Odwrotne przekierowanie portów (ze zdalnego na lokalny) — tylko dla celów SSH
- `--background` - Uruchomienie przekierowania portów w tle
- `-v, --verbose` - Włączenie szczegółowych komunikatów wyjściowych
- `-q, --quiet` - Wyciszenie komunikatów wyjściowych
- `--dry-run` - Podgląd przekierowania portów bez jego ustanawiania

## Przykłady {#examples}

### Podstawowe przekierowanie portów {#basic-port-forwarding}

Przekierowanie popularnych portów usług:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Niestandardowe mapowanie portów {#custom-port-mapping}

Mapowanie na inne porty lokalne:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Automatyczny wybór portu {#auto-port-selection}

Pozwól Xec wybrać dostępne porty lokalne:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Różne adresy nasłuchiwania {#different-bind-addresses}

Kontrola lokalnego adresu nasłuchiwania:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Tryb w tle {#background-mode}

Uruchomienie przekierowania portów w tle:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Tryb interaktywny {#interactive-mode}

Użycie interaktywnych podpowiedzi do konfiguracji:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Typy celów {#target-types}

### Hosty SSH {#ssh-hosts}

Przekierowanie portów przez tunele SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Kontenery Docker {#docker-containers}

Przekierowanie portów z kontenerów Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pody Kubernetes {#kubernetes-pods}

Przekierowanie portów z podów Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Zaawansowane użycie {#advanced-usage}

### Przekierowanie wielu portów {#multiple-port-forwarding}

Jednoczesne przekierowanie wielu portów:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Łańcuchy tuneli {#tunnel-chains}

Tworzenie złożonych scenariuszy przekierowania:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Wykrywanie usług {#service-discovery}

Użycie ze wzorcami wykrywania usług:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Konfiguracja {#configuration}

Ustawianie domyślnych opcji przekierowania w `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Bezpieczeństwo sieci {#network-security}

### Bezpieczeństwo adresu nasłuchiwania {#bind-address-security}

- `127.0.0.1` (domyślnie) - Dostęp wyłącznie lokalny
- `0.0.0.0` - Dostęp z sieci (używaj ostrożnie)
- Konkretny adres IP - Powiązanie z konkretnym interfejsem sieciowym

### Zagadnienia dotyczące zapory sieciowej {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Rozwiązywanie problemów {#troubleshooting}

### Częste problemy {#common-issues}

**Port jest już zajęty:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Brak uprawnień (porty < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Odmowa połączenia:**
- Sprawdź, czy usługa docelowa działa
- Sprawdź reguły zapory sieciowej
- Potwierdź konfigurację celu

### Debugowanie {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Czyszczenie zasobów {#cleanup}

Przekierowania portów są automatycznie zamykane, gdy:
- Proces zostanie zakończony (Ctrl+C)
- Sesja terminala dobiegnie końca
- System zostanie zamknięty

Dla przekierowań uruchomionych w tle:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Zagadnienia wydajnościowe {#performance-considerations}

- Przekierowanie SSH wprowadza narzut szyfrowania
- Przekierowanie Docker wykorzystuje `socat` dla wydajności
- Przekierowanie Kubernetes wykorzystuje natywny `kubectl`
- Wiele portów współdzieli ten sam tunel, gdy jest to możliwe

## Ograniczenia {#limitations}

- Odwrotne przekierowanie (`-r`) jest dostępne wyłącznie dla celów SSH
- Przekierowanie UDP nie jest obsługiwane
- Dynamiczne przekierowanie portów (SOCKS) nie jest dostępne
- Maksymalnie 65535 portów na cel

## Powiązane polecenia {#related-commands}

- [on](on.md) - Wykonywanie poleceń na hostach SSH
- [in](in.md) - Wykonywanie poleceń w kontenerach/podach
- [copy](copy.md) - Przesyłanie plików do/z celów

## Kody wyjścia {#exit-codes}

- `0` - Sukces, przekierowanie ustanowione
- `1` - Błąd ogólny
- `2` - Nieprawidłowe argumenty
- `3` - Nie znaleziono celu
- `4` - Powiązanie portu nie powiodło się
- `5` - Błąd sieciowy
