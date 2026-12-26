---
title: "Monity (Prompts)"
description: "Monity tekstowe, wyboru, potwierdzenia i daty z walidacją oraz obsługą anulowania"
slug: "/pl/docs/kit/prompts"
locale: "pl"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Monity (Prompts) {#prompts}

Każdy monit zwraca obietnicę (promise). Ctrl-C, Escape oraz przerwany `signal` rozwiązują ją z wartością `CANCEL_SYMBOL`. Przed użyciem wartości sprawdź wynik za pomocą `isCancel`. Błędy renderowania, wywołań zwrotnych lub strumieni odrzucają obietnicę po posprzątaniu terminala.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Jednowierszowe pole tekstowe.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Opcje: `message` (wymagana), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Wielowierszowe pole tekstowe. `Enter` wstawia nowy wiersz; dwukrotne naciśnięcie `Enter` na końcu tekstu zatwierdza dane.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Przy `showSubmit: true` poniżej edytora renderuje się przycisk `[ submit ]`: `Tab` przenosi na niego fokus, `Enter` na przycisku zatwierdza, a `Enter` wewnątrz edytora zawsze wstawia nowy wiersz.

Opcje: wszystko, co przyjmuje `text`, oraz `showSubmit` (domyślnie `false`).

## confirm {#confirm}

Przełącznik tak/nie obsługiwany klawiszami strzałek lub `y`/`n`.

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

Maskowane pole wprowadzania.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Pojedynczy wybór z listy.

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

Opcje przyjmują tablice tylko do odczytu i zachowują typy literałów wartości. Łańcuch znaków, liczba lub wartość logiczna może używać swojej wartości jako etykiety. Obiekty wymagają jawnego pola `label`. Funkcje generyczne mogą zawsze dostarczać `{ value, label }`. Wyłączone opcje są wykluczone z zatwierdzania oraz poruszania kursorem. `maxItems` ogranicza widoczne okno listy. `initialValue` wstępnie zaznacza włączoną opcję. `showInstructions: false` ukrywa stopkę z podpowiedzią klawiszy.

## multiselect {#multiselect}

Wielokrotny wybór; `Space` przełącza zaznaczenie, `Enter` zatwierdza.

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

Wielokrotny wybór z opcjami pod nagłówkami grup; zaznaczenie nagłówka wybiera całą grupę.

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

Wybór ze stałej listy opcji z filtrowaniem podczas pisania.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` zapewnia to samo wyszukiwanie z wyborem wielokrotnym. `autocomplete({ completeOnTab: true, ... })` kopiuje zaznaczoną opcję do pola wyszukiwania po naciśnięciu Tab. Publiczny monit `path` włącza dopełnianie domyślnie. Zero, fałsz (false) oraz pusty łańcuch znaków pozostają prawidłowymi wartościami opcji.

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

Wpisz ścieżkę, aby zawęzić opcje, użyj Tab, aby dopełnić zaznaczony wpis, i naciśnij Enter, aby zatwierdzić.

## selectKey {#selectkey}

Odpowiedź pojedynczym naciśnięciem klawisza — wartością opcji (`value`) jest klawisz.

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

Wybór daty; klawisze strzałek przenoszą między dniem, miesiącem i rokiem.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Opcje: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Nazwy miesięcy i komunikaty zakresów lokalizuje się przez `updateSettings({ date: { ... } })`.

## group {#group}

Uruchamia kilka monitów po kolei i zbiera odpowiedzi w jednym obiekcie. Każdy wpis otrzymuje wcześniejsze `results`.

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

Anulowanie zatrzymuje grupę przed kolejnymi monitami. `onCancel` otrzymuje częściowo ukończone `results` oraz dokładny symbol anulowania jako `reason`. Grupa oczekuje na asynchroniczne wywołanie zwrotne, a następnie zwraca `CANCEL_SYMBOL`. Wszelkie zakończenie procesu należy do wywołującego.

## Walidacja {#validation}

`text`, `multiline`, `password` oraz `date` przyjmują opcję `validate`: albo funkcję zwracającą błąd jako `string`/`Error` (lub `undefined` w celu akceptacji), albo walidator [Standard Schema](https://standardschema.dev), taki jak Zod, Valibot lub ArkType.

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

Walidacja uruchamia się przy zatwierdzaniu i obsługuje asynchroniczne wywołania zwrotne oraz schematy. Podczas oczekiwania na wynik monit wyświetla `settings.messages.validating`. Anulowanie pozostaje dostępne, a spóźniony wynik nie może ponownie otworzyć zakończonego monitu.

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

## Anulowanie {#cancellation}

Każdy monit rozwiązuje się z eksportowanym symbolem `CANCEL_SYMBOL`, gdy użytkownik anuluje akcję. `isCancel` to strażnik typu (type guard):

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Monity akceptują `AbortSignal` przez `signal` oraz niestandardowe strumienie `input`/`output`. Tryb terminala, widoczność kursora i własne nasłuchiwacze zdarzeń są przywracane na każdej ścieżce zakończenia. Sygnał przerwany już przed wywołaniem zwraca anulowanie bez przejmowania kontroli nad terminalem.

## Wyjście ułatwień dostępu {#accessible-output}

`accessible: true` renderuje aktualizacje monitu wyłącznie w trybie dopisywania. Usuwa sekwencje sterujące terminala i zachowuje zwykły tekst dla czytników ekranu terminala oraz transkrypcji. Ten sam mechanizm jest używany przez monity, wskaźniki, logi i strumienie.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Opcja podana w konkretnym wywołaniu ma pierwszeństwo przed ustawieniami globalnymi, a po nich brana jest zmienna środowiskowa `ACCESSIBLE`. Jawne `false` wyłącza tę preferencję. Puste wartości, `0` oraz `false` w zmiennej środowiskowej są traktowane jako wyłączone. Monity interaktywne nadal wymagają wejścia. Aplikacje wiersza poleceń powinny wybierać jawną ścieżkę nieinteraktywną dla CI i potoków.

## Klawiatura {#keyboard}

Klawisze strzałek służą do nawigacji; `h`/`j`/`k`/`l` działają wszędzie jako aliasy vimowe, a `Escape` anuluje. Dodatkowe aliasy rejestruje się poprzez `updateSettings({ aliases: { w: 'up' } })` — zobacz [Kolory i motywy](./theming.md#global-settings).

## Zobacz też {#see-also}

- [Komponenty](./components.md) - Spinnery, paski postępu, notatki
- [Tabele](./table.md) - Tabele statyczne i interaktywne
- [Kolory i motywy](./theming.md) - Zmiana stylu wszystkich monitów naraz
