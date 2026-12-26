---
sidebar_position: 5
sidebar_label: "Zustandsprüfungen"
title: "Health-Check-Framework"
description: "Asynchrone HTTP-, TCP-, Befehls- und benutzerdefinierte Prüfungen mit explizitem Abbruch"
slug: "/de/docs/ops/health"
locale: "de"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Health-Check-Framework {#health-check-framework}

`HealthChecker` wertet deklarierte Beobachtungen aus und gibt für jede Prüfung ein Ergebnis zurück. Prüfungen laufen standardmäßig nebenläufig; `run({ sequential: true })` führt sie in der Deklarationsreihenfolge aus.

## Verwendung {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Prüfungstypen {#check-types}

### HTTP {#http}

`http(url, options)` vergleicht den Antwortstatus mit `status` (Standardwert 200). Optional prüft `contains` zusätzlich den Antwortrumpf. `method`, `headers` und `body` werden an `fetch` übergeben. Das Timeout deckt die Antwort-Header sowie das Lesen des Antwortrumpfs ab und beträgt standardmäßig zehn Sekunden.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` meldet, ob eine TCP-Verbindung hergestellt werden kann. Es authentifiziert oder validiert das Dienstprotokoll nicht. Der Socket wird geschlossen, bevor die Prüfung abgeschlossen wird. Das Standard-Timeout beträgt fünf Sekunden.

### Befehl {#command}

`command(source, options)` akzeptiert vertrauenswürdigen Shell-Quellcode oder ein Core-`Command` mit literalen `args`. Der Befehl verwendet die gemeinsame asynchrone Xec-Execution-Engine. Die Standardfrist beträgt zehn Sekunden.

Sowohl `exitCode` (Standardwert null) als auch ein optionales `contains` müssen zutreffen. Ein Status ungleich null kann erwartet werden, umgeht aber niemals das Ausgabeprädikat. Ein abgebrochener oder durch ein Signal beendeter Befehl gilt nicht als gesund. Das Prädikat liest die exakte Protokollausgabe; Diagnosemeldungen bleiben bereinigt.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Befehlsoptionen akzeptieren außerdem `env`, `cwd` und `signal`. Bevorzugen Sie Argumentvektoren gegenüber interpolierten Shell-Strings, wenn Werte aus der Konfiguration oder von Benutzern stammen.

### Benutzerdefiniert {#custom}

Eine benutzerdefinierte Prüfung gibt einen booleschen Wert zurück oder einen String, der ein gesundes Ergebnis mit dieser Meldung bedeutet. Sie erhält das optionale Abbruchsignal des Durchlaufs. Benutzerdefinierte asynchrone Vorgänge müssen mit dem Abbruch kooperieren.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Warten bis zum gesunden Zustand {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Das Polling verwendet eine einzige Gesamtfrist einschließlich laufender Prüfungen und Wiederholungsverzögerungen. Es führt nach Ablauf der Frist keine zusätzliche unbegrenzte Prüfung durch. Ein `signal` des Aufrufers bricht das Polling und laufende Befehle ab. Ein Abbruch lässt den Durchlauf fehlschlagen, statt sich als gewöhnliche ungesunde Beobachtung zu tarnen.

## Berichtsstruktur {#report-structure}

Der Bericht enthält `healthy`, `timestamp`, die gesamte `duration`, geordnete `checks` sowie eine Zusammenfassung der Anzahlen gesunder/ungesunder Prüfungen. Jede Prüfung enthält `name`, `healthy`, `duration` und optional `message` oder `error`. Ein leerer Checker hat keine Beobachtungen; deklarieren Sie die von Ihrer Bereitschaftsrichtlinie geforderten Prüfungen, bevor Sie einen Bericht als Nachweis der Betriebsbereitschaft werten.
