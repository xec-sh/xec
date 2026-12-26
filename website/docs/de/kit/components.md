---
title: "Komponenten"
description: "Log-Ausgaben, Hinweise, Boxen, Spinner, Fortschrittsbalken und Task-Runner"
slug: "/de/docs/kit/components"
locale: "de"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Komponenten {#components}

Ausgabekomponenten teilen sich die Prompt-Ästhetik: eine Führungslinie auf der linken Seite, thematische Symbole, Unicode mit ASCII-Fallback.

## log {#log}

Einzeilige Ausgabe mit Log-Stufen.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Jede Stufe zeichnet ihr Symbol aus dem Theme (Rollen `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Einen Prompt-Ablauf öffnen und schließen:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Umrahmte Nachrichtenblöcke. Beide nehmen `(message, title?, opts?)` entgegen:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

Das Ergebnisobjekt: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` zur Aktualisierung des Texts während der Laufzeit, `clear()` und `isCancelled`.

Optionen:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` deaktiviert Rendering, Timer, Eingabe- und Prozess-Listener, behält aber die Methoden des Indikators bei. Verwenden Sie dies für Befehle im Quiet-Modus oder mit maschinenlesbarer Ausgabe.

Benutzerdefinierte Animationen übergeben `frames: string[]` und `delay: number` direkt. Pipe- und CI-Ausgaben verwenden reines Anhängen (append-only) mit einem periodischen Heartbeat. `accessible: true` wählt auch für ein Terminal einfachen angehängten Text aus. Übergeben Sie `input`, `output` und `signal`, um den Indikator mit der zugehörigen Operation zu verbinden. `stop` meldet Erfolg, `error` meldet Fehlschlag und `cancel` meldet Abbruch. Jeder Abschluss stellt das Terminal wieder her und entfernt seine Listener.

## progress {#progress}

Ein Fortschrittsbalken mit dem Lebenszyklus des Spinners sowie `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Eine Liste von Funktionen ausführen, jede hinter ihrem eigenen Spinner:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Ein Live-Log-Block unter einem Titel, der beim Abschluss der Aufgabe einklappt — während der Ausführung werden Ausgaben angezeigt, nach Abschluss bleibt eine Zusammenfassung stehen:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

In der CI, in einer Pipe oder im Barrierefreiheits-Modus wird jede Nachricht sofort ausgegeben und der Abschluss fügt sein Ergebnis einmalig hinzu. `limit` begrenzt das Live-Ansichtsfenster im Terminal. `retainLog` bewahrt ältere Zeilen des Ansichtsfensters für den abschließenden Terminalbericht auf.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Rohe Fragmente werden innerhalb ihrer Gruppe zusammengefügt. Terminal-Steuerbefehle in Titeln und Daten werden entfernt, während die Darstellungsformatierung erhalten bleibt. Im Barrierefreiheits-Modus wird auch die Formatierung entfernt.

## stream {#stream}

Ein Async-Iterable im Prompt-Stil ins Terminal schreiben — praktisch, um Prozessausgaben im Erscheinungsbild von Kit durchzuleiten:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` und `error` akzeptieren dieselben Optionen für Ausgabe, Führungslinie, Abstände und Barrierefreiheit wie `log`. Jeder Chunk ist Text; fügen Sie daher Zeilenumbrüche dort ein, wo eine neue Zeile beabsichtigt ist. Die Ausgabe bricht zudem auf die Breite des Ziels um, wobei Unicode-Grapheme und Formatierungen erhalten bleiben, die über Chunks hinweg aufgeteilt sind.

Das zurückgegebene Promise wartet auf Schreibvorgänge am Ziel und weist Fehler der Quelle oder des Ziels zurück. Ein vorzeitiger Abbruch schließt den Quell-Iterator. Ein Abbruch wird zwischen Eingabe-Chunks geprüft; übergeben Sie daher dasselbe `AbortSignal` an Erzeuger, die auf I/O warten können. Payloads von Steuerzeichenketten werden inkrementell mit begrenztem Speicher verworfen.

## Siehe auch {#see-also}

- [Prompts](./prompts.md)
- [Tabellen](./table.md)
- [Farben & Theming](./theming.md)
