---
title: "forward"
description: "Ports von entfernten Zielen an den lokalen Rechner weiterleiten"
slug: "/de/docs/commands/built-in/forward"
locale: "de"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Ports zwischen dem lokalen System und entfernten Zielen (SSH-Hosts, Docker-Container, Kubernetes-Pods) weiterleiten.

## Syntax {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Beschreibung {#description}

Der Befehl `forward` richtet Portweiterleitungs-Tunnel zwischen Ihrem lokalen Rechner und entfernten Zielen ein. Er unterstützt SSH-Portweiterleitung, Docker-Container-Portzuordnung und Kubernetes-Pod-Portweiterleitung.

## Argumente {#arguments}

- `<target>` - Ziel, von dem weitergeleitet werden soll (SSH-Host, Docker-Container oder Kubernetes-Pod)
- `<port-mapping>` - Spezifikation der Port-Zuordnung (siehe Format der Port-Zuordnung unten)

### Format der Port-Zuordnung {#port-mapping-format}

Port-Zuordnungen können wie folgt angegeben werden:
- `PORT` - Gleiche Portnummer weiterleiten (local:PORT → remote:PORT)
- `LOCAL:REMOTE` - Lokalen Port auf einen anderen entfernten Port weiterleiten
- `0:REMOTE` - Verfügbaren lokalen Port automatisch auswählen
- `PORT1,PORT2` - Mehrere Ports weiterleiten (kommagetrennt)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Mehrere benutzerdefinierte Zuordnungen

## Optionen {#options}

### Gemeinsame Optionen {#common-options}

- `-o, --output <format>` - Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` - Pfad zur Konfigurationsdatei

### Allgemeine Optionen {#general-options}

- `-p, --profile <profile>` - Zu verwendendes Konfigurationsprofil
- `-i, --interactive` - Interaktiver Modus zum Einrichten der Portweiterleitung
- `-b, --bind <address>` - Lokale Bind-Adresse (Standard: 127.0.0.1)
- `-r, --reverse` - Umgekehrte Portweiterleitung (entfernt nach lokal) – nur für SSH-Ziele
- `--background` - Portweiterleitung im Hintergrund ausführen
- `-v, --verbose` - Ausführliche Ausgabe aktivieren
- `-q, --quiet` - Ausgabe unterdrücken
- `--dry-run` - Vorschau der Portweiterleitung anzeigen, ohne sie einzurichten

## Beispiele {#examples}

### Grundlegende Portweiterleitung {#basic-port-forwarding}

Gängige Dienst-Ports weiterleiten:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Benutzerdefinierte Port-Zuordnung {#custom-port-mapping}

Auf andere lokale Ports abbilden:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Automatische Portauswahl {#auto-port-selection}

Xec verfügbare lokale Ports auswählen lassen:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Unterschiedliche Bind-Adressen {#different-bind-addresses}

Lokale Bind-Adresse steuern:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Hintergrundmodus {#background-mode}

Portweiterleitung im Hintergrund ausführen:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Interaktiver Modus {#interactive-mode}

Interaktive Eingabeaufforderungen für die Konfiguration verwenden:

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

## Zieltypen {#target-types}

### SSH-Hosts {#ssh-hosts}

Ports über SSH-Tunnel weiterleiten:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker-Container {#docker-containers}

Ports von Docker-Containern weiterleiten:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes-Pods {#kubernetes-pods}

Ports von Kubernetes-Pods weiterleiten:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Erweiterte Nutzung {#advanced-usage}

### Gleichzeitige Weiterleitung mehrerer Ports {#multiple-port-forwarding}

Mehrere Ports gleichzeitig weiterleiten:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Tunnelketten {#tunnel-chains}

Komplexe Weiterleitungsszenarien erstellen:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Service Discovery {#service-discovery}

Mit Service-Discovery-Mustern verwenden:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Konfiguration {#configuration}

Standardoptionen für `forward` in `.xec/config.yaml` festlegen:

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

## Netzwerksicherheit {#network-security}

### Sicherheit der Bind-Adresse {#bind-address-security}

- `127.0.0.1` (Standard) - Nur lokaler Zugriff
- `0.0.0.0` - Im Netzwerk erreichbar (mit Vorsicht verwenden)
- Spezifische IP - An eine bestimmte Netzwerkschnittstelle binden

### Firewall-Hinweise {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

**Port bereits belegt:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Berechtigung verweigert (Ports < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Verbindung abgelehnt:**
- Überprüfen, ob der Zieldienst läuft
- Firewall-Regeln prüfen
- Zielkonfiguration bestätigen

### Debugging {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Bereinigung {#cleanup}

Portweiterleitungen werden automatisch bereinigt, wenn:
- der Prozess beendet wird (Strg+C)
- die Terminalsitzung endet
- das System heruntergefahren wird

Für Hintergrund-Weiterleitungen:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Hinweise zur Performance {#performance-considerations}

- SSH-Weiterleitung verursacht zusätzlichen Verschlüsselungs-Overhead
- Docker-Weiterleitung nutzt `socat` für hohe Effizienz
- Kubernetes-Weiterleitung nutzt natives `kubectl`
- Mehrere Ports teilen sich nach Möglichkeit denselben Tunnel

## Einschränkungen {#limitations}

- Umgekehrte Weiterleitung (`-r`) ist nur für SSH-Ziele verfügbar
- UDP-Weiterleitung wird nicht unterstützt
- Dynamische Portweiterleitung (SOCKS) ist nicht verfügbar
- Maximal 65535 Ports pro Ziel

## Verwandte Befehle {#related-commands}

- [on](on.md) - Befehle auf SSH-Hosts ausführen
- [in](in.md) - Befehle in Containern/Pods ausführen
- [copy](copy.md) - Dateien zu/von Zielen übertragen

## Exit-Codes {#exit-codes}

- `0` - Erfolg, Weiterleitung eingerichtet
- `1` - Allgemeiner Fehler
- `2` - Ungültige Argumente
- `3` - Ziel nicht gefunden
- `4` - Port-Bindung fehlgeschlagen
- `5` - Netzwerkfehler
