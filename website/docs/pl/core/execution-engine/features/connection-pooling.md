---
title: "Pula połączeń"
description: "Ograniczone ponowne użycie połączeń SSH, współbieżne dzierżawy i odzyskiwanie"
slug: "/pl/docs/core/execution-engine/features/connection-pooling"
locale: "pl"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Pula połączeń {#connection-pooling}

Uwierzytelnianie SSH jest kosztowne. Używaj ponownie uwierzytelnionego połączenia dla poleceń współdzielących te same poświadczenia i politykę zaufania, zachowując jednocześnie osobne anulowanie i czas życia każdej operacji.

> Poniższe kontrakty własności i ścisłego zaufania opisują nadchodzącą implementację 0.13. Opublikowana wersja 0.12 nie udostępnia samodzielnego pakietu `@xec-sh/ssh` ani nie weryfikuje ponownie `known_hosts` przed każdym pobraniem połączenia z puli.

## Przegląd {#overview}

Pakiet `@xec-sh/ssh` zarządza połączeniami, ograniczonym przydziałem, dzierżawami i nasłuchiwaczami tuneli. Adapter SSH w Core korzysta z tej puli do wykonywania poleceń i przesyłania plików. Odpowiada on za cytowanie powłoki (shell quoting), `sudo` i wyniki wykonania; nie utrzymuje drugiej puli.

Pula należy do jednego adaptera. Utworzenie kolejnego kontekstu celu w tym samym silniku jest tanie i może ponownie użyć tej puli. Różne silniki nie współdzielą połączeń.

## Pula połączeń SSH {#ssh-connection-pooling}

### Podstawowe użycie {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Najpierw dodaj zweryfikowany klucz serwera do wybranego pliku `known_hosts`. Cel musi deklarować metodę uwierzytelniania; samo utworzenie kontekstu nie przeprowadza uwierzytelniania.

### Konfiguracja puli {#pool-configuration}

Konfiguruj własność połączeń w adapterze, a nie dla każdego celu z osobna:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Powyżej podano wartości domyślne. Czasy trwania wyrażone są w milisekundach. Parametr `maxConnections` musi być dodatnią liczbą całkowitą i obejmuje oczekujące uzgodnienia (handshakes), aktywne połączenia oraz połączenia bezczynne. Po osiągnięciu limitu pula może wycofać połączenie bezczynne; jeśli pozostają wyłącznie połączenia aktywne, odrzuca przydział błędem `ENOBUFS`. Pula nie przerywa aktywnego polecenia, aby zwolnić miejsce, ani nie utrzymuje nieograniczonej kolejki oczekiwania na zasób.

`idleTimeout: 0` wyłącza usuwanie bezczynnych połączeń. `maxLifetime: 0` wyłącza rotację ze względu na wiek połączenia. Okresowe czyszczenie uruchamia się co minutę i nigdy nie usuwa aktywnej dzierżawy. Wygasłe połączenie jest zamykane po zwolnieniu jego ostatniej dzierżawy. `enabled: false` tworzy osobne połączenie dla każdej operacji i zamyka je po zwolnieniu; limit pojemności nadal obowiązuje.

### Metryki puli {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` zlicza połączenia z co najmniej jedną dzierżawą, a nie liczbę poleceń. `totalConnections` zlicza nawiązane wpisy w puli; oczekujące uzgodnienia zajmują pojemność, ale nie są jeszcze nawiązanymi wpisami. Migawka zawiera również pola `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`, `averageIdleTime`, `averageUseCount` oraz `lastCleanup`.

Zwolnij (dispose) silnik będący właścicielem, aby zamknąć wszystkie zasoby. Kontekst celu nie ma osobnych operacji `disconnect`, `warmPool` ani `drainPool`.

## Zdarzenia cyklu życia połączenia {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Zdarzenie ponownego połączenia (reconnect) ogłasza kolejną próbę uzgodnienia; nie jest potwierdzeniem pomyślnego nawiązania połączenia. Obserwatory nie powinny rzucać wyjątków. Błąd obserwatora przy przydziale zwalnia ten przydział i zgłasza `SSH_OBSERVER_ERROR`. Błędy obserwacji w tle są zgłaszane podczas zwalniania zasobów (disposal) bez przerywania niezwiązanej aktywnej pracy.

### Kontrole stanu (Health Checks) {#health-checks}

Mechanizmy keepalive protokołu wykrywają zerwane połączenia transportowe. Przed ponownym użyciem działającego połączenia klient sprawdza jego zapisany klucz hosta względem bieżącego pliku `known_hosts`, jawnego przypięcia (pin) lub weryfikatora. Odwołany lub odrzucony klucz wstrzymuje przydział bez ponownego łączenia i wycofuje połączenie po zakończeniu istniejących dzierżaw. Późniejsza edycja pliku zaufania nie przerywa po cichu aktywnej pracy zdalnej.

## Pulowanie dla wielu hostów {#multi-host-pooling}

Tożsamość obejmuje efektywną konfigurację połączenia: host, port, konto, dane uwierzytelniające, tożsamość agenta, algorytmy oraz politykę weryfikacji. Poświadczenia są haszowane w kluczu wewnętrznym i nie są ujawniane w metrykach. Różne hasła, bajty kluczy lub polityki zaufania nie mogą współdzielić połączenia. Plik klucza prywatnego jest odczytywany z limitem rozmiaru przy każdym pobraniu; te dokładne bajty służą zarówno do określenia tożsamości, jak i do uwierzytelniania, więc rotacja pliku zmienia tożsamość połączenia. Sygnały anulowania należą do operacji, a nie do tożsamości.

Współbieżne wywołania do jednego celu współdzielą jego połączenie poprzez niezależne dzierżawy. Niezależne cele uzyskują połączenia niezależnie, aż do wyczerpania pojemności puli.

## Optymalizacja wydajności {#performance-optimization}

### Wzorce ponownego użycia połączeń {#connection-reuse-patterns}

Utrzymuj jeden silnik dla powiązanej sekwencji operacji. Odtwarzanie silnika dla każdego polecenia niweczy oszczędności wynikające z pominięcia kosztu uwierzytelniania. Z drugiej strony przypisz zakres życia silnika do właściciela z niezawodnym czyszczeniem w bloku `finally`; nie pozostawiaj globalnych gniazd otwartych po zakończeniu pracy zadania.

Dobieraj pojemność na podstawie liczby odrębnych jednoczesnych tożsamości połączeń, a nie samej liczby poleceń. Jedno połączenie SSH może przenosić wiele kanałów poleceń. Nadal obowiązują limity kanałów po stronie serwera SSH.

## Multipleksowanie połączeń {#connection-multiplexing}

Kanały SSH multipleksują polecenia i transfery w ramach połączeń z puli. Nie wykorzystuje to gniazd `ControlMaster` programu OpenSSH. Dawna konfiguracja `multiplexing` nie miała implementacji w czasie wykonania; wersja 0.13 ją usuwa i odrzuca przekazane wartości. Konfiguruj `connectionPool`, aby uzyskać rzeczywiste ponowne użycie połączeń.

## Obsługa błędów {#error-handling}

Opcja `autoReconnect` ponawia wyłącznie uzgodnienie (handshake), które zakończyło się jednoznacznym błędem `ECONNRESET` lub `EPIPE` przed wysłaniem jakiegokolwiek polecenia. `maxReconnectAttempts` oznacza liczbę dodatkowych prób; wartość `3` dopuszcza maksymalnie cztery uzgodnienia. Przerwanie (abort), odrzucenie uwierzytelniania oraz odrzucenie klucza hosta nigdy nie są ponawiane.

Pula nigdy nie odtwarza wysłanego już polecenia. Utrata potwierdzenia, anulowanie wykonywanego polecenia lub przekroczenie terminu (deadline) może pozostawić zdalny wynik nieznanym. Core zgłasza wtedy `ExecutionOutcomeUnknownError`; `.nothrow()` nie zamienia tej niepewności w wynik ukończonego polecenia. Uzgodnij stan efektów zdalnych przed rozważeniem kolejnej próby. Zobacz [Niezawodność SSH](/pl/docs/targets/ssh/reliability).

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

- Jawnie deklaruj uwierzytelnianie i zweryfikowane zaufanie.
- Używaj ponownie jednego zarządzanego silnika dla powiązanych operacji i oczekuj na jego zwolnienie.
- Dobieraj pojemność pod kątem odrębnych współbieżnych tożsamości i długotrwałych tuneli.
- Korzystaj z metryk i rzeczywistych wyników, aby odróżnić presję zasobową od awarii.

### Czego unikać ❌ {#donts-}

- Nie traktuj przekroczenia limitu czasu ani utraconej odpowiedzi jako dowodu, że zdalna mutacja się nie powiodła.
- Nie wyłączaj weryfikacji hosta po to, aby połączenie w puli nadawało się do ponownego użycia.
- Nie zwiększaj pojemności, aby zamaskować wycieki dzierżaw lub niezamknięte uchwyty tuneli.
- Nie kończ procesu przed zakończeniem sprzątania przez silnik będący właścicielem.

## Szczegóły implementacji {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: przydział, dzierżawy, wycofywanie i tunele.
- `packages/ssh/src/connection-identity.ts`: efektywna tożsamość uwierzytelniania/zaufania.
- `packages/ssh/src/connection-pool-metrics.ts`: migawki puli.
- `packages/core/src/adapters/ssh/index.ts`: adaptacja poleceń i wyników.

## Zobacz także {#see-also}

- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Ponowne użycie połączeń](/pl/docs/core/execution-engine/performance/connection-reuse)
- [Tunelowanie SSH](/pl/docs/targets/ssh/tunneling)
- [Obsługa błędów](/pl/docs/core/execution-engine/features/error-handling)
