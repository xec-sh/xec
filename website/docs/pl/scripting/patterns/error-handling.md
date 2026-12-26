---
title: "Wzorce obsługi błędów"
description: "Wzorce obsługi błędów dla skryptów produkcyjnych"
slug: "/pl/docs/scripting/patterns/error-handling"
locale: "pl"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Wzorce obsługi błędów {#error-handling-patterns}

Niezawodna obsługa błędów ma kluczowe znaczenie dla skryptów produkcyjnych. Ten poradnik omawia kompleksowe wzorce obsługi błędów dla skryptów Xec — od podstawowych bloków `try-catch` po zaawansowane strategie odzyskiwania sprawności.

## Podstawowa obsługa błędów {#basic-error-handling}

### Wzorzec Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Polecenia nierzucające wyjątków {#non-throwing-commands}

Użyj `.nothrow()`, aby zapobiec wyjątkom i obsłużyć błędy ręcznie:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` ma wartość `true` wyłącznie wtedy, gdy polecenie zakończyło się kodem zero i nie zostało przerwane sygnałem; gdy wynosi `false`, `result.cause` podaje zwięzłą przyczynę (`exitCode: 1` lub `signal: SIGTERM`).

## Wzorce odzyskiwania po błędach {#error-recovery-patterns}

### Ponawianie z wykładniczym wycofywaniem {#retry-with-exponential-backoff}

Twórz nowe polecenie wewnątrz każdej próby. Ponawiaj operacje, których efekty można bezpiecznie powtórzyć.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Błąd transportu po wykonaniu mutacji może pozostawić nieznany wynik. Zweryfikuj stan wynikowy przed powtórzeniem tej mutacji.

### Wzorzec bezpiecznika (Circuit Breaker) {#circuit-breaker-pattern}

Długo działający proces wywołujący może wstrzymać przyjmowanie zadań po powtarzających się awariach i sprawdzać powrót do sprawności po okresie wyciszenia. Przechowuj ten stan w usłudze nadrzędnej i rejestruj cel, którego dotyczy problem. Xec zapewnia wykonanie i anulowanie dopuszczonych poleceń. Krótko żyjący skrypt może zatrzymać się przy pierwszym niespełnionym warunku wstępnym.

### Strategia awaryjna (Fallback) {#fallback-strategy}

Alternatywny punkt końcowy musi spełniać ten sam kontrakt odczytu. Zachowaj obie przyczyny, jeśli żadne ze źródeł nie zakończy się sukcesem.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Ustrukturyzowane typy błędów {#structured-error-types}

### Własne klasy błędów {#custom-error-classes}

Dodawaj kontekst domenowy, zachowując oryginalną przyczynę błędu.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Kontekst błędów i logowanie {#error-context-and-logging}

### Opakowywanie błędów z kontekstem {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Logowanie ustrukturyzowane {#structured-logging}

Używaj współdzielonego mechanizmu oczyszczania podczas zapisywania błędów w diagnostyce.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Kontrolowana degradacja {#graceful-degradation}

### Flagi funkcji {#feature-flags}

Sprawdzaj opcjonalne warunki wstępne przed wysłaniem operacji. Zapisuj w wyniku celowo pominięte możliwości. Niespełnienie wymaganego warunku wstępnego powinno zakończyć operację błędem.

### Obsługa częściowego sukcesu {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Sprzątanie i zarządzanie zasobami {#cleanup-and-resource-management}

### Bloki Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Pula zasobów z odzyskiwaniem po błędach {#resource-pool-with-error-recovery}

Adapter SSH zarządza swoją pulą połączeń. Ponownie wykorzystuj jeden silnik oraz stabilne opcje celu, a następnie oczekuj za pomocą `await` na zwolnienie zasobów po zakończeniu pracy aplikacji będącej ich właścicielem. Wynik polecenia zawiera wyłącznie dane wykonania i nie udostępnia metody zwalniania zasobów.

## Agregacja błędów {#error-aggregation}

### Zbieranie wielu błędów {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Kompletny przykład obsługi błędów {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
