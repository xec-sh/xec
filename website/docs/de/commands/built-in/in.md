---
title: "in"
description: "Befehle in Docker-Containern oder Kubernetes-Pods ausführen"
slug: "/de/docs/commands/built-in/in"
locale: "de"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Führt Befehle in Docker-Containern oder Kubernetes-Pods aus.

## Übersicht {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Beschreibung {#description}

Der Befehl `in` führt Befehle, Skripte oder Tasks in Docker-Containern und Kubernetes-Pods aus. Er bietet eine einheitliche Schnittstelle für die Ausführung in Containern über verschiedene Container-Laufzeitumgebungen hinweg.

## Argumente {#arguments}

- `<target>` – Zielcontainer oder -Pod (unterstützt Muster)
- `[command...]` – Auszuführender Befehl (optional, standardmäßig eine interaktive Shell)

### Zielmuster {#target-patterns}

- `containers.name` – Bestimmter Docker-Container
- `pods.name` – Bestimmter Kubernetes-Pod
- `containers.*` – Alle Docker-Container
- `pods.*` – Alle Kubernetes-Pods
- `{containers.web,containers.api}` – Mehrere bestimmte Ziele

## Optionen {#options}

### Häufige Optionen {#common-options}

- `-o, --output <format>` – Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` – Pfad zur Konfigurationsdatei

### Allgemeine Optionen {#general-options}

- `-p, --profile <profile>` – Zu verwendendes Konfigurationsprofil
- `-i, --interactive` – Interaktiver Modus (an Container anhängen)
- `--task <task>` – Einen konfigurierten Task im Ziel ausführen
- `--repl` – Eine REPL-Sitzung mit verfügbarem `$target` starten
- `-t, --timeout <duration>` – Befehls-Timeout (z. B. 30s, 5m)
- `-e, --env <key=value>` – Umgebungsvariablen (kann mehrfach angegeben werden)
- `-d, --cwd <path>` – Arbeitsverzeichnis im Container
- `-u, --user <user>` – Benutzer, unter dem der Befehl ausgeführt wird
- `--parallel` – Auf mehreren Zielen parallel ausführen
- `--max-concurrent <n>` – Maximale gleichzeitige Ausführungen (Standard: 10)
- `--fail-fast` – Bei erstem Fehler im Parallelmodus abbrechen
- `--max-failures <n>` – Nach `n` Fehlern oder einem Anteil der Flotte (`20%`) stoppen
- `-v, --verbose` – Ausführliche Ausgabe aktivieren
- `-q, --quiet` – Ausgabe unterdrücken
- `--dry-run` – Vorschau der Ausführung ohne tatsächlichen Start

## Beispiele {#examples}

### Grundlegende Befehlsausführung {#basic-command-execution}

Einfache Befehle in Containern ausführen:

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

### Interaktive Shell {#interactive-shell}

Interaktive Shell-Sitzungen starten:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Skriptausführung {#script-execution}

Skripte mit Container-Kontext ausführen:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Task-Ausführung {#task-execution}

Konfigurierte Tasks in Containern ausführen:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL-Modus {#repl-mode}

REPL mit Container-Kontext starten:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Ausführung auf mehreren Zielen {#multiple-target-execution}

Auf mehreren Zielen ausführen:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Umgebungsvariablen {#environment-variables}

Umgebungsvariablen für die Ausführung festlegen:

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

#### Werte aus dem Secret-Store {#values-from-the-secret-store}

`secret://name` liest den Wert aus dem Store dieses Rechners und übergibt ihn
über die Umgebung des entfernten Prozesses:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Der Wert wird niemals Teil einer Befehlszeile — weder in der Shell-Historie,
noch in einem Log, das den Aufruf ausgibt, noch in `ps` auf einem der beiden
Rechner — und er wird vor der Übertragung beim Masker registriert, sodass er
in Ausgaben, Ereignissen und Fehlermeldungen geschwärzt wird, selbst wenn der
Befehl ihn ausgibt.

Eine Referenz auf einen Schlüssel, den kein Store enthält, schlägt fehl, bevor
irgendwo etwas ausgeführt wird, und benennt den Schlüssel, anstatt mitten in
einem Deployment abzubrechen.

### Arbeitsverzeichnis {#working-directory}

Arbeitsverzeichnis für den Befehl festlegen:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Timeout-Steuerung {#timeout-control}

Ausführungs-Timeouts festlegen:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Benutzerkontext {#user-context}

Befehle als bestimmter Benutzer ausführen:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Zieltypen {#target-types}

### Docker-Container {#docker-containers}

In Docker-Containern ausführen:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes-Pods {#kubernetes-pods}

In Kubernetes-Pods ausführen:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Erweiterte Verwendung {#advanced-usage}

### Parallele Ausführung {#parallel-execution}

Befehle auf mehreren Zielen gleichzeitig ausführen:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Befehlsverkettung {#command-chaining}

Mehrere Befehle verketten:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Skriptkontext {#script-context}

Skripte haben Zugriff auf den Container-Kontext:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Interaktives Testen {#interactive-testing}

Den interaktiven Modus zum Debuggen verwenden:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Konfiguration {#configuration}

Standardwerte in `.xec/config.yaml` konfigurieren:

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

## Docker-spezifische Funktionen {#docker-specific-features}

### Docker-Exec-Optionen {#docker-exec-options}

Der Befehl wird auf `docker exec` mit Optionen abgebildet:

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

### Container-Zustände {#container-states}

- Container muss laufen
- Containername oder -ID verwenden
- Unterstützt Mustervergleich auf Namen

## Kubernetes-spezifische Funktionen {#kubernetes-specific-features}

### Kubectl-Exec-Optionen {#kubectl-exec-options}

Der Befehl wird auf `kubectl exec` mit Optionen abgebildet:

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

### Pod-Auswahl {#pod-selection}

- Pod muss sich im Zustand Running befinden
- Namespace aus der Konfiguration
- Container-Auswahl für Multi-Container-Pods

## Fehlerbehandlung {#error-handling}

Der Befehl behandelt häufige Fehler:

- Container/Pod nicht gefunden
- Container läuft nicht
- Befehl im Container nicht gefunden
- Berechtigung verweigert
- Timeout überschritten

Verwenden Sie `-v, --verbose` für detaillierte Fehlerinformationen.

## Leistungshinweise {#performance-considerations}

- Befehle werden direkt in Containern ausgeführt (kein SSH-Overhead)
- Parallele Ausführung für mehrere Ziele
- Stream-Verarbeitung für große Ausgaben
- Effizient für Stapeloperationen

## Sicherheitshinweise {#security-notes}

- Respektiert Container-Benutzerberechtigungen
- Umgebungsvariablen werden nicht protokolliert
- Sensible Befehle sollten `--quiet` verwenden
- Interaktiver Modus für sichere Eingaben

## Fehlerbehebung {#troubleshooting}

### Container nicht gefunden {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod nicht bereit {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Zugriff verweigert {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Verwandte Befehle {#related-commands}

- [on](on.md) – Befehle auf SSH-Hosts ausführen
- [run](run.md) – Skripte und Tasks ausführen
- [logs](logs.md) – Container-/Pod-Logs anzeigen

## Ausgabe {#output}

stdout enthält die Antwort; stderr enthält alles, was über deren Erzeugung
gesagt wird. Bei einem einzelnen Ziel wird dessen stdout Byte für Byte
durchgereicht, sodass `xec in app "cat /etc/hosts" > hosts` die Datei schreibt
und nichts weiter. Bei mehreren Zielen werden identische Ausgaben gruppiert,
damit das abweichende Ziel sichtbar wird. Die eigene stderr-Ausgabe eines
Befehls erreicht immer stderr, ohne dass `--verbose` nötig ist.

`-o json` ersetzt all dies durch ein einzelnes Dokument — in derselben Struktur,
die auch [on](on.md) erzeugt, sodass ein Skript, das das eine liest, auch das
andere lesen kann.

## Exit-Codes {#exit-codes}

- `0` – Jedes Ziel war erfolgreich
- Der eigene Exit-Code des Befehls, wenn genau ein Ziel lief und mit einem
  Wert ungleich Null beendet wurde — sodass `xec in app "test -f /etc/passwd"`
  in einem `if` verwendet werden kann
- `1` – Alles andere: ein Ziel, das nicht erreicht werden konnte, ein Muster,
  das auf nichts passte, oder mehrere Ziele, die ohne einen einzelnen
  meldefähigen Code fehlschlugen
