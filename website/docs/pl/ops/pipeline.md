---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Silnik potoków CI/CD"
description: "Sekwencyjne i równoległe wykonywanie kroków z użyciem klasy Pipeline"
slug: "/pl/docs/ops/pipeline"
locale: "pl"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Silnik potoków {#pipeline-engine}

Definiuj wielokrokowe potoki CI/CD z grafem DAG zależności, macierzami budowania,
warunkowym wykonywaniem i ponawianiem prób.

## Podstawowy potok {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Funkcje {#features}

### Zależności {#dependencies}
Kroki uruchamiają się dopiero po zakończeniu swoich zależności:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Macierze budowania {#matrix-builds}
Uruchamiaj ten sam krok dla każdej kombinacji parametrów. Wartości macierzy stają się
zmiennymi środowiskowymi. Wybierz pasujące środowisko uruchomieniowe lub zdalny cel
jawnie w poleceniu, gdy wariant wymaga innej wersji Node lub systemu operacyjnego.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Środowisko polecenia {#command-environment}

Domyślnie polecenia otrzymują zmienne zadeklarowane na poziomie potoku, uruchomienia,
wariantu macierzy, kroku i polecenia, w tej właśnie kolejności. Użyj pola `env` kroku,
aby przekazać wartość do celu SSH. Polecenia lokalne dziedziczą również lokalne
środowisko procesu. Warunki oraz kroki funkcyjne wykonują się lokalnie i mogą
odczytywać zmienne hosta poprzez `ctx.env`.

**API 0.13.0** dodaje opcję `envMode: 'replace'` do lokalnego obiektu `Command`.
Do procesu potomnego przekazywana jest wyłącznie zawartość `env` tego polecenia;
pominięcie `env` oznacza pustą mapę. Zmienne potoku/uruchomienia/macierzy/kroku,
wartości domyślne silnika, zmienne otoczenia oraz rozszerzenia `PATH` z `preferLocal`
są wykluczone. Przy rozwiązywaniu plików wykonywalnych po nazwie przekaż `PATH`
jawnie. Powłoka lub uruchomione narzędzie może tworzyć własne zmienne; ta opcja
kontroluje dane wejściowe procesu, a nie stanowi piaskownicy systemu operacyjnego.
Adaptery zdalne odrzucają tryb zastępowania zamiast udawać, że czyszczą środowisko
sesji SSH, kontenera lub poda. Jest to opcja polecenia w bibliotece, a nie pole
zadania YAML. Domyślne zachowanie scalania pozostaje niezmienione.

### Wykonanie warunkowe {#conditional-execution}
Pomijaj kroki na podstawie warunków w czasie wykonania:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Ponawianie prób {#retry}

W aktualnym kodzie źródłowym wszystkie kroki są sprawdzane przed rozpoczęciem wykonania. Liczba prób musi być dodatnią liczbą całkowitą z bezpiecznego zakresu JavaScript. Limit czasu kroku podaj jako dodatnią całkowitą liczbę milisekund, a opóźnienie przed ponowieniem jako liczbę nieujemną. Ustawienie `run.timeout` polecenia ma pierwszeństwo przed limitem kroku i przyjmuje czasy w formacie Core, np. `'1.5s'`. Wartość 0 wyłącza limit czasu polecenia. Limit i opóźnienie nie mogą przekraczać 2 147 483 647 ms każde.

Ponawiaj wyłącznie kroki, których efekty można bezpiecznie powtórzyć. Ta polityka
powtarza nieudany krok; nie uzgadnia wcześniejszego niepewnego efektu zdalnego:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Kontynuacja mimo błędu {#continue-on-error}
Używaj `continueOnError` tylko wtedy, gdy niepowodzenie jest akceptowalne. Krok z tą
opcją może uruchomić się po nieudanej zależności. Jeśli jego własne próby zawiodą,
potok zapisuje `continued: true` wraz z błędem i traktuje krok jako pomyślny przy
sprawdzaniu zależności. Anulowanie nadal zatrzymuje wykonanie.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Kroki funkcyjne {#function-steps}
Używaj funkcji TypeScript zamiast poleceń powłoki:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Kontekst {#context}

Kontekst potoku jest dostępny w warunkach oraz krokach funkcyjnych:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Obserwowalne wykonanie z możliwością anulowania {#observable-cancellable-execution}

Polecenia korzystają z asynchronicznego silnika Xec. Ustaw `concurrency` jawnie, aby
uruchamiać niezależne grupy kroków równolegle; domyślna wartość to jeden. Warianty
macierzy współdzielą slot swojej grupy i działają sekwencyjnie. Cały graf jest
walidowany przed wykonaniem: zduplikowane nazwy, nieznane zależności oraz cykle
powodują błędy.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Każdy krok zachowuje ograniczony końcowy fragment wyjścia UTF-8 dla każdego
strumienia; `outputTruncated` informuje, czy część zawartości została pominięta.
Obserwatorzy strumieni otrzymują wszystkie fragmenty z zachowaniem mechanizmu
backpressure. Rozgadane polecenie nie kończy się niepowodzeniem tylko dlatego, że
jego zachowany bufor logów jest pełny. Zapisuj lub redaguj wyjście po stronie hosta
zgodnie z własną polityką.

**W bieżącym kodzie źródłowym** nieudany krok propaguje pominięcia również przez
zależności zadeklarowane przed nim. Zachowany fragment końcowy zawiera wyłącznie
kompletne znaki i może być pusty, gdy ostatni znak przekracza limit bajtów. Dwa
strumienie wyjściowe mogą powiadamiać obserwatorów współbieżnie. Zakończenie kroku
czeka na oba strumienie oraz ich zaległe wywołania zwrotne, nawet jeśli jeden ze
strumieni zamknie się przedwcześnie. Pierwszy błąd obserwatora odrzuca uruchomienie.

Po zakończeniu kroku obserwator otrzymuje migawkę. Jej edycja nie zmienia zapisanego wyjścia ani wyników sprawdzania zależności. Jeśli podczas oczekiwania na obserwatora `step-start` nastąpi anulowanie przez kontekst lub opcje uruchomienia, ta próba się nie rozpocznie.

Polecenia tekstowe używają powłoki. Obiekt `Command` domyślnie używa wykonania
bezpośredniego, więc stosuj `{ command: process.execPath, args: ['script.mjs', userInput] }`,
gdy wartości muszą pozostać danymi. Pole `execute` może dostarczyć istniejący silnik
Xec hosta.

Gdy host zwraca pełny wynik Core, aktualny kod sprawdza oprócz kodu wyjścia także `ok`, `signal` i `aborted`. Sygnał zakończenia pozostaje zapisany w kroku nawet po przedwczesnym zamknięciu strumienia wyjściowego. Polecenie zgłaszające anulowanie nie jest ponawiane ani uznawane za udany krok. Własne pole `signal` obiektu `Command` działa przed uruchomieniem, podczas wykonywania i w przerwach między próbami. Anulowanie za pomocą tego sygnału zatrzymuje krok. Kroki niezależne nadal mogą się wykonać.

Anulowanie zatrzymuje dopuszczanie kolejnych kroków i czeka na aktywne wykonawcy.
Kroki funkcyjne muszą współpracować z `ctx.signal`; funkcji JavaScript nie można
bezpiecznie wymuszenie zakończyć wewnątrz jej hosta. Dla skryptów tworzonych przez
użytkowników użyj poniższego API osobnego procesu. Zdalne anulowanie wysyła sygnał
do kanału SSH; nie gwarantuje to, że zdalne zadanie, które przeszło w tryb demona lub
ignoruje sygnały, zostało zatrzymane. Zweryfikuj jego stan przed ponowieniem efektów.
Ponawianie wymaga kroków idempotentnych. `cache` pozostaje polem zarezerwowanym i nie
buforuje wykonania.

## Skrypty TypeScript w osobnym procesie {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` kompiluje TypeScript poprzez istniejący loader i dostarcza polecenie
dla Xec, bez ewaluacji kodu źródłowego w procesie wywołującym. Skrypty otrzymują
`$`, `$target`, `params`, `args`, `argv`, `__filename` i `__dirname`. `$` odnosi się
do lokalnego hosta. Przy `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`
`$target` odnosi się do tego hosta SSH, podczas gdy orkiestracja skryptu oraz operacje
JavaScript na systemie plików pozostają lokalne.

Kod źródłowy jest przechowywany w prywatnym katalogu tymczasowym wewnątrz `cwd`, co
umożliwia standardowe rozwiązywanie modułów projektu. Zależności muszą być już
zainstalowane. Zawsze wywołuj `dispose()` po zakończeniu polecenia, również w razie
anulowania; awaria hosta może pozostawić katalog tymczasowy do administracyjnego
usunięcia. Parametry i poświadczenia SSH są przesyłane przez stdin, a nie przez
argumenty polecenia. Nie jest tworzony żaden plik z poświadczeniami. Jest to izolacja
procesu, **nie piaskownica bezpieczeństwa**: skrypt posiada uprawnienia wywołującego go
użytkownika systemu operacyjnego. Kod napisany przez agenta lub niezaufany kod wymaga
zewnętrznej piaskownicy oraz osobno autoryzowanej granicy wykonania.
