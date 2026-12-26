---
sidebar_label: "Template-Literals"
title: "Template-Literals-API"
description: "Vertrauenswürdige Befehlssyntax von Argumentdaten trennen – mit expliziten Shell- und argv-Verträgen"
slug: "/de/docs/core/execution-engine/template-literals"
locale: "de"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# Template-Literals-API {#template-literals-api}

Ein getaggtes Template trennt den von Ihnen geschriebenen Befehl von Werten, die
zur Laufzeit eingehen. Die literalen Bestandteile sind vertrauenswürdige
Programmsyntax; eingesetzte Werte sind Argumente. Wahren Sie diese Grenze, wenn
Werte von einem Benutzer, aus der Konfiguration, einer Datei, einer API oder
einem anderen Befehl stammen.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Dieses Beispiel verwendet POSIX-Werkzeuge. Wählen Sie Werkzeuge, die auf dem
Ausführungsziel verfügbar sind; sicheres Interpolieren macht Shell-Syntax oder
Programme nicht portabel.

## Grundlegende Verwendung {#basic-usage}

Ein Template ist ein Shell-Programm. Operatoren in seinem literalen Text wie
`|`, `&&` und `>` werden von der gewählten Shell interpretiert. Operatoren
innerhalb eines interpolierten Werts bleiben Daten.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Verwenden Sie ein explizites Trennzeichen `--`, sofern das aufgerufene Programm
eines unterstützt. Escaping verhindert, dass ein Wert zu Shell-Quelltext wird; es
kann jedoch nicht verhindern, dass ein Programm ein Argument wie `--delete` als
Option interpretiert.

## Automatisches Escaping {#automatic-escaping}

Das Quoting folgt der Ziel-Shell: POSIX-Wörter in einfachen Anführungszeichen,
PowerShell-Literalzeichenketten oder die unterstützte `cmd.exe`-Kodierung. Die
Shell wird über die Engine- oder Zielkonfiguration ausgewählt, nicht aus dem
Argument selbst abgeleitet.

**Release-Grenze:** Die Behandlung umgebender Anführungszeichen und die
nachfolgenden Fail-Closed-Regeln sind Korrekturen in **Xec 0.13.0**, nicht in
der veröffentlichten Version 0.12.0. Platzieren Sie unter 0.12.0 skalare
Ersetzungen außerhalb literaler Anführungszeichen; verwenden Sie explizite
Argument-Arrays mit `shell: false`, wenn exakte beliebige Daten erforderlich
sind.

In Xec 0.13.0 werden auch normale skalare Werte in POSIX- und
PowerShell-Anführungszeichen unterstützt. Fügen Sie Anführungszeichen nicht
bloß hinzu, um ein Argument zu escapen; Xec erledigt das bereits.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Komplexe Shell-Expansionen, Here-Dokumente, ANSI-C-quotierte Literale sowie eine
Interpolation nach einem Escape-Zeichen oder innerhalb eines Kommentars werden
abgelehnt, wenn ein Template Werte enthält. Quotierte Arrays werden abgelehnt,
da ein einzelnes quotiertes Wort nicht mehrere Argumente darstellen kann. Lösen
Sie einen Vorgang separat auf oder verwenden Sie ein Skript mit expliziten
Argument-Arrays; umgehen Sie die Ablehnung bei nicht vertrauenswürdigen Eingaben
nicht mit `.raw`.

Prozent-Expansion, verzögerte Expansion und Zeilenumbrüche in `cmd.exe` lassen
sich über alle Aufrufmodi hinweg nicht zuverlässig durch Caret-Quoting
neutralisieren. Der gehärtete `main`-Stand lehnt solche interpolierten Werte
sowie eine Interpolation innerhalb literaler `cmd`-Anführungszeichen ab. Die
direkte `argv`-Ausführung ist hier der richtige Weg. NUL-Bytes werden abgelehnt,
da Argumentzeichenketten des Betriebssystems sie nicht enthalten können.

## Direkte Argumente ohne Shell {#direct-arguments-without-a-shell}

Verwenden Sie das öffentliche Befehlsobjekt, wenn Sie eine ausführbare Datei und
ein Argument-Array haben:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Dies bewahrt Argumentgrenzen ohne Shell-Parser. Das aufgerufene Programm
interpretiert dennoch seine eigenen Optionen und Eingaben; validieren Sie diese
Semantik separat. Ein Remote-Adapter muss `argv` möglicherweise für seinen
Transport kodieren; prüfen Sie daher den jeweiligen Zielvertrag, statt
anzunehmen, dass jedes Remote-Protokoll natives `argv` bietet.

## Datentypen und ihre Verarbeitung {#data-types-and-their-handling}

| Wert | Darstellung |
| --- | --- |
| Zeichenkette | Ein escapetes Argument |
| Zahl oder boolescher Wert | Dessen Textwert |
| Array | Separate escapete Argumente; ein leeres Array trägt keines bei |
| Einfaches Objekt | JSON-Text als ein Argument |
| `null` oder `undefined` | Ein leeres Argument unter Beibehaltung seiner Position |
| Promise/Thenable | Vor dem Rendern abgewartet |
| Ausführungsergebnis | Dessen getrimmte Textausgabe |

Rufen Sie eine Funktion auf, um deren Rückgabewert zu verwenden; das
Interpolieren einer Funktionsreferenz ruft sie nicht auf. Vermeiden Sie nicht
serialisierbare Objekte als Befehlseingabe: Zirkuläre Objekte können auf ihre
Zeichenkettendarstellung zurückfallen, was kein brauchbarer Datenvertrag ist.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Verwenden Sie `undefined` nicht, um ein Flag auszulassen: Es erzeugt ein leeres
Argument. Erstellen Sie ein Array mit den tatsächlich benötigten Argumenten.

## Promises und asynchrone Werte {#promises-and-async-values}

Ein zurückgegebenes Befehlsergebnis bleibt im nächsten Vorgang Daten:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Promise-Werte werden vor dem Start des Befehls abgewartet. Bereits das Erzeugen
eines Eingabe-Promise kann Arbeit anstoßen; die Trägheit eines Templates ist
daher keine nebenwirkungsfreie Vorschau des gesamten Codes, der zum Konstruieren
seiner Eingaben verwendet wird.

## Raw-Modus – ohne Escaping {#raw-mode---without-escaping}

`$.exec(command)` akzeptiert eine vollständige, vertrauenswürdige
Befehlszeichenkette. `$.raw` ist ein getaggtes Template, das Werte unverändert
einfügt. Beide verleihen ihrer Eingabe bewusst die Befugnis eines
Shell-Programms.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Konstruieren Sie diese Zeichenketten nicht aus Benutzerparametern,
API-Antworten, Secrets oder Befehls-stdout. Eine lokale Konfigurationsdatei ist
nicht automatisch vertrauenswürdig, nur weil sie auf dem Datenträger liegt.
YAML-Task-Befehle im gehärteten `main`-Stand nutzen dieselbe Core-Grenze
zwischen Literal und Daten; sie machen nicht jeden aufgelösten Wert zu
`.raw`-Quelltext.

## Arbeiten mit Umgebungsvariablen {#working-with-environment}

Übergeben Sie eine explizite Umgebung über die Befehls-API:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Nutzen Sie den Umgebungs-/stdin-Vertrag des Ziels für Zugangsdaten und
registrieren Sie Secrets für die diagnostische Schwärzung. Escaping ist keine
Schwärzung: Ein Secret in ein Argument zu setzen kann es über Prozessmetadaten
offenlegen, selbst wenn die Shell es nicht als Code ausführen kann.

## Fehlerbehandlung in Template-Literals {#error-handling-in-template-literals}

Befehle werden bei einem Fehler standardmäßig abgelehnt. Mit `.nothrow()`
können Sie ein abgeschlossenes Befehlsergebnis prüfen; kontrollieren Sie `ok`
oder `exitCode`. Transportverluste oder unbestätigte Abbrüche werden dadurch
nicht zu einem Erfolg.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Warten Sie auf den Befehl, dessen Abschluss relevant ist. Eine verlorene
Bestätigung ist kein Beleg dafür, dass eine Remote-Operation nichts bewirkt hat,
und die Wiederholung eines Befehls erfordert eine vorgangsspezifische
Entscheidung.

## Debugging von Template-Literals {#debugging-template-literals}

Der Verbose-Modus und `command:start`-Ereignisse beschreiben die Ausführung.
Sie sind keine Dry-Run-APIs. `ProcessPromise.toString()` legt keinen
aufgelösten Befehlsplan offen. Trennen Sie für überprüfbare Automatisierung eine
reine Eingabe-/Planvalidierung von der Ausführung und halten Sie Anbieter mit
Seiteneffekten aus Vorschaupfaden heraus.

## Siehe auch {#see-also}

- [Lokale Shell-Konfiguration](../../targets/local/shell-config.md)
- [Portable Skripte](../../introduction/portable-scripts.md)
- [Task-Werte- und Vorschauvertrag](../../configuration/tasks/overview.md)
- [Ausführungsfehler](./features/error-handling.md)
