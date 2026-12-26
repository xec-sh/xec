---
title: "Testowanie poleceń"
description: "Weryfikuj dynamiczne polecenia za pomocą Vitest, publicznych interfejsów API Xec oraz rzeczywistego CLI"
slug: "/pl/docs/commands/custom/command-testing"
locale: "pl"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Testowanie poleceń {#command-testing}

Testuj logikę aplikacji za pomocą Vitest, a następnie wywołaj zainstalowane CLI, aby zweryfikować wykrywanie poleceń, parsowanie argumentów, wyjście oraz kod zakończenia. Pakiet `@xec-sh/testing` dostarcza jednorazowe środowiska testowe (fixtures) dla SSH i Kubernetes oraz wykrywanie plików binarnych. Nie eksportuje on mocków poleceń, `createTestConfig`, `captureOutput` ani zamiennego launchera testów.

## Dokumentacja implementacji {#implementation-reference}

Publiczne eksporty znajdują się w pliku `packages/testing/src/index.ts`. Własny test CLI `apps/xec/test/globals-parity.test.ts` pokazuje sposób testowania zbudowanego punktu wejścia. Aplikacje powinny testować swój publiczny kontrakt `.xec/commands` bez importowania prywatnych klas poleceń CLI.

## Architektura testowania {#testing-architecture}

### Struktura testów {#test-structure}

Skonfiguruj [rejestr projektu](../../introduction/installation.md#project-installation) i zainstaluj pakiet pomocniczy wraz z wymaganym launcherem testów Vitest.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Launcher wymaga Node `^22.12.0 || ^24.0.0 || >=26.0.0`; uruchomienie Xec CLI wymaga również Node 22.18 lub nowszego. Przykłady umieszczaj w zwykłych plikach `*.test.ts`.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Testowanie jednostkowe {#unit-testing}

### Testowanie logiki poleceń {#testing-command-logic}

Utrzymuj logikę parsowania i reguły biznesowe w funkcjach aplikacji. Testuj ich obserwowalne wyniki lub błędy; unikaj kopiowania implementacji do asercji.

### Mockowanie zależności {#mocking-dependencies}

Wstrzykuj zależności aplikacji, gdy potrzebna jest izolacja. Mockuj rzeczywisty wywoływalny kontrakt, zamiast wymyślać metody na `$` lub fałszywy cel Xec.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Testowanie integracyjne {#integration-testing}

### Testowanie z rzeczywistym wykonaniem {#testing-with-real-execution}

`describeSSH` wybiera nazwane środowisko testowe, uruchamia je w razie potrzeby i rejestruje hooki cyklu życia Vitest. Poniższy przykład jest testem integracyjnym: wymaga Dockera i używa środowiska `alpine-apk` z pakietu pomocniczego.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Testowanie z Dockerem {#testing-with-docker}

`dockerManager` zarządza nazwanymi środowiskami kontenerów SSH z pakietu; nie jest to ogólny konstruktor `DockerTestContainer`. W przypadku kontenerów aplikacji wywołuj zwykłe API Dockera w Xec i zarządzaj dokładnie tymi zasobami, które utworzył Twój test.

Wyłączony zestaw testów lub niedostępny Docker może zostać pominięty przez `describeSSH`. Sprawdzaj liczbę pominięć w launcherze testów: pominięty test integracyjny nie stanowi dowodu na działanie warstwy transportowej. `SKIP_SSH_DOCKER_TESTS=true` jawnie wyłącza te środowiska. Domyślnie są one zachowywane do ponownego użycia; `STOP_CONTAINERS_AFTER_TESTS=true` wymusza czyszczenie środowisk uruchomionych przez tego menedżera.

## Narzędzia testowe {#test-utilities}

### Pomocniki konfiguracji {#configuration-helpers}

Używaj publicznego typu `Configuration` dla środowisk testowych aplikacji. Podczas testowania rzeczywistego CLI zapisuj prywatny plik `.xec/config.yaml` i ustaw katalog roboczy na ten prywatny projekt. Nie kieruj czyszczenia środowisk testowych na aktywny projekt programisty.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Mockowe cele {#mock-targets}

Preferuj publiczny adapter mockujący z Core do testów polityki wykonywania, a do testowania zachowania warstwy transportowej używaj rzeczywistych, odizolowanych celów. Mock nie jest w stanie zweryfikować sprawdzania kluczy hosta SSH, zdalnego anulowania ani zachowania rzeczywistych plików.

### Przechwytywanie wyjścia {#output-capture}

Przechwytuj stdout/stderr procesu potomnego na granicy CLI. Ten przykład odnajduje CLI zainstalowane w projekcie testowym i uruchamia wyłącznie lokalne wyrażenie:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Testowanie błędów {#error-testing}

### Testowanie warunków błędów {#testing-error-conditions}

Weryfikuj zarówno samo odrzucenie (rejection), jak i jego przyczynę. W przypadku błędów, które celowo zwracają `ExecutionResult`, sprawdzaj `exitCode`, `stderr` oraz `cause`. Użycie `.nothrow()` nie oznacza, że polecenie zakończyło się sukcesem.

### Weryfikacja kodu zakończenia {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Testowanie flag {#flag-testing}

### Testowanie flag poleceń {#testing-command-flags}

Przetestuj publiczne polecenie z argumentami poprawnymi, brakującymi oraz nieprawidłowymi. Sprawdź, czy `--help` opisuje zarejestrowane opcje. W przypadku `--dry-run` upewnij się, że zamierzony efekt uboczny aplikacji nie wystąpił; samo wypisanie planu nie dowodzi działania w trybie próbnym.

## Testowanie wydajności {#performance-testing}

### Testowanie wydajności poleceń {#testing-command-performance}

Mierz powtarzane wykonania za pomocą `performance.now()` w odizolowanym benchmarku. Unikaj ścisłych progów czasu rzeczywistego w zestawie testów jednostkowych uruchamianych współbieżnie.

### Testowanie zużycia pamięci {#memory-usage-testing}

Monitoruj pamięć podczas długotrwałego obciążenia i poczekaj na zakończenie czyszczenia przed porównaniem zatrzymanych zasobów. Pojedyncza różnica w `process.memoryUsage()` nie dowodzi wycieku pamięci.

## Pokrycie testami {#test-coverage}

### Wymagania dotyczące pokrycia {#coverage-requirements}

Obejmij testami sukces, odrzucone dane wejściowe, błąd polecenia oraz anulowanie. Testy transportu wymagają również precyzyjnego wyboru celu, ukończenia strumieni oraz czyszczenia posiadanych zasobów.

### Raporty pokrycia {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Konfiguracja pokrycia {#coverage-configuration}

Używaj wersji dostawcy pokrycia kompatybilnej z zainstalowaną wersją Vitest. Oddzielaj pokrycie testów jednostkowych od dowodów dla rzeczywistego zachowania SSH, Dockera lub Kubernetes.

## Dobre praktyki {#best-practices}

### Organizacja testów {#test-organization}

Izoluj środowiska testowe w ramach pojedynczego uruchomienia i dopilnuj, aby wszyscy właściciele procesów oczekiwali na ich zakończenie. Przetestuj standardową ścieżkę publiczną przynajmniej raz zamiast wywoływać wyłącznie kod wewnętrzny.

### Dane testowe {#test-data}

Używaj syntetycznych poświadczeń i małych zestawów danych testowych. Nigdy nie używaj produkcyjnych baz danych, sekretów ani nazw kontenerów w testach czyszczących zasoby.

### Testowanie asynchroniczne {#async-testing}

Oczekuj na każdą operację i obietnicę czyszczenia. Podpinaj obsługę odrzuceń do strumieni i długotrwałych procesów natychmiast, a nie po zakończeniu niezwiązanej operacji.

## Typowe wzorce testowania {#common-testing-patterns}

### Testy parametryzowane {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Testowanie migawek (snapshot) {#snapshot-testing}

Twórz migawki stabilnych, widocznych dla użytkownika planów lub tekstów pomocy. Wykluczaj losowe identyfikatory, znaczniki czasu i sekrety; bezpośrednio sprawdzaj ważne pola statusu i celu.

### Wzorce spy i mock {#spy-and-mock-patterns}

Przywracaj obiekty spy z Vitest po każdym teście. Używaj mocków do weryfikacji granicy integracji, a jednocześnie zachowuj rzeczywisty test CLI lub warstwy transportowej dla zachowania stojącego za tą granicą.

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

- Niezdefiniowane `describe` lub `it`: zaimportuj je z `vitest` w pliku testowym.
- Brakujące środowisko testowe: sprawdź dostępność Dockera oraz powód pominięcia w launcherze testów.
- Zawieszający się zestaw testów: sprawdź nieoczekiwane strumienie, procesy potomne i obietnice czyszczenia.
- Zaimportowano `@xec-sh/testing` poza launcherem: uruchom plik za pomocą Vitest.

### Strategie debugowania {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Powiązane tematy {#related-topics}

- [Tworzenie poleceń](./creating-commands.md)
- [Struktura poleceń](./command-structure.md)
- [Dokumentacja CLI](../cli-reference.md)
