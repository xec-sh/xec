---
title: "copy"
description: "Dateien und Verzeichnisse zwischen Zielen kopieren"
slug: "/de/docs/commands/built-in/copy"
locale: "de"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Kopiert Dateien und Verzeichnisse zwischen Zielen (lokal, SSH-Hosts, Docker-Container, Kubernetes-Pods).

## Übersicht {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Beschreibung {#description}

Der Befehl `copy` überträgt Dateien und Verzeichnisse zwischen verschiedenen Zielen in Ihrer Xec-Umgebung. Er unterstützt das Kopieren zwischen beliebigen Kombinationen aus lokalem Dateisystem, SSH-Hosts, Docker-Containern und Kubernetes-Pods.

## Argumente {#arguments}

- `<source>` – Quellpfad im Format `[target:]path`
- `<destination>` – Zielpfad im Format `[target:]path`

### Pfadformat {#path-format}

Pfade können wie folgt angegeben werden:
- `path` – Lokaler Pfad (relativ oder absolut)
- `local:path` – Expliziter lokaler Pfad
- `hosts.name:path` – SSH-Host-Pfad
- `containers.name:path` – Docker-Container-Pfad
- `pods.name:path` – Kubernetes-Pod-Pfad

## Optionen {#options}

### Häufige Optionen {#common-options}

- `-o, --output <format>` – Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` – Pfad zur Konfigurationsdatei

### Allgemeine Optionen {#general-options}

- `-p, --profile <profile>` – Zu verwendendes Konfigurationsprofil
- `-i, --interactive` – Interaktiver Modus zur Auswahl von Dateien und Optionen
- `-r, --recursive` – Verzeichnisse rekursiv kopieren
- `--preserve` – Dateiattribute beibehalten (Zeitstempel, Berechtigungen)
- `-f, --force` – Überschreiben vorhandener Dateien erzwingen
- `--parallel` – Mehrere Dateien parallel kopieren
- `--max-concurrent <n>` – Maximale gleichzeitige Kopiervorgänge (Standard: 4)
- `-v, --verbose` – Ausführliche Ausgabe aktivieren
- `-q, --quiet` – Ausgabe unterdrücken
- `--dry-run` – Vorschau der Kopiervorgänge ohne Ausführung

## Beispiele {#examples}

### Einfaches Kopieren von Dateien {#basic-file-copy}

Eine einzelne Datei von lokal auf ein entferntes System kopieren:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Kopieren von Verzeichnissen {#directory-copy}

Ganze Verzeichnisse mit der Option `-r` kopieren:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Mehrere Ziele {#multiple-targets}

Von oder zu mehreren Zielen mithilfe von Platzhaltern kopieren:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Zielübergreifendes Kopieren {#cross-target-copy}

Direkt zwischen verschiedenen Zieltypen kopieren:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Erweiterte Verwendung {#advanced-usage}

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

## Muster und Platzhalter {#patterns-and-wildcards}

Der Befehl `copy` unterstützt verschiedene Mustervergleiche:

- `*` – Passt auf beliebige Zeichen
- `?` – Passt auf ein einzelnes Zeichen
- `{a,b,c}` – Klammerexpansion
- `**` – Rekursive Übereinstimmung (bei Verwendung in Pfaden)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Zielauflösung {#target-resolution}

Ziele werden aus Ihrer `.xec/config.yaml` aufgelöst:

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

## Leistungshinweise {#performance-considerations}

- Verwenden Sie `--parallel` für Vorgänge mit mehreren Dateien
- Passen Sie `--max-concurrent` an die Netzwerkkapazität an
- Große Dateien werden gestreamt und nicht vollständig in den Arbeitsspeicher geladen
- Bei längeren Vorgängen wird eine Fortschrittsanzeige dargestellt

## Fehlerbehandlung {#error-handling}

Der Befehl behandelt häufige Fehler zuverlässig:

- Quelldatei nicht gefunden
- Berechtigung am Ziel verweigert
- Netzwerkverbindungsprobleme
- Ziel nicht erreichbar
- Probleme mit dem Speicherplatz

Verwenden Sie `-v, --verbose` für detaillierte Fehlerinformationen.

## Sicherheitshinweise {#security-notes}

- SSH-Schlüsselauthentifizierung gegenüber Passwörtern bevorzugt
- Dateiberechtigungen werden mit `--preserve` beibehalten
- Temporäre Dateien werden bei Fehlern bereinigt
- Sensible Daten werden im ausführlichen Modus nicht protokolliert

## Verwandte Befehle {#related-commands}

- [on](on.md) – Befehle auf SSH-Hosts ausführen
- [in](in.md) – Befehle in Containern/Pods ausführen
- [watch](watch.md) – Dateien auf Änderungen überwachen

## Konfiguration {#configuration}

Standardwerte für den Befehl können in `.xec/config.yaml` festgelegt werden:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Exit-Codes {#exit-codes}

- `0` – Erfolg
- `1` – Allgemeiner Fehler
- `2` – Ungültige Argumente
- `3` – Quelle nicht gefunden
- `4` – Zielfehler
- `5` – Netzwerkfehler
