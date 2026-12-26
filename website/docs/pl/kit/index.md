---
title: "Biblioteka Kit"
description: "Terminalowe monity, wskaźniki aktywności, tabele i kolory dla aplikacji wiersza poleceń"
slug: "/pl/docs/kit"
locale: "pl"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Biblioteka Kit {#kit-library}

`@xec-sh/kit` zapewnia terminalowy interfejs użytkownika dla CLI Xec i działa jako samodzielna biblioteka do obsługi monitów (prompts), wskaźników aktywności (spinners), pasków postępu, tabel i kolorów. Obsługuje Node.js 20+ oraz Bun 1.2+. Kit 0.13 nie ma żadnych zależności w czasie wykonania (runtime dependencies). Kontrolki terminalowe i kolory korzystają z własnego modułu ANSI w Kit.

Ustaw [rejestr projektu](../introduction/installation.md#project-installation) dla npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Rdzeń monitów został zaadaptowany z [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Kompletny przepływ monitów {#a-complete-prompt-flow}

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

## Co gdzie się znajduje {#what-is-where}

| Obszar | Eksporty | Strona |
|------|---------|------|
| Monity wejściowe | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Monity](./prompts.md) |
| Komponenty wyjściowe | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Komponenty](./components.md) |
| Tabele | `table`, `interactiveTable`, `exportToCSV` i inne eksportery | [Tabele](./table.md) |
| Kolory i motywy | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Kolory i motywy](./theming.md) |

## Zasady projektowe {#design-rules}

- **Każdy monit można anulować.** Ctrl-C, Escape oraz przerwany sygnał zwracają `CANCEL_SYMBOL`. `isCancel` zawęża typ wyniku przed jego użyciem. Anulowana grupa zatrzymuje pozostałe monity.
- **Jeden motyw, siedem ról.** Komponenty nigdy nie wpisują kolorów na stałe — pobierają je z motywu (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`), który można przestylować jednym wywołaniem `updateSettings`. Zobacz [Kolory i motywy](./theming.md).
- **Unicode z awaryjnym trybem ASCII.** Symbole, klatki wskaźników aktywności i obramowania automatycznie degradują się na terminalach bez obsługi Unicode.
- **Współdzielone wyjście dostępne (accessible output).** Opcje na poziomie wywołania, ustawienia globalne oraz `ACCESSIBLE` wybierają renderowanie dopisywane (append-only) dla monitów i wskaźników.
- **Rozszerzalna walidacja.** Monity przyjmują zwykłą funkcję lub dowolny walidator [Standard Schema](https://standardschema.dev) z wynikami synchronicznymi lub asynchronicznymi. Zobacz [Monity](./prompts.md#validation).

## Użycie w skryptach Xec {#use-in-xec-scripts}

Skrypty Xec otrzymują kit bez konieczności jego instalowania — jest on dostępny jako globalny obiekt `kit` oraz poprzez `prism` dla kolorów:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Uruchamianie galerii komponentów {#run-the-component-gallery}

Każdy przykład Kit można uruchomić za pomocą Bun z katalogu głównego repozytorium, bez budowania pakietu:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[Galeria 21 przykładów](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) obejmuje monity, walidację, uzupełnianie, tabele, strumieniowanie, motywy oraz anulowanie. Przykłady w przestrzeni roboczej importują publiczny punkt wejścia ze źródeł; zainstalowane aplikacje importują `@xec-sh/kit`. Przykłady przechowują stan w pamięci i używają wartości syntetycznych; nie wdrażają żadnej infrastruktury.

Moduł pomocniczy do kolorów terminala w Kit nosi nazwę `prism`. Jest on niezależny od systemu projektowego React Omnitron Prism używanego do renderowania tej witryny dokumentacji.

## Zobacz także {#see-also}

- [Monity](./prompts.md)
- [Komponenty](./components.md)
- [Tabele](./table.md)
- [Kolory i motywy](./theming.md)
