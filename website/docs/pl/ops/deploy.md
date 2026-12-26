---
sidebar_position: 2
sidebar_label: "Wdrażanie"
title: "Silnik wdrażania"
description: "Jawne hooki wdrażania, współbieżność celów, weryfikacja i odzyskiwanie"
slug: "/pl/docs/ops/deploy"
locale: "pl"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Silnik wdrażania {#deployment-engine}

`Deployer` koordynuje hooki dla listy identyfikatorów celów. Hooki wykonują wdrożenie oraz ewentualne przełączenie ruchu. Sama nazwa celu nie wybiera połączenia SSH: `ctx.exec` wykonuje się lokalnie, chyba że jego `Command` jawnie wskazuje adapter.

## Podstawowe użycie {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` w tym przykładzie jest własnym poleceniem wdrażającym aplikacji. Xec odpowiada za transport, anulowanie i wyniki wykonania; aplikacja definiuje sposób aktywacji wydania.

## Strategie {#strategies}

| Strategia | Harmonogramowanie |
| --- | --- |
| `rolling` | Maksymalnie `maxConcurrent` celów; domyślny limit to jeden. |
| `canary` | Najpierw jeden cel, weryfikacja, a następnie wdrożenie na pozostałych celach. |
| `all-at-once` | Uruchomienie wszystkich celów współbieżnie. |
| `blue-green` | Takie samo współbieżne harmonogramowanie hooków; aprowizacja i przełączanie ruchu pozostają jawną odpowiedzialnością hooków. |

Pole `strategy` jest wymagane. Z włączoną opcją `abortOnFirstFailure` harmonogramowanie `rolling` przestaje przyjmować nowe cele po błędzie, ale oczekuje na wszystkie cele będące w trakcie wykonywania. Cele, których nie próbowano wdrożyć, są zapisywane z `skipped: true` i `success: false`.

## Kontrole kondycji {#health-checks}

Skonfigurowana kontrola kondycji uruchamia się po hooku `deploy`, chyba że zastąpi ją niestandardowy hook `verify`. Jeśli podano zarówno URL, jak i polecenie, oba muszą zakończyć się sukcesem. `retries` zlicza próby; `interval` to opóźnienie między nieudanymi próbami.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` jest zaufanym lokalnym kodem źródłowym powłoki. Nieujęty w cudzysłów symbol zastępczy `{{target}}` jest zastępowany argumentem zacytowanym dla powłoki. Nie otaczaj tego symbolu dodatkowymi cudzysłowami powłoki. W przypadku bardziej złożonych kontroli preferuj `verify` oraz zwykły szablon `ctx.exec` lub dosłowny wektor argumentów.

## Hooki {#hooks}

| Hook | Kiedy |
| --- | --- |
| `beforeDeploy` | Przed wdrożeniem celu. |
| `deploy` | Wymagana akcja wdrożenia. |
| `verify` | Opcjonalna weryfikacja; zwrócenie false oznacza błąd celu. |
| `afterDeploy` | Po pomyślnej weryfikacji. |
| `rollback` | Jawne odzyskiwanie po błędzie celu. |
| `onError` | Obsługa błędu po zakończeniu odzyskiwania. |

Kontekst zawiera `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` i `log()`. Szablony zabezpieczają podstawiane dane znakami ucieczki. Polecenia w postaci ciągów znaków pozostają obsługiwane jako zaufane źródło powłoki. Obie formy zwracają obietnicę głównego `ExecutionResult` i odrzucają ją przy nieoczekiwanym niezerowym kodzie wyjścia.

Wszystkie uruchomione polecenia `ctx.exec` są dołączane (joined) przed zakończeniem operacji hooka. Użyj `Command` z `throwOnNonZeroExit: false` dla oczekiwanego niezerowego wyniku. `env` oraz `cwd` w konfiguracji wdrożenia mają zastosowanie do lokalnych poleceń hooków.

## Wycofywanie (Rollback) {#rollback}

Błąd celu wywołuje skonfigurowany hook `rollback` dopiero po zakończeniu pierwotnej operacji. Odzyskiwanie otrzymuje nowy, ograniczony zakres anulowania. `rolledBack: true` oznacza, że ten hook zakończył się pomyślnie; `rollbackError` oraz `handlerError` ujawniają błędy odzyskiwania lub obsługi błędów.

Jawna metoda `deployer.rollback()` ponownie wdraża ostatnią znaną dobrą wersję przez hooki wdrożenia. Po udanym wdrożeniu jest to poprzednia udana wersja; po nieudanym wdrożeniu jest to ostatnia udana wersja. Historia wersji znajduje się w pamięci, a nieudane pierwsze wdrożenie nie ma żadnej znanej dobrej wersji do przywrócenia.

## Wynik {#result}

`success` wymaga pomyślnych wyników dla każdego celu. `targets` zachowuje skonfigurowaną kolejność i zawiera pola błędu, czasu trwania oraz odzyskiwania. `summary` zlicza łączną liczbę celów, cele zakończone sukcesem, błędy oraz udane hooki wycofania.

## Anulowanie {#cancellation}

`deploy(version, { signal })` oraz `rollback({ signal })` przyjmują `AbortSignal`. Polecenia Core dziedziczą anulowanie oraz limit czasu przypadający na cel (`timeout`, domyślnie pięć minut). Niestandardowe hooki muszą przekazywać `ctx.signal` do pracy asynchronicznej. Operacja oczekuje na zakończenie czyszczenia hooka i natywnego polecenia; nie zwraca sukcesu, dopóki nadal działają.
