---
title: "Komponenty"
description: "Komunikaty logów, notatki, ramki, wskaźniki aktywności, paski postępu oraz uruchamianie zadań"
slug: "/pl/docs/kit/components"
locale: "pl"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Komponenty {#components}

Komponenty wyjściowe współdzielą estetykę monitów: prowadnicę po lewej stronie, symbole motywu oraz Unicode z zapasowym trybem ASCII.

## log {#log}

Jednowierszowe wyjście z poziomami ważności.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Każdy poziom pobiera swój symbol z motywu (role `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Otwierają i zamykają przepływ monitu:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Bloki komunikatów w ramce. Oba przyjmują `(message, title?, opts?)`:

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

Obiekt wynikowy: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` do aktualizacji tekstu w trakcie działania, `clear()` oraz `isCancelled`.

Opcje:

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

`enabled: false` wyłącza renderowanie, zegary, wejście oraz nasłuchiwacze procesu, zachowując przy tym metody wskaźnika. Używaj tej opcji w poleceniach cichych oraz z wyjściem maszynowym.

Niestandardowe animacje przekazują bezpośrednio `frames: string[]` oraz `delay: number`. Wyjście w potokach i CI używa postępu dopisywanego na końcu z okresowym sygnałem aktywności. `accessible: true` również wybiera zwykły tekst dopisywany na końcu dla terminala. Przekaż `input`, `output` oraz `signal`, aby powiązać wskaźnik z operacją będącą jego właścicielem. `stop` raportuje powodzenie, `error` raportuje niepowodzenie, a `cancel` raportuje anulowanie. Każde zakończenie przywraca stan terminala i usuwa swoje nasłuchiwacze.

## progress {#progress}

Pasek postępu o cyklu życia wskaźnika `spinner` rozszerzonym o `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Uruchamia listę funkcji, z których każda ma własny wskaźnik `spinner`:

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

Blok dziennika na żywo pod tytułem, który zwija się po zakończeniu zadania — wyjście jest widoczne w trakcie działania, a podsumowanie zostaje po zakończeniu:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

W CI, potoku lub trybie dostępności każdy komunikat jest emitowany natychmiast, a zakończenie dodaje swój wynik jednokrotnie. `limit` ogranicza rozmiar okna widoku terminala na żywo. `retainLog` zachowuje starsze wiersze okna widoku na potrzeby końcowego raportu terminala.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Surowe fragmenty są łączone w ramach swojej grupy. Polecenia terminala w tytułach i danych są usuwane, natomiast stylizacja wyświetlania jest zachowywana. Wyjście w trybie dostępności usuwa również stylizację.

## stream {#stream}

Zapisuje asynchroniczny obiekt iterowalny do terminala jako wyjście stylizowane na wzór monitów — przydatne do przekazywania wyjścia procesu przez estetykę pakietu Kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` oraz `error` akceptują te same opcje wyjścia, prowadnicy, odstępów i dostępności co `log`. Każdy fragment jest tekstem, więc dołącz znaki nowej linii tam, gdzie zamierzona jest nowa linia. Wyjście zawija się również do szerokości miejsca docelowego, zachowując grafemy Unicode oraz stylizację podzieloną między fragmentami.

Zwrócona obietnica czeka na zapisy do miejsca docelowego i odrzuca przy błędach źródła lub miejsca docelowego. Wczesne wyjście zamyka iterator źródłowy. Anulowanie jest sprawdzane między wejściowymi fragmentami, dlatego przekaż ten sam `AbortSignal` do producentów mogących czekać na operacje wejścia/wyjścia. Ładunki ciągów sterujących są odrzucane przyrostowo przy użyciu ograniczonej pamięci.

## Zobacz także {#see-also}

- [Monity](./prompts.md)
- [Tabele](./table.md)
- [Kolory i motywy](./theming.md)
