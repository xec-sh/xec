---
title: "on"
description: "Befehle auf SSH-Hosts ausführen"
slug: "/de/docs/commands/built-in/on"
locale: "de"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Befehle auf SSH-Hosts ausführen.

## Übersicht {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Beschreibung {#description}

Der Befehl `on` führt Befehle, Skripte oder Tasks auf entfernten SSH-Hosts aus. Er bietet eine einheitliche SSH-Ausführung mit Unterstützung für parallele Operationen, Musterabgleich und direkte SSH-Verbindungen.

## Argumente {#arguments}

- `<hosts>` - SSH-Host-Angabe (Muster werden unterstützt)
- `[command...]` - Auszuführender Befehl (optional für REPL- und interaktive Modi)

### Host-Angabe {#host-specification}

Hosts können wie folgt angegeben werden:
- `hosts.name` - Konfigurierter SSH-Host
- `hosts.*` - Alle konfigurierten SSH-Hosts
- `hosts.web-*` - Musterabgleich
- `{hosts.web1,hosts.web2}` - Mehrere bestimmte Hosts
- `user@hostname` - Direkte SSH-Verbindung
- `hostname` - Direkte Verbindung (verwendet den aktuellen Benutzer)

## Optionen {#options}

### Häufige Optionen {#common-options}

- `-o, --output <format>` - Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` - Pfad zur Konfigurationsdatei

### Allgemeine Optionen {#general-options}

- `-p, --profile <profile>` - Zu verwendendes Konfigurationsprofil
- `-i, --interactive` - Interaktiver Modus zur Auswahl von Hosts und Optionen
- `--task <task>` - Einen konfigurierten Task auf den Hosts ausführen
- `--repl` - Eine REPL-Sitzung starten, in der $target verfügbar ist
- `-t, --timeout <duration>` - Zeitlimit für den Befehl (z. B. 30s, 5m)
- `-e, --env <key=value>` - Umgebungsvariablen (kann mehrfach verwendet werden)
- `-d, --cwd <path>` - Arbeitsverzeichnis auf dem entfernten Host
- `-u, --user <user>` - Benutzer, als der der Befehl ausgeführt wird (überschreibt die Konfiguration)
- `--parallel` - Auf mehreren Hosts parallel ausführen
- `--max-concurrent <n>` - Maximale gleichzeitige Ausführungen (Standard: 10)
- `--fail-fast` - Im Parallelmodus beim ersten Fehler abbrechen
- `--max-failures <n>` - Nach `n` Fehlern oder einem Anteil der Flotte (`20%`) anhalten
- `-v, --verbose` - Ausführliche Ausgabe aktivieren
- `-q, --quiet` - Ausgabe unterdrücken
- `--dry-run` - Vorschau der Ausführung ohne tatsächlichen Start

## Beispiele {#examples}

### Grundlegende Befehlsausführung {#basic-command-execution}

Einfache Befehle auf SSH-Hosts ausführen:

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

### Parallele Ausführung {#parallel-execution}

Befehle auf mehreren Hosts gleichzeitig ausführen:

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

Identische Ausgaben werden gruppiert, sodass Sie direkt die Maschine sehen, die abweicht, statt sie selbst suchen zu müssen:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Beide Grenzwerte verhindern, dass neue Hosts *gestartet* werden. Bereits laufende Hosts dürfen noch abschließen, sodass ihre Ergebnisse gemeldet statt verworfen werden, und jeder Host, der gar nicht erst gestartet wurde, wird namentlich aufgeführt.

### Skriptausführung {#script-execution}

Skripte mit SSH-Kontext ausführen:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Task-Ausführung {#task-execution}

Konfigurierte Tasks auf Hosts ausführen:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL-Modus {#repl-mode}

REPL mit SSH-Kontext starten:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Interaktiver Modus {#interactive-mode}

Interaktive Eingabeaufforderungen für die Konfiguration verwenden:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Umgebungsvariablen {#environment-variables}

Umgebungsvariablen für die entfernte Ausführung setzen:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Arbeitsverzeichnis {#working-directory}

Entferntes Arbeitsverzeichnis festlegen:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Zeitüberschreitungen steuern {#timeout-control}

Zeitlimits für die Ausführung festlegen:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Benutzer überschreiben {#user-override}

Als anderer Benutzer ausführen:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Erweiterte Verwendung {#advanced-usage}

### Musterabgleich {#pattern-matching}

Muster verwenden, um mehrere Hosts auszuwählen:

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

### Direkte SSH-Verbindungen {#direct-ssh-connections}

Verbindung zu Hosts herstellen, die nicht in der Konfiguration stehen:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Parallele Ausführung steuern {#parallel-execution-control}

Parallele Ausführung fein abstimmen:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Befehle verketten {#command-chaining}

Mehrere Befehle ausführen:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Skriptkontext {#script-context}

Skripte haben Zugriff auf den SSH-Kontext:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Konfiguration {#configuration}

SSH-Hosts in `.xec/config.yaml` konfigurieren:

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

## SSH-Funktionen {#ssh-features}

### Verbindungsoptionen {#connection-options}

Der Befehl berücksichtigt die SSH-Konfiguration:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Authentifizierung {#authentication}

Unterstützt mehrere Authentifizierungsmethoden:
- SSH-Schlüssel (bevorzugt)
- SSH-Agent
- Passwortauthentifizierung
- ProxyJump aus der SSH-Konfiguration

### Connection-Pooling {#connection-pooling}

Verbindungen werden aus Effizienzgründen gepoolt:
- Bestehende Verbindungen werden wiederverwendet
- Parallele Befehle teilen sich Verbindungen
- Automatische Bereinigung beim Beenden

## Fehlerbehandlung {#error-handling}

Der Befehl behandelt SSH-Fehler sauber:

- Verbindung abgelehnt
- Authentifizierung fehlgeschlagen
- Host nicht erreichbar
- Befehl nicht gefunden
- Berechtigung verweigert
- Zeitlimit überschritten

Verwenden Sie `-v, --verbose` für detaillierte Fehlerinformationen.

## Hinweise zur Performance {#performance-considerations}

- Connection-Pooling reduziert den Verbindungsaufbau-Overhead
- Parallele Ausführung für mehrere Hosts
- Streaming für große Ausgaben
- Effizient für Stapeloperationen

## Sicherheitshinweise {#security-notes}

- SSH-Schlüssel werden gegenüber Passwörtern bevorzugt
- Passwörter werden aus Umgebungsvariablen gelesen
- Sensible Daten werden nicht protokolliert
- Respektiert SSH-`known_hosts`

## Fehlerbehebung {#troubleshooting}

### Verbindungsprobleme {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Authentifizierungsprobleme {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Probleme mit Zeitüberschreitungen {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Verwandte Befehle {#related-commands}

- [in](in.md) - In Containern/Pods ausführen
- [run](run.md) - Skripte und Tasks ausführen
- [forward](forward.md) - SSH-Portweiterleitung

## Ausgabe {#output}

stdout liefert das eigentliche Ergebnis; stderr enthält alles, was über dessen Erzeugung mitgeteilt wird. Fortschritt, Warnungen, Fehler pro Host und die abschließende Zusammenfassung sind Diagnosedaten, sodass `xec on web-1 "cat /etc/hosts" > hosts` ausschließlich die Datei schreibt und nichts weiter.

Bei einem einzelnen Host wird dessen stdout Byte für Byte durchgereicht — ohne Kürzung, ohne Präfix. Bei mehreren Hosts wird die Ausgabe wie oben gezeigt gruppiert, und der gruppierte Bericht ist selbst das Ergebnis, sodass er auf stdout landet.

Der eigene stderr eines Befehls gelangt immer zu stderr. Dafür ist `--verbose` nicht erforderlich.

`-o json` ersetzt alles durch ein einziges Dokument:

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

Jedes Feld ist immer vorhanden, einschließlich der leeren Felder.

## Exit-Codes {#exit-codes}

- `0` - Jeder Host war erfolgreich
- Der eigene Exit-Code des Befehls, wenn genau ein Host ausgeführt wurde und mit einem Wert ungleich null beendet wurde — sodass `xec on web-1 "test -f /etc/nginx.conf"` in einem `if` verwendet werden kann
- `1` - Alles andere: ein Host, der nicht erreicht werden konnte, ein Muster ohne Treffer oder mehrere fehlgeschlagene Hosts ohne einen einzelnen eindeutigen Code
