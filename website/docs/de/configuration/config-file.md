---
title: "Struktur der Konfigurationsdatei"
description: "Konfigurationsfelder, Quellenpriorität und implementierte Laufzeitgrenzen"
slug: "/de/docs/configuration/config-file"
locale: "de"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Struktur der Konfigurationsdatei {#configuration-file-structure}

Die Projektdatei beschreibt wiederverwendbare Werte, Ausführungsziele und Tasks.
Die Formatversion lautet `version: '1.0'`; sie ist unabhängig von der
installierten Version des Xec-Pakets. `name` und `description` sind optionale
Metadaten.

## Speicherort der Datei {#file-location}

Ausgehend vom Arbeitsverzeichnis bevorzugt die Suche das nächstgelegene
übergeordnete Verzeichnis mit `.xec/config.yaml` oder `.xec/config.yml`, danach
die nächstgelegene `package.json` mit `workspaces` und schließlich das
nächstgelegene `.git`-Wurzelverzeichnis. Als Rückfalloption dient das
Arbeitsverzeichnis selbst.

Innerhalb des gewählten Wurzelverzeichnisses haben `.xec/config.yaml` und
`.xec/config.yml` Vorrang vor den Dateien `xec.yaml` und `xec.yml` auf
Wurzelebene. Weicht das Arbeitsverzeichnis ab, werden dessen `.xec`-Kandidaten
ebenfalls vor den Dateien auf Wurzelebene geprüft. Verwendet wird die zuerst
gefundene Projektdatei; diese Kandidaten werden nicht alle zusammengeführt.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Ein explizites `--config` ersetzt die Projektsuche für einen Befehl, der diese
Option unterstützt. `XEC_CONFIG` fügt stattdessen der gefundenen Konfiguration
eine Datei mit höherer Priorität hinzu. Keine der beiden Optionen entfernt die
globalen, Umgebungs- oder Profilebenen.

## Wurzelstruktur {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Dateiformat {#file-format}

Verwenden Sie UTF-8-YAML und setzen Sie Werte, die Zeichenketten bleiben müssen,
in Anführungszeichen. Eine Einrückung von zwei Leerzeichen hält Mappings gut
lesbar. Vermeiden Sie doppelte Mapping-Schlüssel: Sie können keine getrennten
Konfigurationsebenen darstellen.

## Variablen {#variables-section}

Variablen sind wiederverwendbare Konfigurationsdaten: Zeichenketten, Zahlen,
boolesche Werte, Arrays und verschachtelte Objekte.

### Interpolation {#variable-interpolation}

| Referenz | Bedeutung |
| --- | --- |
| `${vars.app.name}` oder `${app.name}` | Eine Konfigurationsvariable |
| `${env.HOME}` | Eine Prozess-Umgebungsvariable |
| `${env.DEPLOY_ENV:staging}` | Umgebungsvariable mit einem literalen Fallback-Wert |
| `${params.message}` | Ein Task-Parameter, aufgelöst für diesen Aufruf |
| `${secrets.api_key}` oder `${secret:api_key}` | Ein Wert vom ausgewählten Secret-Anbieter |
| `${cmd:git rev-parse --short HEAD}` | Getrimmter stdout eines Shell-Befehls zur Ladezeit |

Das Trennzeichen für den Fallback ist `:`, nicht `:-` wie in Bash. Eine nicht
aufgelöste Referenz schlägt fehl; sie wird nicht stillschweigend durch einen
leeren Wert ersetzt. Benennen Sie keine Konfigurationsvariable `env`, `params`,
`cmd` oder `secret`, da dies reservierte Namensräume sind.

### Befehlsersetzung {#command-substitution}

Eine Befehlsreferenz ist ausführbare Konfiguration. Prüfen und genehmigen Sie
die genaue Datei vor dem Laden über
[Konfigurationsvertrauen](../commands/built-in/config.md#configuration-trust).
Ein fehlschlagender Befehl lässt den Ladevorgang scheitern. Beim Speichern über
`ConfigurationManager` bleibt die ursprüngliche Vorlage erhalten, statt
aufgelöste Secrets oder stdout auf den Datenträger zu schreiben.

Aktuelle Quellen behandeln Parameter, Umgebungsüberschreibungen, Secrets und
Befehls-stdout als terminale Daten; sie werten diese nicht rekursiv als neue
Vorlagen aus. Diese Sicherheitskorrektur ist neuer als die veröffentlichte Version
0.12.0. Bis zum Upgrade dürfen keine nicht vertrauenswürdigen Werte in
interpolierte Shell-Befehlsdefinitionen eingespeist werden.

## Ziele {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Dies sind Deklarationen; dieses Beispiel legt weder Host noch Container oder Pod
an. Verwenden Sie qualifizierte Referenzen wie `hosts.staging`, wenn ein anderes
Ziel denselben Kurznamen haben könnte. Für die SSH-Konfiguration lautet das Feld
`user`; die programmatische Core-API verwendet `username`. Prüfen Sie vor dem
Verbinden den verifizierten Host-Schlüssel.

Legen Sie ein Ausführungszeitlimit in `targets.defaults.timeout` oder im
jeweiligen Task fest. Es gibt keine `timeout`-Einstellung auf Wurzelebene und
kein `XEC_TIMEOUT`. Adapter-spezifische Standardwerte gehören unter
`targets.defaults.ssh`, `.docker` oder `.kubernetes`; die unterstützten Felder
finden Sie in der [Zielreferenz](./targets/overview.md).

## Tasks {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Ein Task verwendet einen Befehl, ein Skript oder eine Schrittliste. Schritte
können Befehle, Skripte oder einen anderen benannten Task ausführen. Eine nicht
unterstützte Funktion darf nicht aus einem beliebigen YAML-Schlüssel abgeleitet
werden: Zeitplanung, Task-Caching, Event-Hooks und automatischer Rollback sind
im Task-Executor der Konfiguration nicht implementiert. Aktuelle Quellen lehnen
diese früher akzeptierten Deklarationen explizit ab.

Standardwerte für Tasks und Schritte, Fan-out, Abbruch und Fehlerrichtlinien sind
im [Task-Leitfaden](./tasks/simple-tasks.md) ausführlich beschrieben. Ein Skript
kann über Ops einen umfangreicheren Workflow umsetzen. Ein
Wiederherstellungsbefehl ist kein Beweis dafür, dass die Wiederherstellung
erfolgreich war; prüfen Sie die Nachbedingung, bevor Sie Erfolg melden.

## Profile {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Ein Profil überschreibt `vars` und `targets`. Wählen Sie eines über
`XEC_PROFILE=staging`, über die Option `profile` der Bibliothek oder über die
deklarierte Option `--profile` eines CLI-Befehls aus. Es ist kein universelles
Root-Flag; `xec run` verwendet `XEC_PROFILE`. Eine separate Datei
`.xec/profiles/staging.yaml` enthält den Profilkörper ohne einen
`profiles:`-Wrapper. Geerbte Profile müssen existieren; halten Sie ihre
Beziehung explizit.

## Befehlsstandards {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Aktuelle Quellen validieren diese gegen denselben Commander-Optionsbaum, der
auch die CLI parst. Verwenden Sie kanonische Befehlsnamen (`copy`, nicht `cp`),
Optionsnamen in CamelCase und echte verschachtelte Unterbefehlsnamen.
Konfigurierte Werte überschreiben Parser-Standardwerte; explizite CLI-Werte,
einschließlich `false`, `0` und einer leeren Zeichenkette, gewinnen. Unbekannte
Schlüssel schlagen fehl, bevor der zugehörige Vorgang startet.

Die Befehle, die diesen Abschnitt auswerten, sind `on`, `in`, `copy`, `forward`,
`watch`, `logs` und `docker`. Aufrufsteuerungen wie `config`, `profile`,
`dryRun` und `output` müssen auf der Befehlszeile gewählt werden. Es gibt
kein Auffangobjekt `commands.defaults`. Diese Prioritäts- und
Validierungskorrekturen sind in npm 0.12.0 nicht enthalten; übergeben Sie bei
dieser Version kritische Optionen explizit und prüfen Sie das tatsächliche
Verhalten.

## Skripte {#scripts-section}

Das bestehende Schema enthält `scripts.env`, `scripts.globals` und
`scripts.sandbox`, aber der Skript-Loader implementiert diese Kontrollen nicht.
`profile.env` speist ebenfalls `scripts.env` und ist keine zuverlässige Methode
zur Prozesskonfiguration. Verwenden Sie keines davon als Sicherheitsgrenze.

Setzen Sie Prozesswerte explizit im Skript oder in einem `env`-Mapping von Task
oder Ziel. Importieren Sie Module explizit. Verwenden Sie zur Isolation einen
echten Container oder eine andere Ausführungsgrenze und verifizieren Sie deren
Einschränkungen.

## Secrets {#secrets-section}

```yaml
secrets:
  provider: env
```

Implementierte Anbieter sind `local`, `env` und `git`. Der Umgebungsanbieter
liest standardmäßig `SECRET_*`-Variablen. Der lokale Anbieter speichert
verschlüsselte Secrets; konfigurieren Sie dessen Speicher über den
[Befehl secrets](../commands/built-in/secrets.md). Deklarierte Namen wie
`vault`, `aws-secrets`, `1password` und `dotenv` haben keine Implementierung und
werden abgelehnt.

Die Anbieterkonfiguration wird vor der allgemeinen Variableninterpolation
ausgewählt; gehen Sie nicht davon aus, dass ein `${...}`-Ausdruck innerhalb der
Anbietereinrichtung bereits aufgelöst wurde. Übergeben Sie dem Anbieter die
konkrete Konfiguration, die seine API benötigt.

## Nicht unterstützte Erweiterungen {#extensions-section}

Die veröffentlichte Version 0.12.0 akzeptierte ein `extensions`-Array, lud aber
nichts daraus. Aktuelle Quellen entfernen dieses Schema und lehnen den Schlüssel
vor der Initialisierung oder Befehlsersetzung ab. Legen Sie einen nativen
Befehl in `.xec/commands/` ab, importieren Sie ein reguläres Paket aus einem
Skript oder deklarieren Sie die Tasks direkt. Es gibt weder ein
Erweiterungsmanifest noch einen Installationslebenszyklus für Erweiterungen.

## Konfigurationspriorität {#configuration-precedence}

| Priorität, niedrig bis hoch | Quelle |
| --- | --- |
| 1 | Eingebaute Ausgangsbasis |
| 2 | Globale Konfiguration |
| 3 | Projektdatei oder explizite `--config`-Datei |
| 4 | Zusätzliche `XEC_CONFIG`-Datei |
| 5 | Pfadbasierte Überschreibungen über `XEC_*` |
| 6 | Aktives Profil |

Beispielsweise schreibt `XEC_VARS_APP_NAME=web` die Zeichenkette `web` nach
`vars.app.name`. Alle Unterstriche trennen Pfadkomponenten; dieser Mechanismus
kann keinen literalen Unterstrich in einem Schlüssel schreiben. Task-Parameter
sind separate Aufrufdaten. Aktuelle Quellen lehnen außerdem ausführbare
Task-/Profildefinitionen ab, die über Umgebungspfade statt über geprüfte
Konfigurationsdateien bereitgestellt werden.

## Validierung {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

Die CLI prüft die Konfiguration und das Schema für native Befehlsstandards. Sie
beweist weder den Remote-Zugriff noch die Korrektheit von Skripten oder den
Zustand eines Deployments. `doctor` nimmt eine explizite Änderung vor: Prüfen
Sie die vorgeschlagenen Änderungen, bevor Sie sie anwenden. Es gibt keine
zugesicherte automatische Migration von einem älteren, erfundenen
Konfigurationsformat.

## Siehe auch {#see-also}

- [Konfigurationsübersicht](./overview.md)
- [Konfigurations-CLI](../commands/built-in/config.md)
- [Variablen](./variables/overview.md)
- [Tasks](./tasks/simple-tasks.md)
- [Ziele](./targets/overview.md)
