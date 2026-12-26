---
title: "Wykonywanie równoległe"
description: "Współbieżne uruchamianie poleceń w wielu środowiskach"
slug: "/pl/docs/core/execution-engine/performance/parallel-execution"
locale: "pl"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Wykonywanie równoległe {#parallel-execution}

Wykonuj polecenia współbieżnie w wielu środowiskach, maksymalizując przepustowość i skracając całkowity czas wykonania.

## Przegląd {#overview}

Wykonywanie równoległe (`packages/core/src/utils/parallel.ts`) zapewnia:

- **Współbieżne wykonywanie poleceń** w wielu środowiskach
- **Ograniczanie współbieżności**, aby zapobiegać wyczerpaniu zasobów
- **Agregację wyników** wraz z obsługą błędów
- **Śledzenie postępu** dla długotrwałych operacji

## Rzeczywiste API {#the-real-api}

Funkcja `parallel(commands, options)` uruchamia leniwe polecenia z limitem współbieżności i zwraca uporządkowane pola `results`, `succeeded`, `failed` oraz czas trwania `duration`. Wynik zakończony sygnałem lub niezerowym kodem wyjścia trafia do `failed`, również wtedy, gdy włączono `.nothrow()`. Odrzucone polecenie trafia do `failed` jako błąd.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

Obiekt `$.parallel` udostępnia metody `all`, `settled`, `race`, `map`, `filter`, `some` oraz `every`. Funkcje zwrotne metod `map` i `filter` zwracają polecenie. Metoda `$.batch` przyjmuje opcje `concurrency` oraz `onProgress`.

## Podstawowe wykonywanie równoległe {#basic-parallel-execution}

### Wzorzec Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` jest leniwym obiektem typu thenable akceptowanym przez natywne kombinatory obietnic. `Promise.all` kończy się odrzuceniem w momencie odrzucenia jednego z wejść, podczas gdy pozostałe polecenia mogą kontynuować działanie.

### Promise.allSettled dla odporności {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

Opisane wyżej funkcje `parallel()` oraz `$.parallel.settled()` zapewniają ten sam podział na `succeeded`/`failed` bez konieczności rozpakowywania wyników `Promise.allSettled`.

## Kontrola współbieżności {#concurrency-control}

### Ograniczanie równoległości {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

Wartość `maxConcurrent` musi być dodatnią bezpieczną liczbą całkowitą lub `Infinity`; nieprawidłowy limit powoduje odrzucenie przed wykonaniem. `maxConcurrency` jest aliasem. Ten sam harmonogram i limit dotyczą metod `filter` oraz `some`; obie oczekują na rozpoczętą pracę przed zwróceniem wyniku.

`timeout` to limit czasu na pojedyncze polecenie w milisekundach (`0` go wyłącza). Łączy się on z istniejącym sygnałem anulowania polecenia oraz otaczającym zakresem `within()`. Utrzymuj obiekty wejściowe `ProcessPromise` w stanie leniwym, aby harmonogram mógł zastosować limit i czas oczekiwania przed wykonaniem. Polecenie uruchomione jawnie w innym miejscu posiada już własny cykl życia wykonania.

## Wzorzec Map-Reduce {#map-reduce-pattern}

### Równoległe mapowanie {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Redukcja z równoległością {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Śledzenie postępu {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Obsługa błędów w wykonaniu równoległym {#error-handling-in-parallel}

### Obsługa częściowych niepowodzeń {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Szybkie przerwanie a tryb odporny na błędy {#fast-fail-vs-fail-safe}

Przy skończonym limicie współbieżności opcja `stopOnError: true` zatrzymuje planowanie nowych prac po zaobserwowaniu niepowodzenia. Już uruchomione polecenia kończą swoje działanie. Domyślna wartość to `stopOnError: false`, co zbiera wszystkie wyniki. Nieograniczona współbieżność wysyła wszystkie polecenia przed zaobserwowaniem wyników, dlatego stosuj skończony limit, gdy zatrzymanie dalszych prac ma znaczenie.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Najlepsze praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

Utrzymuj polecenia w stanie leniwym do czasu zaplanowania ich przez ogranicznik. Dobieraj limit odpowiedni dla zasobów docelowych, zachowuj powiązanie między danymi wejściowymi a wynikami oraz raportuj wszystkie zaobserwowane błędy. Do operacji wymagających określonej kolejności używaj zależności zadań.

### Czego unikać ❌ {#donts-}

Unikaj uruchamiania wszystkich poleceń przed przekazaniem ich do ogranicznika. Niepowodzenie jednej obietnicy nie anuluje operacji siostrzanych. Przed ponowieniem wsadu sprawdź stan rozpoczętych mutacji.

## Szczegóły implementacji {#implementation-details}

Wykonywanie równoległe jest zaimplementowane w:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - samodzielny eksport `parallel()` powiązany z domyślnym `$`
- `packages/core/src/utils/retry-adapter.ts` - samodzielny eksport `retry()` oraz `RetryError`

## Zobacz także {#see-also}

- [Optymalizacja wydajności](/pl/docs/core/execution-engine/performance/optimization)
- [Ponowne użycie połączeń](/pl/docs/core/execution-engine/performance/connection-reuse)
- [Obsługa błędów](/pl/docs/core/execution-engine/features/error-handling)
- [Kompozycja](/pl/docs/core/execution-engine/api/composition)
