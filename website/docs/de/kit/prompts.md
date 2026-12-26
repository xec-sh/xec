---
title: "Eingabeaufforderungen"
description: "Text-, Auswahl-, Bestätigungs- und Datumsabfragen mit Validierung und Abbruch"
slug: "/de/docs/kit/prompts"
locale: "de"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Eingabeaufforderungen {#prompts}

Jede Eingabeaufforderung gibt ein Promise zurück. Ctrl-C, Escape und ein abgebrochenes `signal` werden mit `CANCEL_SYMBOL` aufgelöst. Prüfen Sie den Rückgabewert mit `isCancel`, bevor Sie ihn verwenden. Fehler beim Rendering, in Callbacks oder in Streams lehnen das Promise nach der Terminal-Bereinigung ab.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Einzeilige Eingabe.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Optionen: `message` (erforderlich), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Mehrzeilige Eingabe. `Enter` fügt einen Zeilenumbruch ein; zweimaliges Drücken von `Enter` am Ende der Eingabe sendet ab.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Mit `showSubmit: true` wird unter dem Editor eine `[ submit ]`-Schaltfläche gerendert: `Tab` fokussiert sie, `Enter` auf der Schaltfläche sendet ab, und `Enter` im Editor fügt immer einen Zeilenumbruch ein.

Optionen: alles, was `text` akzeptiert, plus `showSubmit` (Standard `false`).

## confirm {#confirm}

Ja/Nein-Umschalter, Pfeiltasten oder `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Maskierte Eingabe.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Einfachauswahl aus einer Liste.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Optionen akzeptieren Readonly-Arrays und bewahren literale Werttypen. Ein String, eine Zahl oder ein Boolean kann seinen eigenen Wert als Beschriftung verwenden. Objekte erfordern ein explizites `label`. Generische Hilfsfunktionen können stets `{ value, label }` übergeben. Deaktivierte Auswahlmöglichkeiten sind von der Übermittlung und der Cursorbewegung ausgeschlossen. `maxItems` begrenzt das sichtbare Fenster. `initialValue` wählt eine aktivierte Option vorab aus. `showInstructions: false` blendet die Fußzeile mit den Tastaturhinweisen aus.

## multiselect {#multiselect}

Mehrfachauswahl; `Space` schaltet um, `Enter` sendet ab.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Mehrfachauswahl mit Optionen unter Gruppenüberschriften; das Auswählen einer Überschrift wählt die gesamte Gruppe aus.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Auswahl mit Eingabefilterung über eine feste Optionsliste.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` bietet dieselbe Suche mit Mehrfachauswahl. `autocomplete({ completeOnTab: true, ... })` kopiert die fokussierte Auswahl bei Tab in das Suchfeld. Die öffentliche `path`-Eingabeaufforderung aktiviert die Vervollständigung standardmäßig. Null, `false` und leere Strings bleiben gültige Optionswerte.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Geben Sie einen Pfad ein, um die Auswahl einzugrenzen, nutzen Sie Tab zur Vervollständigung des fokussierten Eintrags und Enter zum Absenden.

## selectKey {#selectkey}

Antworten Sie mit einem einzigen Tastendruck — der `value` der Option ist die Taste.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Datumsauswahl; Pfeiltasten wechseln zwischen Tag, Monat und Jahr.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Optionen: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Monatsnamen und Bereichsmeldungen lassen sich über `updateSettings({ date: { ... } })` lokalisieren.

## group {#group}

Führt mehrere Eingabeaufforderungen nacheinander aus und sammelt die Antworten in einem Objekt. Jeder Eintrag erhält die vorherigen `results`.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

Ein Abbruch stoppt die Gruppe vor nachfolgenden Abfragen. `onCancel` erhält die teilweise abgeschlossenen `results` und das exakte Abbruchsymbol als `reason`. Die Gruppe wartet auf einen asynchronen Callback und gibt dann `CANCEL_SYMBOL` zurück. Die Beendigung des Prozesses liegt in der Verantwortung des Aufrufers.

## Validierung {#validation}

`text`, `multiline`, `password` und `date` akzeptieren eine `validate`-Option: entweder eine Funktion, die einen Fehler-`string`/`Error` zurückgibt (oder `undefined` zur Annahme), oder ein [Standard Schema](https://standardschema.dev)-Validator wie Zod, Valibot oder ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

Die Validierung läuft beim Absenden und akzeptiert asynchrone Callbacks sowie Schemas. Die Eingabeaufforderung zeigt `settings.messages.validating` an, während sie auf das Ergebnis wartet. Ein Abbruch bleibt möglich, und ein verspätetes Ergebnis kann eine abgeschlossene Eingabeaufforderung nicht erneut öffnen.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Abbruch {#cancellation}

Jede Eingabeaufforderung wird mit dem exportierten `CANCEL_SYMBOL` aufgelöst, wenn der Benutzer abbricht. `isCancel` ist der Type-Guard:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Eingabeaufforderungen akzeptieren ein `AbortSignal` über `signal` sowie benutzerdefinierte `input`/`output`-Streams. Terminalmodus, Cursorsichtbarkeit und eigene Listener werden auf jedem Abschlusspfad wiederhergestellt. Ein bereits vor dem Aufruf abgebrochenes Signal gibt den Abbruch zurück, ohne die Kontrolle über das Terminal zu übernehmen.

## Barrierefreie Ausgabe {#accessible-output}

`accessible: true` rendert Eingabeaufforderungs-Aktualisierungen im Append-Only-Modus. Es entfernt Terminal-Steuersequenzen und bewahrt gewöhnlichen Text für Screenreader und Transkripte. Derselbe Resolver wird von Eingabeaufforderungen, Indikatoren, Logs und Streams verwendet.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Die Option pro Aufruf hat Vorrang vor den globalen Einstellungen, gefolgt von der Umgebungsvariable `ACCESSIBLE`. Ein explizites `false` deaktiviert diese Präferenz. Leere Werte sowie `0` und `false` in der Umgebungsvariable gelten als deaktiviert. Interaktive Eingabeaufforderungen benötigen weiterhin Eingaben. Kommandozeilenanwendungen sollten für CI und Pipes einen expliziten nicht-interaktiven Pfad wählen.

## Tastatursteuerung {#keyboard}

Pfeiltasten navigieren; `h`/`j`/`k`/`l` funktionieren überall als Vim-Aliase, `Escape` bricht ab. Zusätzliche Aliase werden über `updateSettings({ aliases: { w: 'up' } })` registriert — siehe [Farben & Theming](./theming.md#global-settings).

## Siehe auch {#see-also}

- [Komponenten](./components.md) – Spinner, Fortschritt, Hinweise
- [Tabellen](./table.md) – Statische und interaktive Tabellen
- [Farben & Theming](./theming.md) – Alle Eingabeaufforderungen auf einmal neu gestalten
