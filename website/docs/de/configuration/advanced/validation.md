---
title: "Konfigurationsvalidierung"
description: "Konfiguration prüfen, das Ergebnis verstehen und explizite Vorabprüfungen hinzufügen, ohne eine Bereitstellung auszuführen."
slug: "/de/docs/configuration/advanced/validation"
locale: "de"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Konfigurationsvalidierung {#configuration-validation}

Prüfen Sie die Konfiguration, bevor Sie eine Operation starten. Trennen Sie dabei drei Fragen: Lässt sich das Dokument laden, wird seine Konfiguration unterstützt und kann das vorgesehene Ziel die Operation ausführen? Eine erfolgreiche Konfigurationsprüfung beantwortet nur die Prüfungen, die tatsächlich gelaufen sind; sie ist kein Bereitstellungsnachweis.

:::warning Einschränkung in Xec 0.13.0
Die CLI kann eine gültige Standardkonfiguration melden, nachdem eine fehlerhafte YAML-Datei vom nicht-strikten Loader übersprungen wurde. Verwenden Sie `xec config validate` nicht allein als Fail-Closed-Zulassungsprüfung für eine nicht vertrauenswürdige oder neu bearbeitete Datei. Die explizite strikte Bibliotheksprüfung unten weist Ladefehler zurück. Diese Einschränkung besteht in 0.13.0 weiterhin. Die nächste Version weist fehlerhafte oder nicht lesbare Konfigurationsdateien in jedem Loader-Modus zurück und lehnt eine fehlende explizit ausgewählte Datei ab. Optionale Erkennungspfade dürfen weiterhin fehlen. Bis diese Version installiert ist, verwenden Sie die strikte Prüfung unten.
:::

## Was geprüft wird {#validation-levels}

| Ebene | Prüft | Stellt nicht sicher |
| --- | --- | --- |
| Laden | YAML-Parsing, Quellenauswahl, Profilauflösung und Werteinterpolation | Dass jede erwartete Datei von einem nicht-strikten Aufrufer geladen wurde |
| Konfiguration | Versionssyntax, Target-Felder, Task-Definitionen, Profilvererbung, unterstützte Secret-Provider und CLI-Befehlsstandards | Entfernte Erreichbarkeit oder Anwendungsbereitschaft |
| Operations-Preflight | Prüfungen, die explizit von Ihrem Task oder Ihrer Anwendung implementiert werden | Automatisches Rollback, Exactly-once-Ausführung oder Autorisierung zur Änderung eines Targets |

Die Validierung kann die Konfiguration laden. Ein definiertes `${cmd:...}` ist ausführbarer Code, und Secret-Provider können externen Zustand lesen. Verwenden Sie `evaluateCommands: false` für eine Bibliotheksprüfung, die diese Auswertungen ablehnen muss. Eine Ablehnung bedeutet, dass der Wert unter dieser Richtlinie nicht ermittelt werden konnte.

### Schemavalidierung {#1-schema-validation}
Der Validator prüft unterstützte Konfigurationsfelder. Er garantiert keine vollständige JSON-Schema-Prüfung jedes beliebigen Werts unter `vars`.

### Semantische Validierung {#2-semantic-validation}
Task-Parsing, Profilvererbung und Schemata für Befehlsstandards bieten unterschiedliche Prüfungen. Fehlende Laufzeitwerte oder eine Target-Auflösung können später bei der Ausführung fehlschlagen.

### Laufzeitvalidierung {#3-runtime-validation}
Führen Sie explizite, begrenzte Prüfungen gegen das vorgesehene Target aus. Die Konfigurationsvalidierung selbst führt keinen entfernten Bereitschaftstest durch.

## Aufbau der Konfiguration {#configuration-schema}

### Struktur {#schema-structure}
Eine Konfiguration besitzt eine `version` sowie optional `vars`, `targets`, `tasks`, `profiles`, `scripts`, `commands` und `secrets`. In der [Konfigurationsreferenz](../config-file.md) finden Sie jeden unterstützten Vertrag.

### Typen {#type-validation}
Behalten Sie Zahlen und Booleans in YAML typisiert bei. Überschreibungen aus der Umgebung sind Zeichenketten; validieren Sie anwendungsspezifische Konvertierungen, statt eine automatische Typumwandlung anzunehmen.

## Eine Konfiguration prüfen {#validation-commands}

### Grundlegende Validierung {#basic-validation}

Führen Sie diese Befehle in einem Projekt mit geprüfter Konfiguration aus:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` wählt die Datei und `--profile` wählt die Umgebung aus. `tasks validate` prüft Task-Definitionen, führt sie jedoch nicht aus. `config validate` besitzt keine Optionen `--runtime`, `--strict`, `--targets`, `--errors-only` oder `--report`. Verwenden Sie `xec config --help` und die Hilfe der Unterbefehle für das installierte Befehlsschema.

### Detaillierte Validierung {#detailed-validation}
Das JSON-Ergebnis trennt Fehler und Warnungen. Es nutzt denselben Validierungspfad wie die menschenlesbare Ausgabe, mit denselben Grenzen.

Prüfen Sie die aufgelösten Werte separat:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

Eine aufgelöste Konfiguration kann sensible Werte enthalten. Vermeiden Sie es, eine vollständige Konfiguration in einem gemeinsamen CI-Log zu erfassen; wählen Sie nur die für die Diagnose benötigten Felder aus.

### Selektive Validierung {#selective-validation}
`config tasks validate` prüft Task-Definitionen. Für einen anderen Abschnitt wählen Sie ihn mit `config list --path` aus und fügen die typisierte Prüfung der zuständigen Anwendung hinzu; es gibt keinen generischen Schalter `--targets` oder `--variables`.

## Ladefehler explizit zurückweisen {#custom-validation}

### Validierungsskripte {#validation-scripts}

Installieren Sie `@xec-sh/ops` als gepinnte Projektabhängigkeit. Speichern Sie dies als `.xec/check-config.ts` und führen Sie `pnpm exec xec run .xec/check-config.ts` aus:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Eine fehlende oder fehlerhafte ausgewählte Datei wird abgelehnt. Striktes Laden weist Validierungswarnungen ebenso wie Fehler zurück. Diese Ops-Prüfung ersetzt nicht die CLI-Validierung eingebauter Befehlsoptionen; verwenden Sie beide, wenn die Konfiguration `commands` deklariert. Wenn die Validierung ein Secret oder einen ausführbaren Provider benötigt, legen Sie deren erlaubten Geltungsbereich explizit fest, statt einen leeren Wert einzusetzen.

### Validierung vor der Ausführung {#pre-execution-validation}

Ein YAML-Skript-Task verweist auf diese Datei; er enthält kein Inline-JavaScript:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Anwendungsregeln {#validation-rules}

Verwenden Sie einen expliziten ersten Schritt für den Preflight. Die Task-Felder `hooks`, `dependsOn`, `schedule` und beliebige `validation`-Regeln sind nicht implementiert. Für Abhängigkeitsgraphen verwenden Sie die [Pipeline-API](../../ops/pipeline.md); für anwendungsspezifische Regeln schreiben Sie eine typisierte Funktion, die vom Task aufgerufen wird.

## Abgelehnte Konfiguration diagnostizieren {#common-validation-errors}

| Diagnose | Prüfen |
| --- | --- |
| YAML-Ladefehler | Syntax und die exakt über `--config` oder `configFilePath` ausgewählte Datei |
| Fehlende oder ungültige Version | Eine Konfigurations-`version` wie `"1.0"`; diese ist unabhängig von der Xec-Paketversion |
| Ungültiger SSH-Port | Eine Zahl zwischen 1 und 65535 |
| Fehlende Container- oder Pod-Referenz | Die Target-Felder `container`/`image` oder `pod`/`selector` |
| Ungültiger Task | Genau eines von `command`, `script` oder `steps` sowie unterstützte Task-Felder |
| Fehler bei der Profilvererbung | Das benannte Basisprofil existiert und die Vererbung ist azyklisch |
| Nicht unterstützter Secret-Provider | Ein implementierter Provider: `local`, `env` oder `git` |
| Ungültiger Befehlsstandard | Name und Typ der Option im tatsächlichen CLI-Schema dieses Befehls |

### Fehlende Pflichtfelder {#missing-required-fields}
Validieren Sie die effektive Konfiguration und vergewissern Sie sich, dass die vorgesehene Quelle geladen wurde. Standardwerte können Werte liefern; ihre Anwesenheit beweist nicht, dass die Datei sie deklariert hat.

### Ungültige Referenzen {#invalid-references}
Prüfen Sie den Target- oder verschachtelten Task-Bezeichner gegen die vorgesehene Konfiguration. Eine gültige Struktur allein beweist nicht, dass eine entfernte Ressource existiert.

### Zirkuläre Abhängigkeiten {#circular-dependencies}
Entfernen Sie Zyklen in der Profilvererbung und in verschachtelten Task-Aufrufen. Für einen Abhängigkeits-DAG verwenden Sie die Pipeline-API statt nicht unterstützter `dependsOn`-Felder in Task-Schritten.

### Typabweichungen {#type-mismatches}
Verwenden Sie den deklarierten Task-Parametertyp und konvertieren Sie externe Eingaben explizit. Eine Zeichenkette wie `"8080"` ist nicht automatisch ein Portwert auf Anwendungsebene.

Variablen sind Daten, keine Schemadeklaration: Das Definieren von `vars.port` legt weder Minimum, Maximum noch eine Geschäftsregel fest. Deklarieren Sie Task-Parametertypen dort, wo es vorgesehen ist, und validieren Sie Fachregeln im Code. Verwenden Sie für undefinierte Werte nur dann einen bewussten Standardwert, wenn er eine gültige betriebliche Bedeutung hat.

## Variablen {#variable-validation}

### Undefinierte Variablen {#undefined-variables}
Geben Sie erforderliche Werte explizit an. Ein Standardwert sollte eine gültige Wahl darstellen und nicht fehlende Zugangsdaten, Targets oder Release-Identitäten verbergen.

### Auflösung {#variable-resolution}
Verwenden Sie `config get vars.NAME` für einen ausgewählten Wert. Task-Parameter werden im Aufrufkontext aufgelöst; das Inspizieren einer Definition liefert nicht deren Laufzeiteingaben.

### Zirkuläre Referenzen {#circular-references}
Halten Sie definierte Variablenreferenzen azyklisch. Die Prüfung auf direkte Selbstreferenzen im Validator ist kein Beweis dafür, dass jeder mögliche Interpolationsgraph aufgelöst wird.

## Targets {#target-validation}

### Konnektivität {#connectivity-testing}
Wählen Sie explizit eine rein lesende Prüfung und ein Zeitlimit. Eine erfolgreiche Prüfung beweist nur die zu diesem Zeitpunkt beobachtete Fähigkeit und das Ziel.

### SSH {#ssh-target-validation}
Das Schema prüft Host und Port. Authentifizierung, Host-Key-Vertrauen und Befehlsberechtigungen werden durch die SSH-Operation festgestellt, nicht durch die YAML-Validierung.

### Docker {#docker-target-validation}
Deklarieren Sie einen Container oder ein Image sowie korrekt typisierte Volume- und Portlisten. Der Docker-Adapter ist für Inventar, Daemon-Fehler und Bereitschaft zuständig; die Validierung zieht keine Images.

### Kubernetes {#kubernetes-target-validation}
Deklarieren Sie einen Pod oder Selektor sowie den vorgesehenen Namespace bzw. Kontext. Die Kubernetes-Operation stellt Cluster-Zugriff, Ressourcenauswahl und Berechtigungen fest.

## Tasks {#task-validation}

### Ausführungsform {#task-structure}
Jeder Task wählt eine Form: einen Befehl, einen Skriptpfad oder eine Liste von Schritten. Nicht unterstützte ausführbare Felder werden zurückgewiesen, statt als Fähigkeiten behandelt zu werden.

### Schrittabhängigkeiten {#step-dependencies}
Verwenden Sie geordnete Schritte oder den begrenzten Parallelmodus des Tasks. Ein YAML-Schritt hat keinen `dependsOn`-DAG-Vertrag; die separate Pipeline-API hingegen schon.

### Parameter {#parameter-validation}
Deklarieren Sie `required`, `type` und passende Einschränkungen wie Enum-`values` oder numerische `min`/`max`-Werte. Prüfen Sie feldübergreifende Geschäftsregeln in der zuständigen Funktion.

## Profile {#profile-validation}

### Vererbung {#inheritance-chain}
Halten Sie das Basisprofil definiert und die `extends`-Kette azyklisch. Validieren Sie das Profil, das tatsächlich vom Bediener ausgewählt wird, einschließlich separater Profildateien.

### Zusammenführung {#profile-merging}
Verwenden Sie `config --profile staging view`, um die ausgewählte effektive Ansicht zu prüfen. Profile überschreiben in diesem Loader projekt- und umgebungsbasierte Konfigurationen; siehe [Quellenrangfolge](../../ops/config.md#config-sources-priority-order).

## Die vorgesehene Umgebung prüfen {#environment-validation}

### Umgebungsprüfungen {#environment-checks}

Die Konfigurationsvalidierung verbindet sich nicht mit SSH-Servern, zieht keine Docker-Images, fragt kein Kubernetes ab und prüft keine Anwendungsgesundheit. Fügen Sie rein lesende Prüfungen über dasselbe explizite Target hinzu, das die Operation ausführen wird. Zum Beispiel nach Prüfung und Hinterlegung des SSH-Host-Keys:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Dieses eigenständige Skript gibt seine Standard-Engine im `finally`-Block frei. In einer gemeinsam genutzten Anwendung steuert der Eigentümer dieser Engine deren Freigabe. Prüfen Sie nur die Fähigkeiten, die die Operation benötigt. Ein erreichbarer Server bedeutet nicht automatisch verfügbaren Speicherplatz, ausreichende Berechtigungen oder einen gesunden Dienst; stellen Sie diese über die API der zuständigen Anwendung fest. Eine fehlgeschlagene Prüfung darf nicht auf lokale Ausführung zurückfallen.

### Ressourcenprüfungen {#resource-validation}
Messen Sie benötigten Speicherplatz, Arbeitsspeicher oder Dienstkapazität über die reguläre API des Targets. Verwenden Sie nicht die Kapazität des lokalen Rechners als Nachweis für ein entferntes Target.

## Automatisierung und Berichte {#continuous-validation}

### Pre-Commit-Feedback {#pre-commit-hooks}
Eine Pre-Commit-Prüfung kann das Feedback nach einer Bearbeitung verkürzen. Beschränken Sie sie auf geänderte Eingaben; ihr Erfolg autorisiert noch keine spätere Bereitstellung.

### CI-Integration {#cicd-integration}

Führen Sie die explizite strikte Prüfung und betroffene Projektprüfungen vor einer Änderung durch. Pinnen Sie die CLI und Bibliotheken im Lockfile, installieren Sie eingefrorene Abhängigkeiten und verwenden Sie erfolgreiche Ergebnisse nur für exakt die Eingaben weiter, die geprüft wurden. Eine Pre-Commit-Prüfung liefert nützliches Feedback; die Zulassungsentscheidung liegt weiterhin beim Bereitstellungspfad.

### Akzeptanz der Operation {#automated-testing}
Prüfen Sie Fehlerpfade ebenso wie Erfolgspfade: fehlende Dateien, fehlerhaftes YAML, nicht unterstützte Task-Felder, verweigertes Vertrauen und nicht verfügbare Targets. Verwenden Sie Einweg-Fixtures; Konfigurationstests dürfen nicht als Nebeneffekt in die Produktion deployen.

### Strukturiertes CLI-Ergebnis {#validation-reports}

#### Bericht speichern {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Ergebnisfelder {#report-format}

Das Ergebnis hat diese Struktur:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

Die CLI setzt bei gemeldeten Fehlern einen Exit-Code ungleich null. Warnungen werden getrennt von Fehlern aufgeführt. Bewahren Sie Exit-Status und Diagnosen auf; schließen Sie niemals allein aus der Existenz der Ausgabedatei auf Erfolg. Die oben genannte Loader-Einschränkung aus 0.13.0 gilt auch für dieses JSON-Ergebnis. Es gibt keinen eingebauten HTML-Bericht und keinen impliziten Konnektivitätstest.

## Validierungsrichtlinien {#best-practices}

### An der Eingabegrenze validieren {#1-validate-early-and-often}
Weisen Sie ungültige Eingaben zurück, bevor eine Wirkung ausgelöst wird, und reichen Sie die validierten Werte dann an die Operation weiter, statt später andere Daten erneut zu parsen.

### Einen expliziten strikten Loader verwenden {#2-use-strict-mode}
Verwenden Sie in 0.13.0 die Bibliotheksprüfung oben, wenn eine übersprungene Datei zu einem harten Fehler führen muss. Es gibt kein CLI-Äquivalent zu `config validate --strict`.

### Prüfungen reproduzierbar halten {#3-automate-validation}
Pinnen Sie Toolchain und Abhängigkeiten. Binden Sie wiederverwendbare Akzeptanzergebnisse an die tatsächlichen Konfigurations- und Artefakt-Identitäten, nicht nur an einen Zeitstempel.

### Jede Regel dokumentieren {#4-document-validation-rules}
Beschreiben Sie Fehlerursache und Korrekturmaßnahme direkt beim zuständigen Task oder bei der API. Deklarieren Sie keine beliebigen `vars.validation`-Daten als ausführbare Richtlinie.

### Statische und Live-Prüfungen trennen {#5-progressive-validation}
Führen Sie statische Prüfungen während der Vorbereitung aus. Prüfen Sie veränderlichen Target-Zustand zeitnah vor der Operation, die davon abhängt, ohne unveränderte Builds oder Tests zu wiederholen.

## Fehlerbehebung {#troubleshooting}

### Den Fehler lokalisieren {#validation-failures}

Bestätigen Sie zunächst die installierte Version, die ausgewählte Datei und das aktive Profil. Reduzieren Sie einen Fehler auf die zuständige Schicht: YAML-Laden, Konfigurationsvalidierung, Target-Auflösung, dann Operationsausführung. Eine Vorschau führt die Operation nicht aus und kann ihr Laufzeitergebnis nicht beweisen. Halten Sie Secrets aus Diagnoseanhängen fern.

### Die verantwortliche Eingabe korrigieren {#common-solutions}
Korrigieren Sie das ausgewählte Dokument, das Target oder den Parameter. Wiederholen Sie keine zustandsändernde Operation, um zu testen, ob ein Konfigurationsfehler verschwunden ist, und unterdrücken Sie keine Ladewarnungen.

## Das Ergebnis anwenden {#next-steps}
Fahren Sie erst fort, wenn die erforderlichen Eingaben und Target-Beobachtungen feststehen. Halten Sie eine explizite Wiederherstellungsentscheidung für unbekannte Operationsergebnisse bereit; eine erfolgreiche Validierung macht aus einer unbestätigten Bereitstellung keinen bekannten Fehler.

## Siehe auch {#see-also}

- [Konfigurationsquellen und -felder](../config-file.md)
- [CLI-Konfigurationsbefehle](../../commands/built-in/config.md)
- [Tasks und ihre Ausführungsgrenzen](../tasks/overview.md)
- [Umgebungswerte](../variables/environment.md)
- [Fehlerbehebung bei der Konfiguration](./troubleshooting.md)
