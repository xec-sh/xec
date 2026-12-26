---
title: "Dokumentacja API"
description: "Pełna dokumentacja API dla pakietów podstawowych oraz CLI narzędzia Xec"
slug: "/pl/docs/api"
locale: "pl"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Dokumentacja API {#api-reference}

## Przegląd {#overview}

Pełna dokumentacja API dla ekosystemu Xec, obejmująca podstawowy silnik wykonywania (`@xec-sh/core`) oraz pakiet CLI (`@xec-sh/cli`).

## Struktura pakietów {#package-structure}

### @xec-sh/core {#xec-shcore}
Podstawowy silnik wykonywania zapewniający uniwersalne uruchamianie poleceń w różnych środowiskach.

- [API silnika wykonywania](./execution-engine.md) - Główny interfejs wykonywania
- [API Process Promise](./process-promise.md) - Wyniki wykonywania poleceń
- [Dokumentacja typów](./types.md) - Definicje typów TypeScript

### @xec-sh/ssh {#xec-shssh}
Protokół SSH, zaufanie do kluczy hosta, połączenia, kanały, SFTP i tunele. Pakiet Core używa
tego pakietu w swoim adapterze SSH; zaimportuj go bezpośrednio, gdy potrzebujesz połączenia
lub kanału zamiast orkiestracji poleceń.

- [Przegląd SSH](../ssh/overview.md) - własność połączeń i przykłady
- [Bezpieczeństwo](../ssh/security.md) - zaufanie, kryptografia i limity
- [Porównanie z ssh2](../ssh/comparison.md) - zakres i różnice w API

### @xec-sh/ops {#xec-shops}
Biblioteka operacji, nad którą CLI stanowi cienką warstwę — wdrożenia, potoki,
przepływy pracy, kontrole kondycji, wykrywanie celów i sekrety.

- [Operacje](../ops/index.md) - przegląd i punkty wejścia
- [Wdrożenia](../ops/deploy.md), [Potoki](../ops/pipeline.md), [Przepływy pracy](../ops/workflow.md)
- [Kontrola kondycji](../ops/health.md), [Wykrywanie](../ops/discovery.md), [Sekrety](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Interfejs wiersza poleceń dla Xec.

- [System poleceń](../commands/overview.md) - Przegląd systemu poleceń
- [Dokumentacja CLI](../commands/cli-reference.md) - Pełna dokumentacja CLI
- [Konfiguracja](../configuration/overview.md) - Zarządzanie konfiguracją

### @xec-sh/loader {#xec-shloader}
Ładowanie skryptów: transformacja TypeScript, mechanizm rozwiązywania modułów, REPL oraz
tryb obserwacji. Używany za pośrednictwem `xec run`; można go także importować bezpośrednio.

- [Pierwszy skrypt](../scripting/basics/first-script.md) - uruchamianie skryptów
- [Konfiguracja TypeScript](../scripting/basics/typescript-setup.md) - typy dla zmiennych globalnych

### @xec-sh/kit {#xec-shkit}
Interfejs terminalowy: monity, wskaźniki postępu, tabele, paski postępu i kolory. Dostępny dla
skryptów jako globalny obiekt `kit`.

- [Kit](../kit/index.md) - komponenty i użycie

### @xec-sh/testing {#xec-shtesting}
Narzędzia testowe — zarządzanie środowiskami Docker, klastrami kind, funkcjami pomocniczymi SSH. Brak
zależności uruchomieniowych; wykorzystywany wyłącznie przez zestawy testów.

Zobacz [Architekturę](../introduction/architecture.md), aby dowiedzieć się, jak te pakiety zależą od siebie nawzajem.

## Eksporty główne {#core-exports}

### Główna funkcja (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` przyjmuje łańcuch znaków `[user@]host[:port]` albo obiekt opcji
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` przyjmuje łańcuch znaków
`[namespace/]pod[:container]` albo obiekt opcji
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` przyjmuje nazwę kontenera
jako łańcuch znaków, obiekt opcji albo brak argumentów, co zwraca
płynne API Dockera zamiast silnika powiązanego z celem.

### Wykonywanie programowe {#programmatic-execution}

`$.run` i `$.raw` to tagowane szablony literałów. Wywoływanie ich jako zwykłych funkcji
(`$.run('echo hello')`) jest odrzucane przed wykonaniem. Użyj `$.exec()` dla
zaufanego tekstu polecenia oraz obiektu `Command` dla jawnych argumentów pliku wykonywalnego.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Definicje typów {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Szybka dokumentacja {#quick-reference}

### Metody wykonywania {#execution-methods}

| Metoda | Opis | Zwraca |
|--------|------|--------|
| `` $`command` `` | Wykonywanie za pomocą literału szablonowego | `ProcessPromise` |
| `$.execute(command)` | Wykonanie obiektu `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Kontekst wykonania SSH (skrótowy łańcuch znaków lub opcje) | `SSHExecutionContext` |
| `$.docker(container)` | Kontekst wykonania Docker (nazwa kontenera lub obiekt opcji) | `ExecutionEngine` |
| `$.docker()` | Płynne API Dockera | `DockerFluentAPI` |
| `$.k8s(target?)` | Kontekst wykonania Kubernetes (skrótowy łańcuch znaków, opcje lub pusty) | `K8sExecutionContext` |
| `$.local()` | Lokalny kontekst wykonania | `ExecutionEngine` |
| `$.with(config)` | Pochodny silnik z połączoną konfiguracją | `ExecutionEngine` |

### Metody ProcessPromise {#processpromise-methods}

| Metoda | Opis | Zwraca |
|--------|------|--------|
| `.pipe(target)` | Przekierowanie wyjścia do polecenia, strumienia lub funkcji | `ProcessPromise` |
| `.nothrow()` | Nie zgłaszaj wyjątku przy niezerowym kodzie wyjścia | `ProcessPromise` |
| `.quiet()` | Wyciszenie wyjścia | `ProcessPromise` |
| `.timeout(ms, signal?)` | Ustawienie limitu czasu | `ProcessPromise` |
| `.signal(abortSignal)` | Dołączenie AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Ustawienie katalogu roboczego | `ProcessPromise` |
| `.env(vars)` | Ustawienie zmiennych środowiskowych | `ProcessPromise` |
| `.shell(shell)` | Wybór powłoki (łańcuch znaków lub wartość logiczna) | `ProcessPromise` |
| `.interactive()` | Dziedziczenie stdio dla poleceń interaktywnych | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Przekierowanie strumieni wyjściowych | `ProcessPromise` |
| `.cache(options?)` | Buforowanie wyniku | `ProcessPromise` |
| `.kill(signal?)` | Zakończenie procesu | `void` |
| `.text()` | Pobranie przyciętego tekstu wyjściowego | `Promise<string>` |
| `.json()` | Parsowanie wyjścia JSON | `Promise<T>` |
| `.lines()` | Pobranie wierszy wyjścia | `Promise<string[]>` |
| `.buffer()` | Pobranie wyjścia jako `Buffer`, zakodowanego ponownie z tekstu | `Promise<Buffer>` |

`stdin` jest właściwością (`NodeJS.WritableStream`), a nie metodą. Obiekt
`ProcessPromise` jest również asynchronicznie iterowalny, strumieniując wiersze na bieżąco,
zamiast czekać na zakończenie polecenia: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` koduje ponownie już zdekodowany ciąg `stdout`, więc
nie jest bezpieczne dla danych binarnych; zamiast tego wywołaj `.buffer()` na oczekiwanym
obiekcie `ExecutionResult` (`(await $`cmd`).buffer()`), aby uzyskać dokładne bajty
zapisane przez polecenie.

### Typy opcji adapterów {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Obiekt Command {#command-object}

`$.execute()` przyjmuje obiekt `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Obsługa błędów {#error-handling}

### Typy błędów {#error-types}

Klasy błędów eksportowane przez `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Przyczyna niepowodzenia {#why-a-failure-failed}

Każdy `ExecutionError` zawiera właściwość `kind` — stabilną, czytelną maszynowo
klasyfikację — oraz flagę `recoverable`. Rozgałęziaj logikę na ich podstawie zamiast na podstawie
treści komunikatu, która zmienia się między wersjami i narzędziami.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` przyjmuje jedną z wartości: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch` lub `unknown`. Tylko `connection-lost` i
`connection-refused` są zgłaszane jako `recoverable` — ponawianie odrzuconych
poświadczeń lub brakującego kontenera jedynie powiela błąd, a klucz hosta,
który przestał odpowiadać zapisanemu kluczowi, nigdy nie powinien być ponawiany automatycznie,
ponieważ druga strona może być podszywającym się hostem.

`classifyFailure(error)` stosuje te same reguły do dowolnej rzuconej wartości, w tym
surowego ciągu stderr z narzędzia wywołanego bezpośrednio przez powłokę.

### Wzorzec Result {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Zaawansowane użycie {#advanced-usage}

### Ponowne użycie połączeń SSH {#ssh-connection-reuse}

Adapter SSH automatycznie buforuje połączenia w puli — wielokrotne polecenia kierowane do
tego samego hosta ponownie używają jednego połączenia. Nie ma osobnego obiektu puli do
zarządzania:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Przetwarzanie strumieni {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Wykonywanie równoległe {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` uruchamia wszystkie polecenia naraz. `parallel()` dodaje limit
współbieżności i sortuje polecenia na `succeeded` i `failed` według kodu wyjścia, dzięki czemu
niepowodzenie oznaczone przez `.nothrow()` trafia do `failed` jako `ExecutionResult`, zamiast
odrzucać całą partię:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Powiązana dokumentacja {#related-documentation}

- [Silnik wykonywania](./execution-engine.md) - Szczegółowe API silnika
- [Process Promise](./process-promise.md) - API łańcucha obietnic
- [Typy](./types.md) - Definicje TypeScript
- [Konfiguracja](../configuration/overview.md) - System konfiguracji
- [Polecenia](../commands/overview.md) - Dokumentacja poleceń
- [Przykłady](../scripting/basics/first-script.md) - Przykłady użycia
