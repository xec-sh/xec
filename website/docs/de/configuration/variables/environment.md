---
title: "Umgebungsvariablen"
description: "Konfigurationseingaben, Kindprozess-Umgebungen und Secrets ohne implizite Berechtigungen"
slug: "/de/docs/configuration/variables/environment"
locale: "de"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Umgebungsvariablen {#environment-variables}

Verwenden Sie Umgebungsvariablen für Werte, die von einer Workstation, einem CI-Runner oder einem Service-Manager bereitgestellt werden. Halten Sie Operationsdefinitionen, Target-Auswahl und Validierung in geprüfter Projektkonfiguration. Ein Wert ist keine Berechtigung zum Ausführen eines Befehls.

Drei Umgebungen sind strikt voneinander getrennt: der Prozess, der Xec ausführt, die von Xec aufgelöste Konfiguration und der Kindprozess bzw. das Remote-Target. Das Setzen einer Konfigurationsvariable exportiert diese nicht automatisch an einen Kindprozess oder einen Remote-Host.

:::note Versionsumfang
Die literale Behandlung von Laufzeiteingaben, sichere Task-Interpolation, befehlsfreie Vorschauen und `envMode: 'replace'` beschreiben die Implementierung in 0.13.0.
Gehen Sie bei der veröffentlichten Version Xec 0.12.0 nicht von diesen Garantien aus. Halten Sie in jenem Release nicht vertrauenswürdige Werte aus ausführbarer Konfiguration fern und führen Sie ein Upgrade durch, bevor Sie sich auf diese Grenzen verlassen. Die Beispiele, die lediglich gewöhnliche Umgebungswerte lesen, benötigen keinen Ersetzungsmodus.
:::

## Arten von Umgebungsvariablen {#environment-variable-types}

### Xec-Einstellungen {#1-xec-system-variables}

| Variable | Zweck |
| --- | --- |
| `XEC_CONFIG` | Zusätzliche Konfigurationsdatei, die über die Projektkonfiguration zusammengeführt wird |
| `XEC_PROFILE` | Ausgewähltes Profil, wenn der Aufrufer keines explizit angegeben hat |
| `XEC_HOME_DIR` | Globales Konfigurationsverzeichnis; standardmäßig `~/.xec` |
| `XEC_COMMANDS_PATH` | Zusätzliche Verzeichnisse für Projektbefehle |
| `XEC_DEBUG` | Aktiviert Diagnoseausgaben; für den Normalbetrieb entfernen |
| `NO_COLOR` | Fordert ungefärbte Terminalausgaben an |

Befehlspfade verwenden in der Entwicklungsversion das plattformspezifische Pfadlisten-Trennzeichen: `:` unter POSIX, `;` unter Windows. Xec 0.12.0 teilt diese Einstellung an `:`, was für Windows-Pfade mit Laufwerksbuchstaben ungeeignet ist. Befehlsverzeichnisse enthalten ausführbaren Code; fügen Sie nur vertrauenswürdige Verzeichnisse hinzu. `XEC_NO_INTERACTIVE` wird vom Scaffolding ausgewertet; es ist **keine** universelle Garantie dafür, dass jeder Befehl Rückfragen vermeidet. Verwenden Sie die expliziten nicht-interaktiven Optionen jedes Befehls und das dokumentierte CI-Verhalten.

### Konfigurationsvariablen {#2-configuration-variables}

Verwenden Sie `XEC_VARS_` für Konfigurationsdaten. Jeder Unterstrich wird zu einem Pfadtrennzeichen, und Werte bleiben Zeichenketten:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Dies überschreibt `vars.database.host`, nicht `vars.database_host`. Für einen Schlüssel mit einem Unterstrich deklarieren Sie den Schlüssel im YAML und referenzieren eine gewöhnliche Umgebungsvariable mit `${env.NAME}`. Verwenden Sie keine beliebigen `XEC_`-Namen für Anwendungseinstellungen. Der Loader ordnet präfixierte Namen Konfigurationspfaden zu; nicht unterstützte Pfade können die Validierung fehlschlagen lassen. Die Entwicklungsversion lehnt Versuche ab, `tasks` oder `profiles` über Umgebungsüberschreibungen zu definieren.

### Secrets {#3-secret-variables}

Der Secret-Provider `env` liest standardmäßig `SECRET_`. Beispielsweise liest `${secrets.api-key}` die Variable `SECRET_API_KEY`: Der Schlüssel wird in Großbuchstaben umgewandelt, und Punkte sowie Bindestriche werden zu Unterstrichen. Übergeben Sie den Wert über die Umgebung des Xec-Prozesses, nicht über eine eingecheckte Datei oder ein Befehlszeilenargument. Siehe [Secret-Verwaltung](#secret-management).

### Anwendungsvariablen {#4-user-environment-variables}

Namen wie `APP_API_URL`, `NODE_ENV` und `PATH` gehören zur Anwendung oder zum Host. Xec liest sie über `${env.NAME}` in der Konfiguration oder `process.env.NAME` in einem lokalen Skript. Verwenden Sie ein Anwendungspräfix statt des reservierten Präfixes `XEC_`. Behalten Sie Host-Variablen wie `HOME` und `PATH` bei, sofern die Operation nicht ausdrücklich einen anderen Wert benötigt.

## Umgebungsvariablen verwenden {#using-environment-variables}

### Konfigurationswerte {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Ein nicht gesetzter Wert ohne Standardwert führt zu einem Fehler. Eine leere Zeichenkette ist ein übergebener Wert und aktiviert den Standardwert nicht. Der Interpolator der Entwicklungsversion akzeptiert sowohl `${env.NAME:default}` als auch `${env.NAME:-default}` mit derselben **Unset-only**-Semantik; dies entspricht nicht dem `:-`-Operator der Shell für leere oder nicht gesetzte Werte.

Umgebungswerte, Task-Parameter, Secret-Ergebnisse und Befehlsausgaben bleiben in der Entwicklungsversion literal, selbst wenn ihr Text `${cmd:...}` enthält. Geprüfte Konfigurationsvorlagen können andere Variablen referenzieren; Laufzeitdaten können nicht rekursiv zu ausführbarem Vorlagentext werden. Dies macht eine Konfigurationsdatei nicht zu einer Sandbox: Verfasste `${cmd:...}`-Ausdrücke sind ausführbarer Code und erfordern [Konfigurationsvertrauen](../../commands/built-in/config.md).

### Befehls-Tasks {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Führen Sie `pnpm exec xec run show-mode` aus. Das `env`-Feld des Tasks liefert Werte für den Kindprozess; es ersetzt nicht die lokal vererbte Umgebung. Bei einem mehrstufigen Task überschreiben Schrittwerte die Task-Werte, und explizite Ausführungsoptionen überschreiben beide. Target-Standardwerte werden vor Task- und Ausführungswerten angewendet. Ein Remote-Target erhält seine deklarierten Werte; gehen Sie nicht davon aus, dass Ihre gesamte lokale Umgebung weitergeleitet wird.

Überlassen Sie Xec das Escaping für interpolierte Befehlsargumente. In der Entwicklungsversion ist `${params.name}` reine Datenübergabe, auch innerhalb gewöhnlicher POSIX-/PowerShell-Anführungszeichen. Referenzen nach Shell-Escapes, in Kommentaren oder in mehrdeutigen verschachtelten Shell-Programmen werden abgelehnt; Argument-Arrays dürfen nicht innerhalb von Anführungszeichen stehen. Bevorzugen Sie nach Möglichkeit eine unquotierte Interpolation und explizites `argv`. Konstruieren Sie keine Shell-Befehlstexte aus nicht vertrauenswürdigen Zeichenketten.

### Skripte {#in-scripts}

Das `script`-Feld eines Tasks ist ein Dateipfad, kein Inline-JavaScript-Block. Dieses Skript prüft das Vorhandensein, ohne Zugangsdaten auszugeben:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Führen Sie `pnpm exec xec run ./verify-environment.ts` aus. Skripte werden lokal im Xec-Prozess ausgeführt. Standard-Umgebungsvariablen von Tasks und Targets gelten für ihre `$target`-Befehls-Engine; sie schreiben nicht `process.env` um, verlagern das Skript nicht auf einen Remote-Rechner und isolieren seine Importe nicht. Verwenden Sie einen Befehls-Task für einen eigenständigen Kindprozess.

## Rangfolge von Umgebungsvariablen {#environment-variable-precedence}

Konfigurationsquellen werden von der niedrigsten zur höchsten Priorität zusammengeführt:

1. Eingebaute Standardwerte.
2. Globale Konfiguration in `XEC_HOME_DIR` (normalerweise `~/.xec`).
3. Projektkonfiguration.
4. Die über `XEC_CONFIG` ausgewählte Datei.
5. Präfixierte Umgebungsüberschreibungen wie `XEC_VARS_PORT`.
6. Die Variablen- und Target-Überschreibungen des aktiven Profils.

Profilwerte können daher `XEC_VARS_PORT` überschreiben. Dies ist die Konfigurationsrangfolge, getrennt vom Zusammenführen der Kindprozess-Umgebung. Prüfen Sie das Ergebnis für nicht-geheime Werte mit `pnpm exec xec config get vars.port`; geben Sie keine aufgelöste Konfiguration mit Zugangsdaten in CI-Logs aus.

## Umgebungsvariablen setzen {#setting-environment-variables}

### Aktueller Aufruf oder Shell {#shell-export}

Stellen Sie in POSIX-Shells die Variable einem einzelnen Aufruf voran:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

Setzen Sie in PowerShell die Prozessumgebung, bevor Sie denselben Befehl aufrufen:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Diese Beispiele setzen den oben gezeigten Task `show-mode` voraus. Sie legen keine dauerhafte Host-Einstellung fest und stellen keine Anwendung bereit.

### `.env`-Dateien {#env-files}

Xec lädt `.env`-Dateien nicht automatisch, und `dotenv` ist kein implementierter Secret-Provider. Nutzen Sie die Umgebungsinjektion Ihres CI-/Service-Managers oder einen expliziten, vertrauenswürdigen Loader für Umgebungsdateien, bevor Sie Xec starten. `source` in der Shell führt eine Datei als Code aus und ist kein sicherer Dotenv-Parser. Vermeiden Sie `export $(cat .env | xargs)`, da dabei Anführungszeichen verloren gehen und Werte offengelegt werden können. Halten Sie echte `.env`-Dateien außerhalb der Versionskontrolle; eine `.env.example` sollte nur Namen und harmlose Standardwerte enthalten.

### CI-Jobs {#cicd-systems}

Stellen Sie Secrets über die geschützte Umgebung des CI-Systems bereit, beschränkt auf den Schritt, der sie benötigt. Installieren Sie gepinnte Projektabhängigkeiten vor `pnpm exec xec run <task>`. Prüfen Sie, welche Workflow-Revisionen und nicht vertrauenswürdigen Beiträge auf diese Werte zugreifen können. Xec konfiguriert keine CI-Berechtigungen, stellt keine Secrets bereit und macht ein wiederholtes Deployment nicht allein dadurch sicher, dass es ein Task ist.

### GitHub Actions {#github-actions}

Setzen Sie nicht-geheime Eingaben in der `env`-Zuordnung des Jobs oder Schritts und injizieren Sie Zugangsdaten aus dem Repository- oder Environment-Secret-Store. Beschränken Sie Deployment-Umgebungen und Berechtigungen unabhängig von Xec. Ein Checkout, die Installation von Abhängigkeiten und ein expliziter `run`-Schritt sind erforderlich; ein `env`-Block allein ist noch kein Workflow.

### GitLab CI {#gitlab-ci}

Verwenden Sie geschützte CI-Variablen, die auf die vorgesehene Umgebung und den jeweiligen Job beschränkt sind. Das Maskieren von Logs verhindert nicht, dass ein Job seine Umgebung ausliest; prüfen Sie Code und Runner-Vertrauen des Jobs, bevor Sie Zugangsdaten bereitstellen.

### Jenkins {#jenkins}

Binden Sie Zugangsdaten innerhalb der entsprechenden Pipeline-Stage ein. Rufen Sie dort denselben gepinnten Xec-Projektbefehl auf; schreiben Sie keine Zugangsdaten in Shell-Befehlszeichenketten und speichern Sie sie nicht in generierter Projektkonfiguration.

## Profilauswahl über die Umgebung {#profile-selection-via-environment}

### Sitzungsstandard {#default-profile}

`XEC_PROFILE` wählt ein deklariertes Profil für Befehle aus, die Projektkonfiguration laden. Es wirkt sich nicht auf ein unabhängiges Skript aus, nur weil es gesetzt ist. Verwenden Sie eine explizite Umgebung oder einen geprüften CI-Job, statt ein Produktivprofil aus dem Benutzernamen, dem Branch-Namen oder dem Vorhandensein von `CI` abzuleiten.

### Einzelner Aufruf {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Dies setzt voraus, dass ein Profil `staging` existiert. Ein explizit von einem API-Aufrufer übergebenes Profil hat Vorrang vor `XEC_PROFILE`. Siehe [Profile](../profiles/overview.md) für Deklarationen und Vererbung.

### Explizite Auswahl in der Automatisierung {#dynamic-profile-selection}

Ein CI-Job kann ein geprüftes Profil aus seiner deklarierten Umgebungseingabe auswählen. Validieren Sie diese Auswahl vor dem Aufruf von Xec und lehnen Sie unbekannte Werte ab; verwenden Sie die Produktivumgebung niemals als Fallback für einen unbekannten Branch oder Benutzer.

## Secret-Verwaltung {#secret-management}

### Umgebungs-Provider {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Stellen Sie `SECRET_API_KEY` bereit, bevor diese Konfiguration geladen wird. Ein leerer Provider-Wert wird als fehlend behandelt; verwenden Sie kein leeres Secret als Sentinel-Wert. Die implementierten Provider sind `local`, `env` und `git`; Vault, AWS Secrets Manager, 1Password und dotenv sind nicht implementiert. Die Secret-Suche verfügt außerdem über einen `SECRET_`-Umgebungs-Fallback; ein benutzerdefiniertes Provider-Präfix ist keine Isolationsgrenze.

Schreibvorgänge des Providers in `env` ändern nur den aktuellen Prozess. Sie bleiben nicht über Aufrufe hinweg erhalten und aktualisieren keinen CI-Secret-Store. Legen Sie Secrets nicht in `vars` ab, es sei denn, ein Consumer benötigt diesen aufgelösten Wert, und geben Sie niemals das gesamte Ergebnis aus.

## Umgebungsvariablen debuggen {#debugging-environment-variables}

### Nicht-geheime Eingabe nachverfolgen {#trace-variable-resolution}

Verfolgen Sie die benannte Eingabe über ihre Host-Umgebung, Konfigurationsreferenz und `env`-Zuweisung des Kindprozesses. Prüfen Sie das Vorhandensein an jeder Grenze, statt sämtliche Umgebungs- oder Konfigurationswerte auszugeben. Die [Rangfolgenliste](#environment-variable-precedence) erklärt, welches verfasste Profil den Wert überschreiben kann.

### Überschreibung testen {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Verwenden Sie einen harmlosen Wert und das für das Projekt vorgesehene Profil. Dies überprüft die Auflösung, nicht jedoch, ob die Anwendung diesen Port akzeptiert oder ein Remote-Prozess ihn erhalten hat.

## Häufige Muster {#common-patterns}

### Entwicklung {#development-environment}

Halten Sie lokale API-Adressen und Modi in einem Entwicklungsprofil oder nicht-geheimen Standardwerten. Fordern Sie Zugangsdaten explizit an. Vermeiden Sie ein pauschales `DEBUG=*` in Beispielen, die in gemeinsam genutzte Umgebungen kopiert werden könnten.

### Produktion {#production-environment}

Lassen Sie den Service-Manager oder die geschützte CI-Umgebung Laufzeit-Secrets bereitstellen. Wählen Sie das Deployment-Target und das Profil explizit aus. Speichern Sie keine aufgelöste Konfiguration mit Zugangsdaten als wiederverwendbares Release-Artefakt.

### Docker {#docker-environment}

Deklarieren Sie die Container-Umgebung über das Docker-Target oder die zugehörige Deployment-Konfiguration. Backen Sie keine Secrets in `ENV`-Anweisungen von Dockerfiles oder Image-Layer ein. Das lokale `process.env` ist nicht die Umgebung des Containers.

### Kubernetes {#kubernetes-environment}

Verwenden Sie die geprüften Umgebungs-/Secret-Referenzen der Workload und die Zugriffskontrollen von Kubernetes. Das Übergeben von Werten an einen `kubectl exec`-Befehl aktualisiert kein Deployment und rotiert keine Pods. Xec stellt diese Lebenszykluseffekte nicht implizit bereit.

## Sicherheits-Best-Practices {#security-best-practices}

### Zugangsdaten aus dem Quellcode heraushalten {#1-never-commit-secrets}

Halten Sie Zugangsdaten, echte Umgebungsdateien und aufgelöste Konfigurationen aus Git fern. Das nachträgliche Ignorieren einer Datei nach einem Commit entfernt nicht ihre Historie; rotieren Sie offengelegte Zugangsdaten über deren Eigentümer. Verwenden Sie [Secret-Provider](#secret-management), um Daten bereitzustellen, ohne sie in Befehlstext einzubetten.

### Den Secret-Eigentümer wählen {#2-use-secret-management}

Verwenden Sie den Provider, dem die Zugangsdaten gehören, mit einem auf die Operation begrenzten Zugriff. Eine Umgebungsvariable ist ein Transportmittel für einen Wert, kein verschlüsselter Speicher und kein persistenter Secret-Management-Dienst.

### Vor Auswirkungen validieren {#3-validate-required-variables}

Prüfen Sie erforderliche Namen, Wertformate und das ausgewählte Target, bevor Sie eine Änderung starten. Eine Task-Abhängigkeit oder eine explizite Skriptprüfung kann diese Validierung übernehmen; es gibt keinen `hooks.before`-Task-Vertrag. Ein Dry-Run ist eine Vorschau, keine Erlaubnis zum Überspringen der Validierung und kein Nachweis dafür, dass ein Deployment gelingen wird.

### Ausgabe begrenzen {#4-sanitize-output}

Melden Sie fehlende Variablennamen, nicht deren Werte. Diagnose-Schwärzung ist ein Sicherheitsnetz, keine Garantie, dass jedes anwendungsspezifische Secret erkannt wird. Rohe API-`stdout`/`stderr`-Ausgaben stehen dem Aufrufer absichtlich zur Verfügung; bereinigen Sie das, was Sie in Logs oder Berichten veröffentlichen.

### Eingaben für Kindprozesse begrenzen {#5-use-minimal-exposure}

Eine `env`-Zuordnung wird normalerweise mit vererbten lokalen Variablen **zusammengeführt**. Sie ist keine Allowlist. Die Entwicklungsversion von Core unterstützt explizites lokales `envMode: 'replace'`, das auch von Pipeline- und Release-Operationen weitergereicht wird. Dieser Modus übergibt ausschließlich die angegebene Zuordnung, einschließlich eines expliziten `PATH`, falls erforderlich; eine ausgelassene Zuordnung bedeutet eine leere Umgebung. Remote-Adapter lehnen den Ersetzungsmodus vor der Ausführung ab. Siehe [Pipeline-Umgebungen](../../ops/pipeline.md) und [Release-Eingaben](../../ops/release.md).

Der Ersetzungsmodus begrenzt Prozesseingaben; er schottet weder Dateisystem, Netzwerk noch Kernel-Zugriff ab. Das YAML-`env` von Tasks aktiviert ihn nicht. Wählen Sie für die Operation die passende Ausführungs-API und eine Prozess-/Container-Identität mit minimalen Rechten.

## Fehlerbehebung {#troubleshooting}

### Fehlende Werte {#variable-not-found}

Prüfen Sie das Vorhandensein, ohne einen Wert preiszugeben:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Wenn das Laden der Konfiguration fehlschlägt, überprüfen Sie, ob die Variable in den Xec-Prozess exportiert wurde und die Groß-/Kleinschreibung übereinstimmt. Ein Wert in einer übergeordneten Shell-Datei oder einem Remote-Dienst ist lokal nicht automatisch verfügbar. Prüfen Sie nur bekannte, nicht-geheime Konfigurationsschlüssel.

### Unerwartete Rangfolge {#variable-not-overriding}

Überprüfen Sie das aktive Profil und die oben aufgeführte Reihenfolge der Konfigurationsquellen. `XEC_VARS_APP_NAME` bedeutet `vars.app.name`, nicht `vars.app_name`. Umgebungsüberschreibungen sind Zeichenketten; validieren bzw. konvertieren Sie numerische oder boolesche Anwendungseingaben an der jeweils zuständigen Grenze. Entfernen Sie `XEC_DEBUG` nach der Diagnose wieder und prüfen Sie jedes Debug-Log vor der Weitergabe.

### Sonderzeichen {#special-characters}

Maskieren Sie Werte entsprechend der Host-Shell, bevor Xec startet. Beispielsweise erhalten einfache POSIX-Anführungszeichen `$`, Backticks und Leerzeichen wörtlich:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Die Xec-Interpolation und das Shell-Parsing sind zwei getrennte Phasen. Vermeiden Sie ein zweites Shell-Parsing von Laufzeitdaten; verwenden Sie Template-Argumente oder explizites `argv` über Core.

## Plattformspezifische Hinweise {#platform-specific-notes}

### Linux und macOS {#linuxmacos}

Exporte wirken sich auf die aktuelle Shell und ihre Nachfolgeprozesse aus. Ein Service-Manager kann eine andere Umgebung als eine interaktive Shell verwenden. Gehen Sie nicht davon aus, dass das Bearbeiten einer Shell-Startdatei einen bereits laufenden Dienst aktualisiert.

### Windows {#windows}

PowerShell `$env:NAME` und CMD `set NAME=value` wirken sich auf den aktuellen Prozessbaum aus. Dauerhafte Benutzer-/Rechnereinstellungen betreffen zukünftige Prozesse, nicht eine laufende Xec-Instanz. Verwenden Sie `;` für Befehlsverzeichnislisten mit der Entwicklungs-CLI.

### WSL {#wsl}

Windows- und WSL-Prozesse verwenden unterschiedliche Umgebungs- und Pfadkonventionen. Leiten Sie nur die benannten Werte weiter, die Sie benötigen; teilen Sie keine vollständige Umgebung mit Secrets und mischen Sie keine Windows-Befehlspfade mit Linux-Pfaden.

## Wartbare Konfiguration {#best-practices}

### Erforderliche Namen dokumentieren {#1-document-required-variables}

Dokumentieren Sie für jede Eingabe ihren Eigentümer, das erwartete Format, ob sie erforderlich ist und ob sie in Logs erscheinen darf. Eine Liste in einer README ist Dokumentation, keine ausführbare Validierung; der Task oder die Anwendung muss die Prüfung selbst durchführen.

### Harmlose Beispiele bereitstellen {#2-provide-example-configuration}

Eine `.env.example` kann nicht-geheime lokale Standardwerte und leere Platzhalter für erforderliche Zugangsdaten auflisten. Erklären Sie, wie die gewählte Laufzeitumgebung sie lädt; Xec lädt Dateien nicht implizit, nur weil sie diesen Namen tragen.

### Namensräume sauber halten {#4-use-consistent-naming}

Reservieren Sie `XEC_` für Xec-Einstellungen und -Überschreibungen. Verwenden Sie ein stabiles Anwendungspräfix für gewöhnliche Werte und das konfigurierte Secret-Provider-Präfix für Zugangsdaten.

### Konfiguration bewusst gruppieren {#5-group-related-variables}

Verwenden Sie verschachtelte `vars`-Objekte für zusammengehörige Einstellungen und validieren Sie sie gemeinsam. Denken Sie daran, dass `XEC_VARS_DATABASE_HOST` einen verschachtelten Pfad adressiert; Unterstriche sind in dieser Überschreibungssyntax Trennzeichen, keine literalen Zeichen.

## Siehe auch {#see-also}

- [Variablen](./overview.md): Referenzen und Interpolation.
- [Profile](../profiles/overview.md): geprüfte umgebungsspezifische Konfiguration.
- [Konfigurationsbefehle](../../commands/built-in/config.md): Inspektion und Vertrauen.
- [Tasks](../tasks/overview.md): ausführbare Operationen und Abhängigkeiten.
