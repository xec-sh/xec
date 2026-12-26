---
title: "logs"
description: "Logs von beliebigen Zielen anzeigen und streamen"
slug: "/de/docs/commands/built-in/logs"
locale: "de"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Logs von Zielen über lokale Systeme, SSH-Hosts, Docker-Container und Kubernetes-Pods hinweg mit erweiterten Filter- und Analysefunktionen anzeigen und streamen.

## Syntax {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Beschreibung {#description}

Der Befehl `logs` bietet eine einheitliche Anzeige und ein Streaming von Logs über alle Zieltypen in Ihrer Xec-Umgebung hinweg. Er unterstützt Echtzeit-Log-Streaming, Musterfilterung, zeitbasierte Abfragen und Log-Analyse-Tasks. Wenn kein Ziel angegeben wird, startet er einen interaktiven Modus, der Sie bei der Auswahl der Ziele und der Konfiguration der Anzeigeoptionen unterstützt.

## Argumente {#arguments}

- `[target]` - Zielspezifikation (optional für den interaktiven Modus)
- `[path]` - Pfad zur Log-Datei (erforderlich für SSH-/lokale Ziele, optional für Container/Pods)

### Zielformat {#target-format}

- `local` - Lokales Dateisystem
- `hosts.name` - SSH-Host
- `containers.name` - Docker-Container
- `pods.name` - Kubernetes-Pod
- `containers.*` - Alle Container (Wildcard-Unterstützung)
- `hosts.web-*` - Musterabgleich

## Optionen {#options}

### Gängige Optionen {#common-options}

- `-o, --output <format>` - Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` - Pfad zur Konfigurationsdatei

### Allgemeine Optionen {#general-options}

- `-p, --profile <profile>` - Zu verwendendes Konfigurationsprofil
- `-v, --verbose` - Ausführliche Ausgabe mit Debug-Informationen aktivieren
- `-q, --quiet` - Fortschritts- und Metadatenausgaben unterdrücken
- `--dry-run` - Vorschau der Log-Operationen ohne Ausführung

### Optionen für die Log-Anzeige {#log-viewing-options}

- `-f, --follow` - Log-Ausgabe verfolgen (neue Logs in Echtzeit streamen)
- `-n, --tail <lines>` - Anzahl der Zeilen vom Ende, die angezeigt werden sollen (Standard: 50)
- `--since <time>` - Logs ab Zeitstempel anzeigen (z. B. 10m, 1h, 2d)
- `--until <time>` - Logs bis Zeitstempel anzeigen
- `-t, --timestamps` - Zeitstempel bei Log-Zeilen anzeigen
- `--previous` - Logs vorheriger Container anzeigen (nur Kubernetes)

### Container-/Pod-spezifische Optionen {#containerpod-specific-options}

- `--container <name>` - Containername (für Pods mit mehreren Containern)

### Filteroptionen {#filtering-options}

- `-g, --grep <pattern>` - Logs anhand eines Regex-Musters filtern
- `-v, --invert` - Grep-Treffer umkehren (passende Zeilen ausschließen)
- `-A, --after <lines>` - N Zeilen nach einem Grep-Treffer anzeigen
- `-B, --before <lines>` - N Zeilen vor einem Grep-Treffer anzeigen
- `-C, --context <lines>` - N Zeilen vor und nach einem Grep-Treffer anzeigen

### Optionen für das Ausgabeformat {#output-format-options}

- `--no-color` - Farbige Ausgabe für Log-Level deaktivieren
- `--json` - Logs als JSON mit Metadaten ausgeben
- `--prefix` - Jeder Zeile den Zielnamen voranstellen
- `--timestamps` - Zeitstempel zu Log-Zeilen hinzufügen

### Optionen für mehrere Ziele {#multi-target-options}

- `--parallel` - Logs von mehreren Zielen parallel anzeigen
- `--aggregate` - Logs aus mehreren Quellen aggregieren (zeitlich sortiert)

### Task-Integration {#task-integration}

- `--task <task>` - Einen Log-Analyse-Task auf den Logs ausführen

## Beispiele {#examples}

### Einfache Log-Anzeige {#basic-log-viewing}

Aktuelle Logs verschiedener Zieltypen anzeigen:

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

### Log-Streaming in Echtzeit {#real-time-log-streaming}

Live-Logs mit dem Flag `--follow` streamen:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Zeitbasierte Filterung {#time-based-filtering}

Logs nach Zeitbereich filtern:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Musterfilterung und Suche {#pattern-filtering-and-search}

Grep-ähnliche Filterung für die Log-Analyse nutzen:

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

### Log-Anzeige für mehrere Ziele {#multi-target-log-viewing}

Logs von mehreren Zielen gleichzeitig anzeigen:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Endliche parallele und aggregierte Lesevorgänge warten auf jede zugelassene Quelle. Eine fehlgeschlagene Quelle lässt den Befehl fehlschlagen, während die Ausgabe erfolgreicher Quellen erhalten bleibt. Das Verfolgen mehrerer Quellen mit `--parallel --follow` bricht die anderen Streams ab und führt sie zusammen, wenn eine Quelle fehlschlägt.

`--aggregate` sortiert ein endliches Ergebnis. Die Kombination mit `--follow` wird noch vor dem Verbindungsaufbau abgelehnt. Verwenden Sie `--parallel --follow --prefix` für eine Live-Ausgabe aus mehreren Quellen. `--dry-run` zeigt die ausgewählten Operationen an, ohne einen Log-Stream zu öffnen.

### Container- und Pod-spezifische Funktionen {#container-and-pod-specific-features}

Container- bzw. Pod-spezifische Fähigkeiten nutzen:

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

### Ausgabeformatierung {#output-formatting}

Ausgabeformat und Darstellung steuern:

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

### Log-Analyse-Tasks {#log-analysis-tasks}

Analyse-Tasks auf Log-Daten ausführen:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Interaktiver Modus {#interactive-mode}

Den interaktiven Modus für eine geführte Log-Anzeige verwenden:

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

### Erweiterte Anwendungsfälle {#advanced-use-cases}

Komplexe Log-Operationen und -Workflows:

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

## Zielkonfiguration {#target-configuration}

Ziele werden aus Ihrer `.xec/config.yaml` aufgelöst:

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

## Zeitangaben {#time-specifications}

Zeitwerte unterstützen mehrere Formate:

### Relative Zeitangaben {#relative-time}
- `5s`, `30s` - Sekunden
- `10m`, `45m` - Minuten
- `2h`, `12h` - Stunden
- `1d`, `7d` - Tage

### Absolute Zeitangaben {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO-8601-Format
- `2024-01-01 10:00:00` - Standardformat
- `Jan 1 10:00` - Syslog-Format

### Menschenlesbare Angaben {#human-friendly}
- `1h ago`, `30m ago` - Relative Beschreibungen
- `yesterday`, `today` - Tagesreferenzen

## Musterfilterung in Logs {#log-pattern-filtering}

Die Option `--grep` unterstützt vollständige reguläre Ausdrücke (Regex-Muster):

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

## Ausgabeformate {#output-formats}

Wenn stdout kein Terminal ist (eine Pipe, CI, `NO_COLOR`), besteht die Ausgabe
ausschließlich aus den Log-Zeilen: keine Farben, kein Spinner, kein Banner, und
Grep-Treffer werden nicht in ANSI-Sequenzen umschlossen. `--no-color` erzwingt
dasselbe in einem Terminal. Im Follow-Modus werden Zeilen direkt bei ihrem Eintreffen
in die Pipe gestreamt.

### Standardausgabe {#standard-output}
Standardmäßiges, menschenlesbares Format mit optionaler Farbgebung:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON-Ausgabe {#json-output}
Strukturierte Ausgabe für die programmatische Weiterverarbeitung:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Ausgabe mit Präfix {#prefixed-output}
Ausgabe für mehrere Ziele mit Zielkennzeichnung:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Log-Analyse-Tasks {#log-analysis-tasks-1}

Benutzerdefinierte Analyse-Tasks in Ihrer Konfiguration erstellen:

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

## Hinweise zur Performance {#performance-considerations}

### Streaming-Performance {#streaming-performance}
- Verwenden Sie `--tail`, um das anfängliche Log-Volumen zu begrenzen
- Wenden Sie `--grep`-Filter an, um die Ausgabe zu reduzieren
- Ziehen Sie `--since` für zeitlich begrenzte Abfragen in Betracht

### Operationen auf mehreren Zielen {#multi-target-operations}
- `--parallel` verbessert die Performance bei mehreren Zielen
- Netzwerklatenz beeinflusst die Performance von SSH-Zielen

### Große Log-Dateien {#large-log-files}
- Streaming (`-f`) ist effizienter als große Batch-Lesevorgänge
- Zeitbasierte Filterung (`--since`, `--until`) reduziert den Verarbeitungsaufwand
- Grep-Filterung erfolgt nach Möglichkeit direkt an der Quelle

## Fehlerbehandlung {#error-handling}

Häufige Fehlerszenarien und Lösungen:

### Ziel nicht gefunden {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Log-Datei nicht gefunden {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Zugriff verweigert {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Container läuft nicht {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Sicherheitsaspekte {#security-considerations}

### SSH-Authentifizierung {#ssh-authentication}
- Verwenden Sie nach Möglichkeit eine SSH-Schlüsselauthentifizierung
- Vermeiden Sie Passwortauthentifizierung in der Automatisierung
- Konfigurieren Sie eine ordnungsgemäße SSH-Host-Key-Überprüfung

### Log-Inhalte {#log-content}
- Sensible Daten in Logs werden unverändert angezeigt
- Verwenden Sie `--grep`, um bei Bedarf sensible Informationen herauszufiltern
- Berücksichtigen Sie Richtlinien für Log-Rotation und Aufbewahrung

### Dateizugriff {#file-access}
- SSH-Benutzer benötigen Leserechte für Log-Dateien
- Container-Logs sind über den Docker-Daemon zugänglich
- Kubernetes-Logs erfordern entsprechende RBAC-Berechtigungen

## Verwandte Befehle {#related-commands}

- [on](on.md) - Befehle auf SSH-Hosts ausführen
- [in](in.md) - Befehle in Containern/Pods ausführen
- [copy](copy.md) - Dateien zwischen Zielen kopieren
- [forward](forward.md) - Portweiterleitung

## Konfiguration {#configuration}

Befehlsstandards in `.xec/config.yaml` festlegen:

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

## Exit-Codes {#exit-codes}

- `0` - Erfolg
- `1` - Allgemeiner Fehler (Ziel nicht gefunden, Datei nicht zugänglich)
- `2` - Ungültige Argumente oder Optionen
- `3` - Konfigurationsfehler
- `4` - Netzwerk-/Verbindungsfehler
- `5` - Log-Verarbeitungsfehler

## Tipps und Best Practices {#tips-and-best-practices}

### Effizientes Log-Monitoring {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Workflows für die Log-Analyse {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integration in die Automatisierung {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
