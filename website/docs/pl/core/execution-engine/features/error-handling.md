---
title: "Obsługa błędów"
description: "Typy błędów, objaśnienie kodów wyjścia oraz klasyfikacja awarii"
slug: "/pl/docs/core/execution-engine/features/error-handling"
locale: "pl"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Obsługa błędów {#error-handling}

Używaj wyników ukończonych poleceń do podejmowania decyzji na podstawie kodów wyjścia oraz sklasyfikowanych błędów w przypadku awarii, które uniemożliwiły uzyskanie wiarygodnego wyniku. Ponowienie operacji to osobna decyzja: utracona odpowiedź nie dowodzi, że jej efekt zdalny nie wystąpił.

## Przegląd {#overview}

Obsługa błędów (`packages/core/src/core/error.ts`) zapewnia:

- **Wzorzec Result** do jawnej obsługi błędów
- **Stabilną klasyfikację awarii** (`kind`) do programistycznego rozgałęziania, niezależną od treści komunikatu
- **Automatyczną logikę ponownych prób** z wykładniczym czasem oczekiwania (exponential backoff)
- **Zachowanie kontekstu błędu** między adapterami
- **Strategie łagodnej degradacji** (graceful degradation)
- **Logowanie oparte na zdarzeniach** i odzyskiwanie

## Wzorzec Result {#result-pattern}

### Podstawowe użycie {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definicja typu Result {#result-type-definition}

Zaimportuj `ExecutionResult` z `@xec-sh/core`. Jego właściwości `ok`, `exitCode`, `signal` oraz `cause` opisują zakończenie. `stdout`, `stderr`, `stdall` oraz `buffer()` udostępniają przechwycone wyjście. Metadane obejmują `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` i `container`. Metoda `throwIfFailed()` konwertuje nieudany ukończony wynik na błąd `CommandError`.

W Xec 0.13.0 metoda `.nothrow()` zmienia jedynie obsługę ukończonego nieudanego wyniku. Błędy rozwiązywania danych wejściowych, uwierzytelniania, uruchomienia procesu (spawn), anulowania oraz nieznanego wyniku nadal pozostają odrzuceniami (rejections), również przy użyciu `.text()` oraz `.cache()`. Odrzucone lub niepewne próby nie są zapisywane w pamięci podręcznej jako ukończone wyniki; ukończone wyniki z niezerowym kodem wyjścia mogą zostać zapisane w pamięci podręcznej, gdy jawnie użyto `.nothrow()`. Adapter może zaraportować potwierdzone zakończenie po anulowaniu jako wynik z jego sygnałem lub dowodem `aborted`. Musi on jednak ustalić ten stan końcowy zamiast wyprowadzać go z przechwyconego błędu.

Opublikowana wersja 0.12.0 zawiera błąd, który może przekształcać te awarie w syntetyczny kod wyjścia 1 pod wpływem `.nothrow()`. Nie traktuj tej syntetycznej wartości jako dowodu zdalnego ukończenia ani jako upoważnienia do ponowienia; korzystaj ze ścieżki rzucającej wyjątki do czasu aktualizacji do poprawionego wydania.

## Klasy błędów {#error-classes}

Klasy `CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` oraz `MaxBufferExceededError` dziedziczą po `ExecutionError`. Jego właściwość `code` identyfikuje typ błędu, `kind` klasyfikuje awarię, a `details` zawiera kontekst specyficzny dla adaptera.

`RetryError` dziedziczy po `Error` i przechowuje próbowane wyniki. Używaj publicznych klas do sprawdzania za pomocą `instanceof`.

### Obsługa konkretnych błędów {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Przyczyna awarii {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Dostępne klasyfikacje to: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` oraz `unknown`. Właściwość `recoverable` identyfikuje awarie połączenia, dla których świeży transport może zakończyć się sukcesem. Aplikacje muszą osobno ustalić, czy powtórzenie operacji jest bezpieczne.

## Logika ponownych prób {#retry-logic}

### Automatyczne ponowne próby {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Wyczerpanie wszystkich prób rzuca `RetryError`, który zawiera `attempts`, `lastResult` oraz wszystkie pośrednie wyniki `results`:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Te same opcje są dostępne w postaci łańcucha, stosowanego do każdego polecenia uruchomionego przez pochodny silnik — co jest przydatne, gdy nie chcesz opakowywać każdego wywołania w `retry(() => ...)` z osobna:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Warunkowe ponowne próby {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Ten przykład ponawia próbę wyłącznie dla sondy stanu (tylko do odczytu) przy wybranych błędach połączenia programu `curl`. Błąd transportowy spoza `CommandError` propaguje się natychmiast.

### Opóźnienie między próbami (Backoff) {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` daje stałe opóźnienie. `maxRetries` nie obejmuje próby początkowej. Te same podstawowe opcje są dostępne przez `$.retry(options)`.

## Kontekst błędu {#error-context}

### Odczytywanie kontekstu z wyniku lub błędu {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Wszystko, co `ExecutionError` wie o awarii, znajduje się w `.details` — struktura tego pola zależy od klasy. `CommandError.details` zawiera `exitCode`, `signal`, `stdout`, `stderr`, `duration` oraz `callSite`; `ConnectionError.details` zawiera `host` oraz `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Dodawanie własnego kontekstu {#adding-custom-context}

Nie ma wbudowanego sposobu na dołączenie dowolnego własnego kontekstu (nazwy wdrożenia, wersji usługi) do rzuconego błędu. Zamiast tego użyj standardowego łańcucha `cause`:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Odzyskiwanie po błędach {#error-recovery}

### Łańcuchy awaryjne (Fallback Chains) {#fallback-chains}

Definiuj alternatywne cele wyłącznie dla odczytów, których spójność danych pozwala na zamianę. Nieudane wdrożenie lub migracja wymaga inspekcji oryginalnego celu. Zachowaj oryginalny błąd podczas raportowania niedostępnej operacji. Xec udostępnia klasyfikację awarii, dzięki czemu aplikacja może podjąć tę decyzję.

### Wzorzec Circuit Breaker {#circuit-breaker-pattern}

Wyłącznik automatyczny (circuit breaker) należy do polityki usługi wywołującej. Gdy przepływ pracy go wymaga, jawnie zdefiniuj próg awarii, czas odnowienia (cooldown), sondę odzyskiwania tylko do odczytu oraz współdzielony stan. Xec udostępnia sklasyfikowane awarie oraz zdarzenia wykonania na potrzeby tej polityki. Jego pula połączeń SSH zarządza ponownym użyciem transportu niezależnie.

## Obsługa przekroczeń czasu {#timeout-handling}

### Limity czasu poleceń {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` przyjmuje czas trwania oraz opcjonalny sygnał — nie ma osobnej opcji okresu karencji (grace period) do wymuszonego zabicia procesu, jeśli ten sygnał nie zdoła go zatrzymać.

Potwierdzony lokalny limit czasu może wygenerować `TimeoutError`. Po zdalnym wysłaniu polecenia przekroczenie terminu może zamiast tego wygenerować `ExecutionOutcomeUnknownError`, ponieważ nie potwierdzono zakończenia. Obsługuj zarówno `timeout`, jak i `outcome-unknown` zgodnie z ich dowodami; sprawdzanie samego `timeout` pomija niepewne operacje zdalne. Samo przekroczenie czasu lub zamknięcie kanału nie dowodzi zdalnego zakończenia procesu.

### Kaskadowe limity czasu {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Walidacja i asercje {#validation-and-assertions}

### Walidacja danych wejściowych {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Waliduj operację i jej argumenty przed wykonaniem. Interpolacja w szablonie zabezpiecza (escapuje) wartości argumentów. Sprawdzanie ciągu polecenia pod kątem kilku zabronionych podciągów nie gwarantuje bezpieczeństwa całego programu powłoki.

### Asercje wyjścia {#output-assertions}

Na `ProcessPromise` nie ma wbudowanej metody `.assert()` — sprawdzaj wynik bezpośrednio:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Agregacja błędów {#error-aggregation}

### Równoległa obsługa błędów {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Podsumowania błędów {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Logowanie i debugowanie {#logging-and-debugging}

### Logowanie błędów {#error-logging}

Zdarzenie `command:complete` zgłasza wyniki zwrócone przez adapter. Ukończone wyjście z niezerowym kodem przy użyciu `.nothrow()` trafia zatem do tego zdarzenia. Przy domyślnej polityce rzucania wyjątków to samo wyjście staje się błędem `CommandError` i trafia do `command:error`, obok błędów transportu i wykonania. Utrzymuj spójność obserwatorów wyników i odrzuceń z polityką stosowaną przez polecenie:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Telemetria błędów {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

Klasyfikuj rzeczywistą awarię, zachowuj przyczynę (`cause`), ograniczaj ponowne próby i terminy oraz sprawdzaj stan po nieznanym wyniku zdalnym. W diagnostyce wyraźnie rozróżniaj błędy uwierzytelniania, błędy autoryzacji oraz ukończone zakończenia z niezerowym kodem.

### Czego unikać ❌ {#donts-}

Unikaj ponawiania operacji wywołujących efekty uboczne tylko dlatego, że połączenie jest odzyskiwalne, ukrywania nieudanych wyników lub zmieniania celów po niepewnej mutacji. Raportuj operację i cel razem z oryginalnym błędem.

## Szczegóły implementacji {#implementation-details}

Obsługa błędów jest zaimplementowana w:
- `packages/core/src/types/result.ts` – definicja typu `ExecutionResult`
- `packages/core/src/core/result.ts` – implementacja `ExecutionResult`
- `packages/core/src/core/error.ts` – klasy błędów i `explainExitCode`
- `packages/core/src/core/failure-kind.ts` – klasyfikacja `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` – implementacja logiki ponownych prób

## Zobacz także {#see-also}

- [API wykonywania](/pl/docs/core/execution-engine/api/execution-api)
- [Pula połączeń](/pl/docs/core/execution-engine/features/connection-pooling)
- [Optymalizacja wydajności](/pl/docs/core/execution-engine/performance/optimization)
- [Przewodnik debugowania](/pl/docs/guides/development/debugging)
