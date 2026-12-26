---
sidebar_position: 2
title: "Obsługa błędów"
description: "Klasyfikuj błędy poleceń, zachowuj wyniki i weryfikuj odzyskiwanie"
slug: "/pl/docs/guides/advanced/error-handling"
locale: "pl"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Obsługa błędów {#error-handling}

## Problem {#problem}

Polecenie może zakończyć się niepowodzeniem przed uruchomieniem, zwrócić kod
błędu, przekroczyć limit czasu lub utracić połączenie po zmianie stanu zdalnego.
Zarejestruj zaobserwowany wynik i pozwól aplikacji zdecydować, które operacje
można bezpiecznie powtórzyć.

Diagnostyka CLI zachowuje zagnieżdżone wyjaśnienia `Error.cause` oraz błędy
równoległe z `AggregateError`. Wyjście tekstowe pokazuje je bez konieczności
włączania trybu szczegółowego; formaty JSON i YAML zawierają tablicę `causes`.
Oba formaty stosują to samo maskowanie poświadczeń. Referencje cykliczne są
deduplikowane; limit 32 przyczyn jest jawnie raportowany, gdy kolejne wpisy
zostaną pominięte.

## Wymagania wstępne {#prerequisites}

- CLI Xec oraz jego publiczne pakiety
- Obietnice JavaScript oraz składnia `async`/`await`
- Specyficzna dla aplikacji kontrola kondycji (health check) i procedura
  odzyskiwania dla wdrożeń

## Rozwiązanie {#solution}

### Krok 1: Podstawowa obsługa błędów {#step-1-basic-error-handling}

Xec domyślnie odrzuca niezerowe kody wyjścia. `CommandError` udostępnia wynik
nieudanego polecenia. `ExecutionError.kind` klasyfikuje także błędy transportu
i cyklu życia.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

W przypadku spodziewanego niezerowego kodu wyjścia jawnie zbadaj wynik.
`.nothrow()` nadal pozwala błędom transportu na odrzucenie obietnicy.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Krok 2: Kontekst i wzbogacanie błędów {#step-2-error-context-and-enrichment}

Dołącz oryginalny błąd jako `cause`. Ogranicz ustrukturyzowany kontekst do pól
potrzebnych operatorowi, takich jak identyfikator operacji oraz celu.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

Pole `cause` zachowuje typ błędu Xec oraz sklasyfikowany wynik. Unikaj
serializowania całej konfiguracji lub środowiska, ponieważ mogą one zawierać
poświadczenia.

### Krok 3: Obsługa błędów wykonania zdalnego {#step-3-remote-execution-error-handling}

Użyj własnego limitu czasu polecenia oraz współdzielonego pomocnika `parallel`.
Wyniki zachowują kolejność wejściową, w tym błędy zwrócone przed ukończeniem
polecenia.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Błąd typu `outcome-unknown` wymaga odczytania trwałego stanu aplikacji zdalnej
przed ponowieniem mutacji. Sam błąd połączenia nie może potwierdzić, czy
operacja zdalna odniosła skutek.

### Krok 4: Transakcyjne odzyskiwanie po błędach {#step-4-transaction-style-error-recovery}

W przypadku operacji, które to obsługują, użyj mechanizmu transakcji bazy
danych. Poniższe pliki migracji PostgreSQL muszą zawierać kod SQL zgodny z
transakcjami. `ON_ERROR_STOP` sprawia, że błąd SQL powoduje niepowodzenie
polecenia, a `--single-transaction` utrzymuje oba pliki w jednej transakcji.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Operacje obejmujące wiele usług wymagają jawnego odzyskiwania. Zdefiniuj
poprzednią wersję, procedurę jej przywracania oraz krok weryfikacji w kontrakcie
wdrożeniowym aplikacji. Zachowaj błędy zarówno z próbowanej operacji, jak i z
odzyskiwania. Ten wrapper przyjmuje te procedury od wywołującego.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Używaj tego wrappera tylko wtedy, gdy aplikacja potrafi ustalić wynik
nieudanej operacji i obsługuje zadeklarowane odzyskiwanie. Zachowuj trwały
zapis wdrożenia oraz wszelkie kopie zapasowe wymagane przez tę procedurę. W
przypadku strategii wielocelowych użyj współdzielonego API wdrożeniowego:
[Operacje wdrożeniowe](../../ops/deploy.md).

### Krok 5: Agregacja i raportowanie błędów {#step-5-error-aggregation-and-reporting}

Silnik już emituje ustrukturyzowane zdarzenia poleceń. Zasubskrybuj je raz i
przekazuj dalej wyłącznie pola wymagane przez Twój backend logowania.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Dobre praktyki {#best-practices}

- Oczekuj (await) na każdą operację i jej sprzątanie przed zakończeniem skryptu.
- Podejmuj decyzje o sposobie odzyskiwania na podstawie kodów wyjścia, sygnałów
  oraz `FailureKind`.
- Ponawiaj polecenia tylko do odczytu lub idempotentne z ograniczoną polityką
  ponowień.
- Zweryfikuj przywrócony stan przed zapisaniem odzyskiwania jako zakończonego.
- Nie umieszczaj sekretów w polach kontekstu i korzystaj ze współdzielonej
  granicy maskowania.

## Częste pułapki {#common-pitfalls}

Ciąg polecenia przechowywany w zmiennej należy przekazać do `$.exec(command)`.
Tagowana interpolacja reprezentuje argument. W miarę możliwości buduj dynamiczne
polecenia z zaufanego pliku wykonywalnego oraz osobnych argumentów.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Rozwiązywanie problemów {#troubleshooting}

### Problem: Powtarzanie tego, co błąd już komunikuje {#issue-restating-what-the-error-already-says}

Komunikat błędu zawiera informację o niepowodzeniu polecenia oraz miejscu
wywołania. Inspekcjonuj poszczególne pola na potrzeby decyzji, a do diagnostyki
wypisuj sam komunikat.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problem: Ręcznie pisana współbieżność dla prostego fan-outu {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` ogranicza współbieżność wykonania i zbiera zarówno wyniki sukcesów,
jak i błędów.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problem: Błędy bez kontekstu {#issue-errors-without-context}

Przechwytuj błędy w oczekiwanym (`await`) punkcie wejścia. Odrzucona operacja
najwyższego poziomu powinna pozostawić kod wyjścia wskazujący błąd po
oczekiwaniu na sprzątanie.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problem: Utracone szczegóły błędu {#issue-lost-error-details}

Dodając komunikat na poziomie operacji, używaj standardowego pola `cause`.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problem: Obsługa limitów czasu {#issue-timeout-handling}

Przypnij limit czasu bezpośrednio do polecenia, aby to adapter był
odpowiedzialny za zakończenie procesu i potwierdzenie tego faktu. Limit czasu na
niepowiązanej obietnicy pozostawia proces uruchomiony w tle.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problem: Wycieki zasobów {#issue-resource-leaks}

Zwalniaj posiadany silnik w bloku `finally`. Zamykaj zasoby uzyskane z API
danego celu, takie jak tunele, w tym samym zakresie, w którym zostały utworzone.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Powiązane przewodniki {#related-guides}

- [Debugowanie](../development/debugging.md)
- [Testowanie](../automation/testing.md)
- [Bezpieczeństwo](./security.md)
