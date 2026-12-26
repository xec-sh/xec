---
sidebar_label: "Koncepcja"
title: "Koncepcja adapterów"
description: "Wspólne wykonywanie poleceń, cykl życia i wyniki w środowiskach Xec"
slug: "/pl/docs/core/execution-engine/adapters/concept"
locale: "pl"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Koncepcja adapterów {#adapter-concept}

Adapter łączy silnik wykonania ze środowiskiem docelowym. Polecenia zachowują wspólny kontrakt wyniku, anulowania oraz diagnostyki, podczas gdy każdy adapter odpowiada za transport i cykl życia procesu wymagany przez jego cel.

## Architektura systemu adapterów {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Klasa bazowa adaptera {#base-adapter-class}

`BaseAdapter` to wewnętrzna implementacja współdzielona przez konkretne adaptery. Scala domyślne ustawienia poleceń, tworzy wyniki, maskuje dane w diagnostyce oraz zapewnia obsługę strumieni. Publiczny pakiet eksportuje silnik oraz konkretne klasy adapterów. Do zwykłego wykonywania poleceń należy konfigurować silnik.

### Konfiguracja adaptera {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Cykl życia wykonania {#execution-lifecycle}

### 1. Wybór adaptera {#1-adapter-selection}

Wybierz środowisko za pomocą jego interfejsu API celu lub typowanych opcji adaptera w poleceniu. Zwykłe wywołanie `$` korzysta z adaptera lokalnego.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Przygotowanie polecenia {#2-command-preparation}

Wartości ustawiane dla pojedynczego polecenia nadpisują ustawienia domyślne. Metody konfiguracyjne zwracają cel z żądanymi ustawieniami i zachowują współdzielone zasoby adaptera.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Wykonanie {#3-execution}

Silnik wywołuje wybrany adapter z poleceniem, argumentami i opcjami wykonania. W przypadku lokalnego pliku wykonywalnego ustawienie `shell: false` zachowuje argumenty jako oddzielne wartości.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Przetwarzanie wyniku {#4-result-processing}

Każde zakończone polecenie zwraca `ExecutionResult`. Jego właściwość `ok` uwzględnia zarówno kod wyjścia, jak i sygnał zakończenia.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Typy adapterów {#adapter-types}

### LocalAdapter {#localadapter}

Adapter lokalny zarządza procesem systemu operacyjnego i jego standardowymi strumieniami.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Cele SSH obsługują ponowne wykorzystanie połączeń, zweryfikowaną tożsamość hostów, przesyłanie plików oraz tunele. Aplikacja powinna powiązać poświadczenia oraz politykę weryfikacji hosta ze skonfigurowanym celem.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Cel kontenerowy wykonuje polecenia wewnątrz istniejącego kontenera. Płynne (fluent) API dla Dockera udostępnia również operacje cyklu życia usług i budowania obrazów.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Powiąż kontekst klastra oraz przestrzeń nazw razem z podem. Operacje na podzie współdzielą ten cel pomiędzy poleceniami, logami, kopiowaniem plików i przekierowaniem portów.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Zdalny Docker (przez kompozycję SSH) {#remote-docker-via-ssh-composition}

Wykonuj polecenia Dockera na zdalnym hoście za pośrednictwem jego celu SSH.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Wspólne możliwości adapterów {#common-adapter-capabilities}

### Przetwarzanie strumieniowe {#stream-processing}

Dołącz funkcje zwrotne dla wyjścia przed uruchomieniem polecenia. Obietnica pozostaje możliwa do oczekiwania przez `await` i zachowuje końcowy wynik wykonania.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Maskowanie danych wrażliwych {#sensitive-data-masking}

Zarejestruj poświadczenia, które mogą pojawić się w nieoznaczonym wyjściu. Wspólna warstwa graniczna wykorzystuje zarejestrowane wartości oraz rozpoznane wzorce poświadczeń w komunikatach diagnostycznych.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Obsługa limitów czasu {#timeout-handling}

Adapter odpowiada za termin wykonania polecenia, anulowanie i raportowanie zakończenia.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Zdarzenia adaptera {#adapter-events}

Subskrybuj typowane zdarzenia na silniku.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Tworzenie własnego adaptera {#creating-your-own-adapter}

Publiczna metoda `registerAdapter` przyjmuje kontrakt adaptera zdefiniowany przez silnik. `BaseAdapter` pozostaje obecnie wewnętrzny, dlatego zewnętrzne implementacje potrzebują publicznego kontraktu rozszerzeń, zanim będą mogły dziedziczyć jego chronione zachowanie. W przypadku celu posiadającego klienta wiersza poleceń użyj istniejącej ścieżki wykonania lokalnego lub SSH. Nowe adaptery tworzone wewnątrz pakietu muszą zachowywać obsługę anulowania, dokładne wyniki poleceń, maskowanie poświadczeń i zwalnianie własnych zasobów poprzez wspólną implementację.

## Zarządzanie zasobami {#resource-management}

### Pule połączeń {#connection-pools}

Jeden adapter SSH zarządza własną pulą. Polecenia kierowane do kompatybilnych ustawień hosta, konta i poświadczeń ponownie wykorzystują tę pulę. Jej limity należy skonfigurować przy tworzeniu silnika.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Leniwa inicjalizacja {#lazy-initialization}

Utworzenie kontekstu celu opisuje miejsce docelowe operacji. Połączenie jest pozyskiwane w momencie uruchomienia polecenia lub operacji na celu. Zaczekaj za pomocą `await` na zakończenie wszystkich prac, a następnie zwolnij silnik będący właścicielem zasobów, aby jego zasoby transportowe mogły zostać zamknięte.

## Obsługa błędów {#error-handling}

### Typy błędów {#error-types}

W decyzjach dotyczących odzyskiwania po błędach używaj wyeksportowanych klas błędów oraz `ExecutionError.kind`. Zdalna operacja może mieć nieznany wynik, jeśli połączenie zostanie utracone po rozpoczęciu wykonania.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Strategie obsługi {#handling-strategies}

Polecenia gotowości tylko do odczytu mogą korzystać ze wspólnego, ograniczonego API ponawiania prób. Przed podjęciem kolejnej próby operacji zmieniającej stan zweryfikuj jej trwały rezultat.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Wydajność {#performance}

### Metryki adaptera {#adapter-metrics}

Zbieraj pomiary poleceń ze zdarzeń silnika oraz pomiary puli ze zdarzenia metryk SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optymalizacje {#optimizations}

Ponownie wykorzystuj silnik, ograniczaj równoległość do dostępnych zasobów i utrzymuj wyjście w granicach zadeklarowanego limitu bufora. Buforuj wyłącznie te obserwacje, których ponowne użycie jest poprawne z punktu widzenia stanu aplikacji i wymagań co do aktualności danych.

## Podsumowanie {#conclusion}

Wspólny kontrakt wykonania pozwala aplikacjom wybierać środowisko docelowe przy zachowaniu typowanych wyników, kontroli nad cyklem życia zasobów i diagnostyki. Komponuj operacje za pomocą tego kontraktu, a logikę odzyskiwania specyficzną dla aplikacji utrzymuj na jej granicy.
