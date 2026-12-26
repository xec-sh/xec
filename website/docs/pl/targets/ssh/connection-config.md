---
sidebar_position: 3
title: "Konfiguracja połączenia SSH"
description: "Pula połączeń, limity czasu i konfiguracja SSH na poziomie adaptera"
slug: "/pl/docs/targets/ssh/connection-config"
locale: "pl"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Konfiguracja połączenia SSH {#ssh-connection-configuration}

## Przegląd {#overview}

Istnieją dwa różne poziomy konfiguracji. Opcje dla pojedynczego polecenia (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) są omówione w [Uwierzytelnianie](./authentication.md) i trafiają do każdego wywołania `$.ssh({...})`. Ta strona opisuje drugi poziom: ustawienia na poziomie adaptera — rozmiar puli połączeń, współbieżność SFTP, domyślne ustawienia sudo — które dotyczą każdego połączenia SSH nawiązywanego przez proces i są konfigurowane raz, a nie przy każdym wywołaniu.

## Pula połączeń {#connection-pooling}

Pulowanie jest domyślnie włączone. Wywołania do tego samego hosta przez ten sam kontekst `$.ssh(...)` ponownie wykorzystują jedno bazowe połączenie:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Połączenia są grupowane w puli według nazwy użytkownika, hosta, portu **oraz** odcisku poświadczeń (klucz/hasło klucza/hasło, zahashowane — nigdy nieprzechowywane ani nielogowane w postaci jawnej). Dwa wywołania z różnymi poświadczeniami dla tego samego `user@host` otrzymują osobne połączenia zamiast po cichu współdzielić jedno.

### Domyślne ustawienia puli {#pool-defaults}

| Ustawienie | Domyślnie | Znaczenie |
|---|---|---|
| `enabled` | `true` | Pulowanie włączone/wyłączone |
| `maxConnections` | `10` | Limit na instancję adaptera |
| `idleTimeout` | `300000` (5 min) | Bezczynne połączenia są zamykane po tym czasie |
| `maxLifetime` | `3600000` (1 godzina) | Bezczynne połączenia kwalifikują się do recyklingu po tym czasie; aktywne dzierżawy są zachowywane |
| `keepAlive` | `true` | Wysyłanie pakietu keep-alive w określonych odstępach czasu |
| `keepAliveInterval` | `30000` (30s) | Jak często |
| `autoReconnect` | `true` | Ponowne nawiązanie połączenia z puli uznanego za zerwane przy pobraniu |
| `maxReconnectAttempts` | `3` | Liczba prób przed rezygnacją i otwarciem nowego połączenia |
| `reconnectDelay` | `1000` | Bazowe opóźnienie między próbami ponownego połączenia (mnożone przez numer próby) |

Keep-alive wykorzystuje żądania transportowe SSH. Nie wykonuje poleceń powłoki na zdalnym hoście.

### Stosowanie konfiguracji na poziomie adaptera {#applying-adapter-wide-configuration}

W `.xec/config.yaml` nie ma konfiguracji puli dla poszczególnych celów — mechanizm rozwiązywania celów CLI (`apps/xec/src/utils/command-base.ts`) przekazuje do `$.ssh(...)` wyłącznie `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` oraz `env` ze skonfigurowanego celu. Ustawienia puli, SFTP i sudo konfiguruje się w kodzie, jednorazowo dla całego procesu:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` zastępuje domyślną instancję `$`, dlatego wywołaj ją raz przy starcie, przed jakimkolwiek użyciem `$.ssh(...)`. Aby mieć wiele niezależnych konfiguracji w tym samym procesie, utwórz i zarejestruj adaptery bezpośrednio:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Zachowanie puli {#pool-behavior}

1. Pobrane z puli połączenie jest sprawdzane metodą `.isConnected()`; jeśli jest zerwane, a `autoReconnect` jest włączone, adapter ponawia próbę połączenia (do `maxReconnectAttempts`, z opóźnieniem rosnącym przy każdej próbie), zanim przejdzie do otwarcia nowego połączenia.
2. Awaria połączenia przed wysłaniem polecenia może zostać ponowiona. Gdy polecenie mogło już dotrzeć do serwera, przerwana odpowiedź jest zgłaszana wywołującemu, aby mógł uzgodnić skutki przed ponowieniem próby.
3. Czyszczenie w tle działa co 60 sekund, zamykając połączenia bezczynne dłużej niż `idleTimeout`, starsze niż `maxLifetime` lub uznane za zerwane — połączenia z aktualnie wykonywanym poleceniem nigdy nie są usuwane w trakcie użycia.
4. Jeśli pula osiągnęła `maxConnections`, gdy potrzebne jest nowe połączenie, najdawniej używane bezczynne połączenie jest usuwane, aby zwolnić miejsce.

### Metryki {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Limity czasu {#timeouts}

Istnieją dwa niezależne limity czasu:

- **Limit czasu wykonania polecenia** — jak długo pojedyncze polecenie może działać, zanim zostanie przerwane. Ustawiany dla pojedynczego wywołania przez `.timeout(ms)` w kontekście SSH lub globalnie przez `configure({ defaultTimeout: 30_000 })` (30s to wbudowana wartość domyślna, wspólna dla każdego adaptera, nie tylko dla SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Limit czasu połączenia/uzgadniania** — jak długo może trwać nawiązywanie uzgadniania TCP+SSH. Ustaw `readyTimeout` dla celu SSH albo użyj `defaultConnectOptions` w adapterze jako wspólnej wartości domyślnej.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Polecenie, które przekroczy limit czasu, usuwa swoje połączenie z puli (może być w trakcie zapisu na kanale, którego wywołujący już nie posiada), zamiast zwracać je do ponownego użycia.

## Współbieżność SFTP {#sftp-concurrency}

Przesyłanie plików (`uploadFile`, `downloadFile`, `uploadDirectory`) używa SFTP, które można wyłączyć lub dostroić:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Gdy `sftp.enabled: false`, metody `uploadFile`/`downloadFile`/`uploadDirectory` rzucają `AdapterError` zamiast nawiązywać połączenie.

## Rozwiązywanie problemów {#troubleshooting}

| Objaw | Prawdopodobna przyczyna | Co zmienić |
|---|---|---|
| Połączenie zawiesza się, a następnie przekracza limit czasu | Zapora sieciowa lub błędny port | `defaultConnectOptions.readyTimeout`, zweryfikuj port |
| `HOST KEY VERIFICATION FAILED` | Host został odbudowany lub coś przechwytuje połączenie | Zweryfikuj nowy odcisk przez zaufany kanał, a następnie zastąp przypięty klucz |
| Pula wyczerpana / polecenia czekają w kolejce | `maxConnections` jest zbyt niskie dla liczby równoległych operacji | Zwiększ `connectionPool.maxConnections` |
| Każde polecenie otwiera nowe połączenie | Pulowanie wyłączone, różne ustawienia połączenia lub wadliwe połączenie | Sprawdź ustawienia puli i utrzymuj stabilne opcje uwierzytelniania oraz punktu końcowego |

## Powiązana dokumentacja {#related-documentation}

- [Przegląd SSH](./overview.md) - podstawy i wykonywanie poleceń
- [Uwierzytelnianie](./authentication.md) - opcje połączenia i uwierzytelniania dla pojedynczych poleceń
- [Tunelowanie](./tunneling.md) - przekierowanie portów przez połączenie z puli
- [Operacje wsadowe](./batch-operations.md) - uruchamianie na wielu hostach jednocześnie
