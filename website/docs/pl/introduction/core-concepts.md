---
title: "Kluczowe pojęcia"
description: "Zrozum polecenia, cele, wyniki i granice orkiestracji"
slug: "/pl/docs/introduction/core-concepts"
locale: "pl"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Kluczowe pojęcia {#core-concepts}

Warstwy Xec łączą cztery pojęcia: kontekst wykonania wybiera cel, polecenie
opisuje pracę, wynik opisuje jej zaobserwowany rezultat, a przepływ pracy
decyduje, co zrobić dalej.

## Konteksty wykonania i polecenia {#execution-engine}

`$` z `@xec-sh/core` jest domyślnym kontekstem wykonania. Wywołanie go jako
tagowanego literału szablonowego zwraca `ProcessPromise`; użycie `await`
uruchamia polecenie i zwraca wynik wykonania.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Interpolowane wartości są escapowane dla wybranej powłoki. Samo dosłowne
polecenie musi pozostać zaufane. Escapowanie nie może autoryzować operacji,
walidować ścieżki ani powstrzymać wartości przed staniem się opcją docelowego
programu; używaj ogranicznika `--` programu tam, gdzie to właściwe.

Metody takie jak `.cd()`, `.env()` i `.timeout()` konfigurują wykonanie. Nie
instalują narzędzi ani nie kopiują plików na zdalną maszynę.

## Cele i adaptery {#targets}

Adapter implementuje wykonanie dla jednego środowiska:

| Cel | Gdzie uruchamia się polecenie | Wymagania wstępne |
| --- | --- | --- |
| Local | Host CLI/aplikacji | Plik wykonywalny i odpowiednie uprawnienia lokalne |
| SSH | Zdalny host | Połączenie, poświadczenia i weryfikacja klucza hosta |
| Docker | Wewnątrz istniejącego lub jawnie żądanego kontenera efemerycznego | Demon/CLI Dockera oraz kontener lub obraz |
| Kubernetes | Wewnątrz poda | `kubectl`, kontekst klastra i uprawnienia poda |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH w programowym API używa `username`. Definicje hostów YAML używają `user`.
Nazwa kontenera Docker nie jest hostem Docker, a nazwa poda Kubernetes nie jest
kontekstem klastra. Polecenia i ścieżki w systemie plików należą do wybranego
celu.

## Konfiguracja projektu {#configuration-system}

Konfiguracja nadaje celom i zadaniom stabilne nazwy projektowe:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Uruchom `xec run runtime-version` lub wybierz profil przez
`XEC_PROFILE=staging xec run runtime-version` w powłoce POSIX. Profile scalają
konfigurację; nie są osobnymi zakresami uprawnień.

Domyślne ustawienia wykonania należą do `targets.defaults`, a nie do
najwyższego klucza `defaults`. Zobacz
[dokumentację referencyjną konfiguracji](../configuration/config-file.md) w celu
sprawdzenia kolejności pierwszeństwa oraz
[dokumentację referencyjną zadań](../configuration/tasks/overview.md), aby poznać
udokumentowane ograniczenia wykonawcy.

## Wyniki i błędy {#error-handling}

Pomyślne polecenie udostępnia `stdout`, `stderr`, `exitCode` oraz `ok`.
Polecenia domyślnie odrzucają obietnicę w przypadku niepowodzenia. Aby zbadać
oczekiwane niezerowe zakończenie polecenia:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` zwraca przycięty `stdout`; `.json()` parsuje `stdout` jako JSON.
Użyj pełnego wyniku, gdy białe znaki lub osobny `stderr` mają znaczenie.

Lokalny timeout lub zamknięte połączenie sieciowe nie rozstrzyga, czy zdalny
efekt został ukończony. Traktuj tę niepewność osobno względem znanego
niepowodzenia polecenia. Ponawianie odczytu (read-only) i ponawianie migracji
bazy danych to różne polityki.

API zadań zgłasza również jawną wartość sukcesu:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Tutaj `check` musi być zdefiniowane w projekcie. Samo oczekiwanie na
`tasks.run()` nie zapewnia sukcesu: błędy wykonania mogą zostać zwrócone w
wyniku.

## Sekwencje, strumienie i współbieżność {#parallel-execution}

Osobne wyrażenia `await` ustalają kolejność:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Potok (pipe) łączy wyjście jednego polecenia z wejściem drugiego; nie stanowi
krawędzi zależności dla niepowiązanych poleceń budowania. Dla niezależnych prac
użyj ograniczonej współbieżności:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Informacje o strumieniowaniu, limitach wyjścia i mechanizmie backpressure
znajdziesz w
[przewodniku po silniku wykonania](../core/execution-engine/overview.md).
Strumieniowanie wyjścia nie oznacza wyłączenia wszystkich limitów buforowania.

## Własność zasobów {#connection-pooling}

Używaj ponownie skonfigurowanego silnika w trakcie operacji, której jest
właścicielem. Zamykaj jego połączenia i zasoby w bloku `finally` po zakończeniu
operacji. Nie zwalniaj współdzielonego silnika z poziomu funkcji pomocniczej,
gdy inni niepowiązani wywołujący nadal z niego korzystają.

Anulowanie musi przeprowadzić własne czyszczenie operacji. Zachowuj
niepowodzenie lub nieznany wynik, gdy nie można potwierdzić czyszczenia;
anulowany klient nie jest dowodem na to, że zdalne polecenie zostało zatrzymane.

## Wybór warstwy przepływu pracy {#architecture-overview}

- **Core** osadza wykonywanie poleceń w istniejącej aplikacji.
- **Skrypty** wyrażają przepływ danych, walidację i czyszczenie w języku TypeScript.
- **Zadania YAML** nazywają proste polecenia projektu oraz kroki uporządkowane/równoległe.
- **Polecenia dynamiczne** udostępniają CLI projektu z argumentami, opcjami i pomocą.
- **Potoki/przepływy pracy/wydania Ops** zarządzają własnymi kontraktami orkiestracji.
- **Kit** dostarcza współdzielony interfejs terminalowy.

Wstrzykiwane zmienne globalne CLI są udogodnieniami dla skryptów uruchamianych
przez Xec. Nie są one globalnymi zmiennymi otoczenia w programie, który jedynie
importuje Core. Interpolacja zadań YAML również różni się od escapowania
argumentów w tagowanych szablonach.

## Zobacz też {#see-also}

- [Architektura](./architecture.md): implementacja i odpowiedzialności pakietów.
- [Kiedy używać Xec](./when-to-use.md): wybór punktu wejścia.
- [Przenośne skrypty](./portable-scripts.md): granice środowiska uruchomieniowego i powłoki.
- [Zadania](../configuration/tasks/overview.md): obsługiwane zachowanie w wersji 0.13.0.
