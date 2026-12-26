---
title: "Kernkonzepte"
description: "Befehle, Ziele, Ergebnisse und Orchestrierungsgrenzen verstehen"
slug: "/de/docs/introduction/core-concepts"
locale: "de"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Kernkonzepte {#core-concepts}

Vier Konzepte verbinden die Schichten von Xec: Ein Ausführungskontext wählt ein
Ziel, ein Befehl beschreibt Arbeit, ein Ergebnis beschreibt das beobachtete
Resultat und ein Workflow entscheidet, was als Nächstes zu tun ist.

## Ausführungskontexte und Befehle {#execution-engine}

`$` aus `@xec-sh/core` ist der Standard-Ausführungskontext. Der Aufruf als
Tagged Template gibt ein `ProcessPromise` zurück; ein `await` darauf führt den
Befehl aus und liefert ein Ausführungsergebnis.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Interpolierte Werte werden für die ausgewählte Shell maskiert. Halten Sie den
literalen Befehl vertrauenswürdig. Maskierung kann keine Operation autorisieren,
keinen Pfad validieren und nicht verhindern, dass ein Wert zur Option eines
Zielprogramms wird; verwenden Sie gegebenenfalls das `--`-Trennzeichen des
Programms.

Methoden wie `.cd()`, `.env()` und `.timeout()` konfigurieren die Ausführung.
Sie installieren keine Werkzeuge und kopieren keine Dateien auf einen
entfernten Rechner.

## Ziele und Adapter {#targets}

Ein Adapter implementiert die Ausführung für eine Umgebung:

| Ziel | Wo der Befehl läuft | Voraussetzungen |
| --- | --- | --- |
| Local | Der CLI-/Anwendungs-Host | Ausführbare Datei und passende lokale Berechtigungen |
| SSH | Ein entfernter Host | Verbindung, Anmeldedaten und Host-Key-Überprüfung |
| Docker | Innerhalb eines bestehenden oder explizit angeforderten flüchtigen Containers | Docker-Daemon/CLI und Container oder Image |
| Kubernetes | Innerhalb eines Pods | `kubectl`, Cluster-Kontext und Pod-Berechtigungen |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH verwendet in der programmatischen API `username`. YAML-Host-Definitionen
verwenden `user`. Ein Docker-Container-Name ist kein Docker-Host, und ein
Kubernetes-Pod-Name ist kein Cluster-Kontext. Befehle und Dateisystempfade
gehören zum ausgewählten Ziel.

## Projektkonfiguration {#configuration-system}

Die Konfiguration gibt Zielen und Tasks stabile Projektnamen:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Führen Sie `xec run runtime-version` aus oder wählen Sie das Profil in einer
POSIX-Shell mit `XEC_PROFILE=staging xec run runtime-version`. Profile führen
Konfigurationen zusammen; sie sind keine getrennten Berechtigungsbereiche.

Ausführungsstandardwerte gehören unter `targets.defaults`, nicht unter einen
Top-Level-Schlüssel `defaults`. Nutzen Sie die
[Konfigurationsreferenz](../configuration/config-file.md) für die Rangfolge und
die [Task-Referenz](../configuration/tasks/overview.md) für veröffentlichte
Einschränkungen des Executors.

## Ergebnisse und Fehler {#error-handling}

Ein erfolgreicher Befehl liefert `stdout`, `stderr`, `exitCode` und `ok`.
Befehle lehnen bei Fehlern normalerweise ab. Um einen erwarteten Exit-Code
ungleich null zu prüfen:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` gibt getrimmtes `stdout` zurück; `.json()` parst `stdout` als JSON.
Verwenden Sie das vollständige Ergebnis, wenn Leerzeichen oder getrenntes
`stderr` wichtig sind.

Ein lokales Timeout oder eine geschlossene Netzwerkverbindung belegt nicht, ob
eine entfernte Auswirkung abgeschlossen wurde. Behandeln Sie diese Ungewissheit
getrennt von einem bekannten Befehlsfehler. Eine schreibgeschützte Abfrage zu
wiederholen und eine Datenbankmigration zu wiederholen sind unterschiedliche
Richtlinien.

Die Task-API meldet ebenfalls einen expliziten Erfolgswert:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Hier muss `check` vom Projekt definiert sein. Allein auf `tasks.run()` zu
warten, sichert keinen Erfolg zu: Ausführungsfehler können im Ergebnis
zurückgegeben werden.

## Sequenzen, Streams und Nebenläufigkeit {#parallel-execution}

Getrennte `await`-Ausdrücke legen eine Reihenfolge fest:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Eine Pipe verbindet die Ausgabe mit der Eingabe eines anderen Befehls; sie ist
keine Abhängigkeitskante für unabhängige Build-Befehle. Verwenden Sie begrenzte
Nebenläufigkeit für unabhängige Arbeit:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Für Streaming, Ausgabegrenzen und Gegendruck lesen Sie den
[Leitfaden zur Ausführungs-Engine](../core/execution-engine/overview.md). Das
Streamen der Ausgabe bedeutet nicht, dass jede Pufferungsgrenze deaktiviert ist.

## Ressourcenbesitz {#connection-pooling}

Verwenden Sie eine konfigurierte Engine während der Operation, die ihr gehört,
wieder. Schließen Sie ihre Verbindungen und Ressourcen im `finally`-Block, wenn
die Operation endet. Geben Sie keine gemeinsam genutzte Engine aus einer
Hilfsfunktion frei, während unabhängige Aufrufer sie noch verwenden.

Ein Abbruch muss die eigene Bereinigung der Operation abwickeln. Bewahren Sie
einen Fehler oder ein unbekanntes Ergebnis auf, wenn die Bereinigung nicht
bestätigt werden kann; ein abgebrochener Client ist kein Beweis dafür, dass ein
entfernter Befehl gestoppt wurde.

## Die Workflow-Schicht wählen {#architecture-overview}

- **Core** bettet Befehlsausführung in eine bestehende Anwendung ein.
- **Skripte** drücken Datenfluss, Validierung und Bereinigung mit TypeScript
  aus.
- **YAML-Tasks** benennen unkomplizierte Projektbefehle und
  geordnete/parallele Schritte.
- **Dynamische Befehle** stellen eine Projekt-CLI mit Argumenten, Optionen und
  Hilfe bereit.
- **Ops-Pipelines/-Workflows/-Releases** besitzen ihre jeweiligen
  Orchestrierungsverträge.
- **Kit** liefert die gemeinsame Terminal-Schnittstelle.

Die injizierten Globals der CLI sind Komfortfunktionen für mit Xec ausgeführte
Skripte. Sie sind keine globalen Umgebungsvariablen in einem Programm, das
lediglich Core importiert. Auch die Interpolation in YAML-Tasks unterscheidet
sich von der Argument-Maskierung in Tagged Templates.

## Siehe auch {#see-also}

- [Architektur](./architecture.md): Implementierung und Paketverantwortlichkeiten.
- [Wann man Xec verwendet](./when-to-use.md): Auswahl eines Einstiegspunkts.
- [Portable Skripte](./portable-scripts.md): Laufzeit- und Shell-Grenzen.
- [Tasks](../configuration/tasks/overview.md): unterstütztes Verhalten in 0.13.0.
