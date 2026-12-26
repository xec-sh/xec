---
sidebar_position: 3
title: "Rozwiązywanie problemów z celem lokalnym"
description: "Typowe problemy i rozwiązania dla lokalnego wykonywania poleceń"
slug: "/pl/docs/targets/local/troubleshooting"
locale: "pl"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Rozwiązywanie problemów z celem lokalnym {#local-target-troubleshooting}

## Nie znaleziono polecenia {#command-not-found}

Przy domyślnej powłoce (`shell: true`) brakujące polecenie nie powoduje wyjątku JavaScript — powłoka uruchamia się, nie znajduje polecenia i kończy działanie z kodem 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` sprawdza popularne kody wyjścia i dopisuje ich znaczenie do komunikatu, dzięki czemu nie potrzebujesz własnej tabeli wyszukiwania dla najczęstszych kodów (127, 126, 137, 139, ...; pełna lista znajduje się [poniżej](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

W systemie macOS częstym przypadkiem tego samego problemu są binaria Homebrew w `/opt/homebrew/bin`, jeśli katalog ten nie znajduje się jeszcze w `PATH`. Pobrany skrypt może także wymagać usunięcia atrybutu kwarantanny, zanim będzie można go uruchomić: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Odmowa dostępu {#permission-denied}

Kod wyjścia 126 oznacza, że plik istnieje, ale nie ma uprawnień do wykonywania:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Katalog roboczy nie istnieje {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Nieistniejące `cwd` kończy się błędem podczas uruchamiania (spawn) procesu, a nie wcześniej — błąd ujawnia się jako nieudane uruchomienie procesu, a nie dedykowany błąd „złego katalogu”.

## Błędy składni powłoki {#shell-syntax-errors}

Składnia specyficzna dla Bash (`[[ ]]`, tablice) zawodzi pod `/bin/sh`. Zobacz [Przenośność](./shell-config.md#portability), aby poznać odpowiedniki zgodne z POSIX.

## Zmienne środowiskowe {#environment-variables}

Polecenia zawsze dziedziczą `process.env`; `env` nakłada na niego dodatkowe klucze — nie ma możliwości uruchomienia polecenia z całkowicie pustym środowiskiem.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Jeśli oczekiwana zmienna nie jest ustawiona, sprawdź, czy przetrwała uruchamianie powłoki — zobacz [Pliki startowe](./shell-config.md#startup-files).

## Bufor i kodowanie {#buffer-and-encoding}

Ustaw `maxBuffer` dla całego procesu albo na silniku pochodnym dla poleceń wymagających innego limitu:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` pozostaje na poziomie silnika: ustaw je przez `configure()`.

Przekroczenie `maxBuffer` (domyślnie 10 MB) zabija proces i odrzuca wykonanie błędem `MaxBufferExceededError`, zawierającym dane zebrane przed odcięciem:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` to zawsze zdekodowany tekst, co jest stratne w przypadku dowolnych bajtów. Dla wyjścia binarnego odczytaj `.buffer()` na oczekiwanym (awaited) wyniku — zwraca dokładne zapisane bajty:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Limity czasu {#timeouts}

Polecenia domyślnie przekraczają limit czasu po 30 sekundach:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Przekroczenie limitu czasu zabija całe drzewo procesów (zobacz poniżej) przy użyciu sygnału `killSignal` adaptera — konfigurowanego raz podczas tworzenia silnika (domyślnie `SIGTERM`), a nie drugiego argumentu przekazywanego do `.timeout(duration, signal)`, którego wykonanie lokalne nie bierze pod uwagę.

## Zabijanie polecenia i jego procesów potomnych {#killing-a-command-and-its-children}

Polecenia lokalne działają domyślnie we własnej grupie procesów. Metoda `.kill()` — wywołana bezpośrednio, przez timeout lub przez przepełnienie `maxBuffer` — wysyła sygnał do całej tej grupy oraz do każdego potomka, który z niej wyszedł, więc wrapper powłoki (`sh -c 'node server.js'`) nie może osierocić uruchomionych procesów:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Kody wyjścia {#exit-codes}

`CommandError.exitCode` to surowy kod wyjścia; komunikat błędu wyjaśnia już najpopularniejsze z nich:

| Kod | Znaczenie |
|------|---------|
| 2 | niewłaściwe użycie wbudowanych poleceń powłoki |
| 126 | znaleziono, ale brak uprawnień do wykonania |
| 127 | nie znaleziono polecenia |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, często zabicie przez OOM |
| 139 | naruszenie ochrony pamięci (segmentation fault) |
| 141 | SIGPIPE, czytelnik zamknął potok zbyt wcześnie |
| 143 | SIGTERM |

## Typy błędów {#error-types}

| Klasa | Rzucana gdy |
|-------|-------------|
| `CommandError` | kod wyjścia różny od zera — zawiera `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | upłynął czas `.timeout()` |
| `MaxBufferExceededError` | stdout/stderr przekroczyło `maxBuffer` |
| `AdapterError` | nie udało się w ogóle uruchomić procesu (złe `cwd`, zła ścieżka powłoki, ...) |

Wszystkie z nich dziedziczą po `ExecutionError`, który udostępnia stabilne pole `.kind` (np. `'command-failed'`, `'timeout'`) do rozgałęzień niezależnych od treści komunikatu oraz flagę `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Pomiń rzucanie wyjątków całkowicie za pomocą `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Debugowanie polecenia {#debugging-a-command}

Wypisuj każde polecenie podczas jego wykonywania:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` udostępnia stdout i stderr połączone w kolejności ich faktycznego nadejścia — przydatne, gdy istotne jest, który krok zalogował daną linię, co gubią osobne ciągi `stdout`/`stderr`:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Nasłuchuj zdarzeń cyklu życia polecenia, np. aby logować wszystko, co uruchamia skrypt:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Komunikat błędu nieudanego polecenia zawiera już miejsce wywołania (`at file.ts:42`), więc nie ma potrzeby budowania własnego śledzenia stosu wywołań.

W przypadku polecenia, które musisz obserwować w trakcie działania, a nie po zakończeniu, zobacz [dostęp do działającego procesu](./overview.md#live-process-access) — `.spawned`, `.child` oraz `.pid` zapewniają rzeczywiste strumienie stdout/stderr oraz identyfikator PID bez czekania na zakończenie.

## Powiązana dokumentacja {#related-documentation}

- [Przegląd celu lokalnego](./overview.md) - podstawy wykonywania lokalnego
- [Konfiguracja powłoki](./shell-config.md) - konfiguracja powłoki i cytowanie
- [Obsługa błędów](../../scripting/patterns/error-handling.md) - wzorce obsługi błędów
- [Przewodnik debugowania](../../guides/development/debugging.md) - zaawansowane debugowanie
