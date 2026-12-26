---
title: "Kit-Bibliothek"
description: "Terminal-Eingabeaufforderungen, Spinner, Tabellen und Farben für Kommandozeilenanwendungen"
slug: "/de/docs/kit"
locale: "de"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit-Bibliothek {#kit-library}

`@xec-sh/kit` stellt die Terminal-Oberfläche für Xecs CLI bereit und funktioniert auch als eigenständige Bibliothek für Eingabeaufforderungen (Prompts), Spinner, Fortschrittsbalken, Tabellen und Farben. Sie unterstützt Node.js 20+ und Bun 1.2+. Kit 0.13 hat keine Laufzeitabhängigkeiten. Terminal-Steuerelemente und Farben nutzen gemeinsam das eigene ANSI-Modul von Kit.

Richten Sie die [Projekt-Registry](../introduction/installation.md#project-installation) für npm ein.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Der Prompt-Kern ist von [Clack](https://github.com/bombshell-dev/clack) (MIT) adaptiert.

## Ein vollständiger Prompt-Ablauf {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Was sich wo befindet {#what-is-where}

| Bereich | Exporte | Seite |
|------|---------|------|
| Eingabeaufforderungen | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Eingabeaufforderungen](./prompts.md) |
| Ausgabekomponenten | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Komponenten](./components.md) |
| Tabellen | `table`, `interactiveTable`, `exportToCSV` und weitere Exporter | [Tabellen](./table.md) |
| Farben und Theme | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Farben & Theming](./theming.md) |

## Entwurfsregeln {#design-rules}

- **Jeder Prompt ist abbrechbar.** Strg-C, Escape und ein abgebrochenes Signal liefern `CANCEL_SYMBOL`. `isCancel` grenzt den Typ des Ergebnisses vor der Verwendung ein. Eine abgebrochene Gruppe stoppt die verbleibenden Prompts.
- **Ein Theme, sieben Rollen.** Komponenten codieren niemals Farben fest — sie beziehen sie aus einem Theme (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`), das sich mit einem einzigen `updateSettings`-Aufruf neu gestalten lässt. Siehe [Farben & Theming](./theming.md).
- **Unicode mit ASCII-Fallback.** Symbole, Spinner-Frames und Rahmen passen sich auf Terminals ohne Unicode-Unterstützung automatisch an.
- **Barrierefreie Ausgabe ist durchgängig verfügbar.** Aufrufbezogene Optionen, globale Einstellungen und `ACCESSIBLE` wählen eine reine Append-Ausgabe für Prompts und Indikatoren.
- **Validierung ist erweiterbar.** Prompts akzeptieren eine einfache Funktion oder einen beliebigen [Standard Schema](https://standardschema.dev)-Validator mit synchronen oder asynchronen Ergebnissen. Siehe [Eingabeaufforderungen](./prompts.md#validation).

## Verwendung in Xec-Skripten {#use-in-xec-scripts}

Xec-Skripte erhalten das Kit ohne Installation — es steht global als `kit` sowie über `prism` für Farben zur Verfügung:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Die Komponentengalerie ausführen {#run-the-component-gallery}

Jedes Kit-Beispiel lässt sich direkt vom Repository-Stammverzeichnis aus mit Bun ausführen, ohne das Paket vorher zu bauen:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

Die [21-teilige Beispielgalerie](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) deckt Prompts, Validierung, Vervollständigung, Tabellen, Streaming, Themes und Abbruchbehandlung ab. Workspace-Beispiele importieren den öffentlichen Einstiegspunkt der Quellen; installierte Anwendungen importieren `@xec-sh/kit`. Die Beispiele halten den Zustand im Arbeitsspeicher und verwenden synthetische Werte; sie stellen keine Infrastruktur bereit.

Der Terminal-Farbhelfer von Kit heißt `prism`. Er ist unabhängig vom React-Designsystem Omnitron Prism, mit dem diese Dokumentations-Website gerendert wird.

## Siehe auch {#see-also}

- [Eingabeaufforderungen](./prompts.md)
- [Komponenten](./components.md)
- [Tabellen](./table.md)
- [Farben & Theming](./theming.md)
