---
sidebar_position: 4
sidebar_label: "Przepływ pracy"
title: "Silnik przepływu pracy DAG"
description: "Asynchroniczne zadania ze zwalidowanymi zależnościami, przekazywaniem danych i anulowaniem"
slug: "/pl/docs/ops/workflow"
locale: "pl"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Silnik przepływu pracy {#workflow-engine}

`Workflow` wykonuje asynchroniczne zadania, przekazuje ich zwracane wartości do zadań zależnych oraz raportuje wynik każdego zadania. Przed wywołaniem jakiegokolwiek zadania weryfikuje duplikaty nazw, nieznane zależności, cykle, limity czasu oraz polityki ponowień.

## Podstawowy przepływ pracy {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` korzysta z głównego silnika wykonawczego. Szablon (template) eskejpuje podstawiane wartości; zwykły ciąg znaków stanowi zaufane źródło powłoki. Oba są asynchroniczne. Niezerowy kod wyjścia powoduje niepowodzenie zadania. W wersji 0.12.0 zastąp synchroniczne odczyty takie jak `ctx.exec(command).stdout` zapisem `(await ctx.exec(command)).stdout`.

Aby zbadać oczekiwany niezerowy kod wyjścia, przekaż zwykłe `Command` z Core z opcją `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Wszystkie polecenia uruchomione przez `ctx.exec` należą do danej próby wykonania zadania. Zakończenie czeka na wszystkie z nich, łącznie z poleceniem, którego obietnica przez przeoczenie nie została opatrzona `await`. Nieoczekiwane niepowodzenie polecenia unieważnia tę próbę; gdy błąd jest oczekiwanym rezultatem, użyj jawnego polecenia niezgłaszającego wyjątku.

## Przekazywanie danych {#data-passing}

`ctx.taskOutput(name)` zwraca wartość udanego zadania jako `unknown`. Zawęź ten typ do kontraktu współdzielonego przez te zadania. `ctx.vars` to współdzielony stan aplikacji dla danego uruchomienia; `ctx.env` udostępnia środowisko oraz zadeklarowane nadpisania. Nie zastępują one deklaracji zależności.

Nieudane zadanie blokuje swoich potomków. Niezależna gałąź może nadal zostać ukończona. Warunek `when` zwracający `false` oznacza zadanie jako pominięte bez traktowania go jako błędu.

## Wykonywanie równoległe {#parallel-execution}

Gotowe zadania z ustawieniem `parallel: true` wykonują się współbieżnie; pozostałe gotowe zadania wykonują się sekwencyjnie. Zadeklarowanie zależności zapobiega uruchomieniu zadania przed ustaleniem jego danych wejściowych.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Wykonywanie warunkowe {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Obsługa błędów {#error-handling}

### Globalny handler błędów {#global-failure-handler}

Skonfigurowana funkcja obsługi `onFailure` uruchamia się raz po zakończeniu wszystkich zadań. Posiada ona świeży, ograniczony zakres czyszczenia, dzięki czemu anulowanie pierwotnego uruchomienia nie blokuje żądanego sprzątania. Błąd tej funkcji obsługi jest zapisywany jako `failureHandlerError`; nie zastępuje pierwotnego błędu zadania.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Kontynuacja mimo błędu {#continue-on-error}

`continueOnError: true` pozwala zadaniom zależnym przejść dalej mimo niepowodzenia zadania. Jego wynik zachowuje status `status: 'failed'` z polem `continued: true`; podsumowanie nadal zlicza to niepowodzenie. Całe uruchomienie może zakończyć się sukcesem mimo tych jawnie tolerowanych błędów. Anulowanie nigdy nie jest traktowane jako tolerowany błąd.

### Ponawianie {#retry}

`retry` oznacza maksymalną liczbę prób, wliczając pierwszą. Ponowna próba rozpoczyna się dopiero po zakończeniu poprzedniego wywołania zwrotnego i jego poleceń. Ustawiaj tę opcję wyłącznie dla operacji, które można bezpiecznie powtarzać.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Anulowanie {#cancellation}

Przekaż `signal` do `run`. Polecenia Core dziedziczą ten sygnał oraz limit czasu próby. Zadania funkcyjne muszą przekazywać `ctx.signal` do własnych zadań asynchronicznych i kończyć czyszczenie przed powrotem. Przekroczenie limitu czasu nie powoduje zniknięcia niedokończonego kodu JavaScript: mechanizm uruchomieniowy czeka na zakończenie wywołania zwrotnego i nie rozpoczyna ponownej próby, dopóki ono nadal działa.
