---
title: "secrets"
description: "Geheimnisse sicher über die CLI verwalten"
slug: "/de/docs/commands/built-in/secrets"
locale: "de"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Geheimnisse und sensible Konfigurationsdaten sicher verwalten.

## Syntax {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Beschreibung {#description}

Der Befehl `secrets` bietet eine sichere Speicherung und Verwaltung sensibler Daten wie Passwörter, API-Schlüssel, Tokens und Zertifikate. Geheimnisse werden im Ruhezustand verschlüsselt und können in Konfigurationsdateien sowie Skripten referenziert werden.

## Unterbefehle {#subcommands}

### set {#set}

Setzt einen Geheimniswert. In einem Terminal wird der Wert über eine maskierte Eingabeaufforderung abgefragt; wenn stdin über eine Pipe übergeben wird, wird die gepipte Eingabe als Wert übernommen (abzüglich eines abschließenden Zeilenumbruchs).

```bash
xec secrets set <key> [options]
```

**Optionen:**
- `--value <value>` – Geheimniswert. Sichtbar in der Prozessliste, während der Befehl läuft – bevorzugen Sie die Eingabeaufforderung oder stdin.

**Beispiele:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Ruft einen Geheimniswert ab.

```bash
xec secrets get <key>
```

**Beispiele:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Listet alle Geheimnisschlüssel auf (Werte werden niemals angezeigt).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` liefert `{ "secrets": [...], "total": n }` und funktioniert sowohl beim Unterbefehl als auch bei der Befehlsgruppe — `secrets list -o json` und `secrets -o json list` sind dieselbe Anfrage. (Bis 0.10.2 fehlten hier sämtliche Standard-Flags: Dieser Befehl verwendete einen eigenen Parser und antwortete auf `-o` mit „unknown option“.)

**Beispiele:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Löscht ein Geheimnis.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Optionen:**
- `-f, --force` – Bestätigungsabfrage überspringen

**Beispiele:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Erzeugt ein zufälliges Geheimnis.

```bash
xec secrets generate <key> [options]
```

**Optionen:**
- `-l, --length <length>` – Länge des Geheimnisses (Standard: 32)
- `-f, --force` – Vorhandenes Geheimnis ohne Bestätigung überschreiben

**Beispiele:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Exportiert Geheimnisse (WARNUNG: gibt Klartext aus).

```bash
xec secrets export [options]
```

**Optionen:**
- `-f, --format <format>` – Ausgabeformat: json, env (Standard: json)
- `--force` – Bestätigungswarnung überspringen

**Beispiele:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importiert Geheimnisse aus einer Datei oder von stdin.

```bash
xec secrets import [options]
```

**Optionen:**
- `-f, --file <file>` – Eingabedatei (verwendet stdin, wenn nicht angegeben)
- `--format <format>` – Eingabeformat: json, env (Standard: json)

**Beispiele:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Interaktiver Modus {#interactive-mode}

Wird der Befehl `secrets` ohne Argumente aufgerufen, wechselt er in den interaktiven Modus:

```bash
xec secrets
```

Der interaktive Modus bietet eine menügeführte Oberfläche für alle Geheimnisoperationen mit erweiterten Sicherheitsabfragen und Validierung. Er erfordert ein Terminal; in einer Pipe oder CI bricht er mit einem Fehler ab, der die stattdessen zu verwendenden Unterbefehle nennt.

## Nicht-interaktive Verwendung {#non-interactive-use}

Wenn stdout kein Terminal ist (eine Pipe, CI, `NO_COLOR`), besteht die Ausgabe ausschließlich aus einfachen Zeilen — ohne Spinner, Rahmen oder Farben —, sodass Befehlsersetzungen saubere Werte erfassen:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Statusmeldungen gehen an stderr. Alles, was eine Eingabeaufforderung auslösen würde — Bestätigungen bei `delete` und `export`, sowie `generate` über einen bestehenden Schlüssel — wird ohne `--force` abgelehnt, statt zu blockieren.

## Speicherung von Geheimnissen {#secret-storage}

### Verschlüsselung {#encryption}

Geheimnisse werden mit branchenüblicher Verschlüsselung gesichert:

- **Algorithmus**: AES-256-GCM
- **Schlüsselableitung**: scrypt, das speicherintensiv ist und daher GPU-Angriffen widersteht, gegen die PBKDF2 anfällig ist
- **Salt**: Eindeutig pro Geheimnis
- **IV**: Eindeutig pro Geheimnis

### Speicherort {#storage-location}

Geheimnisse gehören zu dem Projekt, aus dem sie verwendet werden. Der Speicher befindet sich neben der Konfiguration:

:::filetree{title="<projekt>/.xec/secrets/"}
- `.gitignore` — Wird bei der ersten Verwendung geschrieben; schließt das gesamte Verzeichnis aus
- `.index.json` — Welche Schlüssel existieren, nicht deren Werte
- `<sha256>.secret` — Ein verschlüsselter Datensatz pro Schlüssel, Modus 0600
:::
Die `.gitignore`-Datei befindet sich bewusst innerhalb des Speichers. Geheimnisse liegen im Arbeitsbaum, nur ein `git add -A` von der Veröffentlichung entfernt, und Zugangsdaten in einer Repository-Historie werden durch nachträgliches Löschen der Datei nicht entfernt — daher schließt sich der Speicher selbst aus, anstatt sich darauf zu verlassen, dass vor dem ersten Commit daran gedacht wird. Wenn Sie diese Datei bearbeiten, bleibt Ihre Version erhalten.

Ein Speicher unter `~/.xec/secrets/` aus einer früheren Version wird weder gelesen noch verschoben. `xec secrets` weist einmalig darauf hin und nennt den Befehl zum Kopieren der gewünschten Einträge:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Provider-Unterstützung {#provider-support}

Drei Provider sind implementiert:

- **local** (Standard): verschlüsselte Dateien, wie oben beschrieben
- **env**: liest aus der Prozessumgebung; nützlich in CI, wo die Plattform die Geheimnisse bereits verwaltet
- **git**: verschlüsselte Datensätze, die zusammen mit dem Code eingecheckt werden, für Teams, die sie auf diesem Weg teilen

`vault`, `1password`, `aws-secrets` und `dotenv` sind erkannte Namen, aber nicht implementiert. Die Konfiguration eines dieser Namen führt zu einem Fehler statt zu einem stillschweigenden Fallback auf `local` — ein Fallback würde Ihnen vorgaukeln, Ihre Werte lägen an einem Ort, an dem sie nicht liegen.

## Verwendung von Geheimnissen {#using-secrets}

### Auf der Befehlszeile {#on-the-command-line}

`secret://name` in `--env` liest den Wert hier aus und übergibt ihn über die Umgebung des entfernten Prozesses:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Wird er wörtlich geschrieben — `-e PGPASSWORD=hunter2` —, landet der Wert in Ihrer Shell-Historie, in jedem Protokoll, das den Aufruf ausgibt, und in `ps` auf der Gegenseite. Eine Referenz wird niemals Teil einer Befehlszeile: SSH, Docker und kubectl übertragen die Umgebung jeweils außerhalb des Befehls-Kanals (Out-of-Band).

Der Wert wird vor der Übertragung außerdem beim Maskierer registriert, sodass er in Befehls-Echos, gestreamter Ausgabe, Ereignissen und Fehlermeldungen geschwärzt wird, selbst wenn der Befehl ihn ausgibt:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Eine Referenz auf einen Schlüssel, den kein Speicher enthält, schlägt fehl, bevor überhaupt etwas ausgeführt wird, und nennt den betreffenden Schlüssel.

## Geheimnisse in der Konfiguration verwenden {#using-secrets-in-configuration}

### Variableninterpolation {#variable-interpolation}

Referenzieren Sie Geheimnisse in Konfigurationsdateien:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Task-Parameter {#task-parameters}

Verwenden Sie Geheimnisse in Task-Definitionen:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Zugriff in Skripten {#script-access}

Greifen Sie in Skripten auf Geheimnisse zu:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Validierung von Geheimnissen {#secret-validation}

### Schlüsselformat {#key-format}

Geheimnisschlüssel müssen bestimmten Regeln folgen:

- Beginnen mit einem Buchstaben (A-Z, a-z)
- Enthalten nur Buchstaben, Ziffern, Bindestriche, Punkte und Unterstriche
- Beispiele: `API_KEY`, `database.password`, `jwt-secret`

### Wertbeschränkungen {#value-constraints}

- Minimale Länge: 1 Zeichen
- Maximale Länge: 64 KB
- Unterstützung für Binärdaten (Base64-kodiert)
- UTF-8-Textkodierung

## Exportformate {#export-formats}

### JSON-Format {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Umgebungsformat {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Hinweis: Das Umgebungsformat stellt Schlüsseln `SECRET_` voran und wandelt sie in Großbuchstaben mit Unterstrichen um.

## Importformate {#import-formats}

### JSON-Import {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Umgebungs-Import {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Bewährte Sicherheitspraktiken {#security-best-practices}

### Erstellung von Geheimnissen {#secret-creation}

1. **Verwenden Sie den interaktiven Modus** für die Eingabe von Geheimnissen (vermeidet Einträge in der Shell-Historie)
2. **Erzeugen Sie zufällige Geheimnisse**, wann immer möglich
3. **Verwenden Sie aussagekräftige Namen**, die den Zweck erkennen lassen
4. **Rotieren Sie Geheimnisse regelmäßig**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Verwendung von Geheimnissen {#secret-usage}

1. **Protokollieren Sie niemals Geheimniswerte**
2. **Verwenden Sie Umgebungsvariablen** in Prozessen
3. **Begrenzen Sie den Geltungsbereich** von Geheimnissen auf die benötigten Komponenten
4. **Prüfen Sie den Zugriff auf Geheimnisse** (Audit)

### Speichersicherheit {#storage-security}

1. **Regelmäßige Sicherungen** des verschlüsselten Geheimnisspeichers
2. **Sichere Speicherung der Backups**
3. **Schlüsselrotation** für langlebige Geheimnisse
4. **Zugriffsüberwachung**

## Sicherung und Wiederherstellung {#backup-and-recovery}

### Manuelle Sicherung {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Wiederherstellung {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migration zwischen Systemen {#migration-between-systems}

### Export aus der Quelle {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Import in das Ziel {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

**„Permission denied“-Fehler:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**„Secret not found“-Fehler:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**„Decryption failed“-Fehler:**
- Weist auf einen beschädigten Geheimnisspeicher oder einen falschen Verschlüsselungsschlüssel hin
- Stellen Sie das Backup wieder her, falls verfügbar
- Erstellen Sie die Geheimnisse bei Bedarf neu

### Debug-Modus {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Leistungsaspekte {#performance-considerations}

- **Caching**: Geheimnisse werden aus Sicherheitsgründen standardmäßig nicht zwischengespeichert
- **Stapeloperationen**: Import/Export für mehrere Geheimnisse nutzen
- **Netzwerkspeicher**: Netzwerkdateisysteme für die Speicherung von Geheimnissen vermeiden
- **Schlüsselableitung**: Der erste Zugriff kann aufgrund von PBKDF2 langsamer sein

## Verwandte Befehle {#related-commands}

- [config](config.md) – Konfiguration mit Geheimnisreferenzen verwalten
- [run](run.md) – Skripte mit Zugriff auf Geheimnisse ausführen
- [inspect](inspect.md) – Konfiguration inspizieren (Geheimnisse werden maskiert)

## Konfiguration {#configuration}

Das Verhalten von Geheimnissen kann in `.xec/config.yaml` konfiguriert werden:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Exit-Codes {#exit-codes}

- `0` – Erfolg
- `1` – Allgemeiner Fehler
- `2` – Ungültige Argumente
- `3` – Geheimnis nicht gefunden
- `4` – Ver-/Entschlüsselungsfehler
- `5` – Berechtigungsfehler
