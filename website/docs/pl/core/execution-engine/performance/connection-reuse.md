---
title: "Ponowne użycie połączeń"
description: "Unikanie powtarzających się uzgodnień SSH bez współdzielenia czasu życia operacji"
slug: "/pl/docs/core/execution-engine/performance/connection-reuse"
locale: "pl"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Ponowne użycie połączeń {#connection-reuse}

Używaj ponownie uwierzytelnionych połączeń SSH dla powiązanych operacji. Zachowuj osobne śledzenie anulowania, wyjścia i dowodu zakończenia dla każdego polecenia.

## Przegląd {#overview}

Ponowne użycie połączeń zależy od adaptera:

- **SSH** puluje aktywne połączenia według ich pełnej tożsamości uwierzytelnienia i zaufania.
- **Docker** i **Kubernetes** wywołują własne natywne narzędzie CLI dla każdego polecenia. Ewentualne ponowne użycie połączeń z demonem należy do tych narzędzi, a nie do puli Xec.
- **Lokalne** wykonywanie uruchamia proces i nie ma połączenia transportowego do ponownego użycia.

Nadchodząca implementacja 0.13 przenosi pulowanie SSH do `@xec-sh/ssh`. Core korzysta z tego jednego właściciela, zamiast utrzymywać własną duplikującą pulę. Zobacz [Pulowanie połączeń](/pl/docs/core/execution-engine/features/connection-pooling), aby poznać granice wersji, wartości domyślne i zachowanie przy awariach.

## Pulowanie połączeń SSH {#ssh-connection-pooling}

### Automatyczne ponowne użycie {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Oba konteksty współdzielą ten sam silnik i efektywną tożsamość połączenia. Utworzenie kontekstu nie nawiązuje połączenia; dopiero pierwsze polecenie otwiera i uwierzytelnia transport. Inne hasło, klucz, agent lub polityka zaufania skutkuje innym połączeniem.

### Konfiguracja puli {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Pojemność uwzględnia oczekujące uwierzytelnienia oraz długotrwałe dzierżawy tuneli. Zajęta pula odrzuca nową tożsamość zamiast eksmitować aktywną operację. Maksymalny czas życia oraz czyszczenie bezczynnych połączeń działają, gdy połączenie nie jest już używane. Stare ustawienia `multiplexing` nie implementowały gniazd sterujących OpenSSH i są odrzucane w wersji 0.13.

### Obserwowanie puli {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` zlicza połączenia, a nie polecenia. Zdarzenie ponownego połączenia informuje o próbie, a nie o jej powodzeniu. Żadne z tych zdarzeń nie stanowi dowodu na ukończenie zdalnej mutacji; korzystaj z wyniku polecenia i uzgadniaj nieznane rezultaty.

## Docker i Kubernetes {#docker-and-kubernetes}

Każde polecenie to osobne wywołanie `docker exec`/`docker run` lub `kubectl exec`. Utrzymuj konteksty celów dla czytelności i wspólnej konfiguracji; nie oczekuj trwałego transportu w stylu SSH ani nie konfiguruj nieistniejącej puli dla tych adapterów.

## Najlepsze praktyki {#best-practices}

Używaj ponownie silnika w obrębie powiązanych prac, zamykaj go po ich zakończeniu i ograniczaj współbieżność do rzeczywistej wydajności serwera. Obserwuj nieudane uzgodnienia oddzielnie od opóźnień poleceń. Nie testuj wydajności rozgrzanego połączenia tak, jakby było to zimne logowanie, i nie omijaj weryfikacji hosta w celu zmniejszenia opóźnień. W wersji 0.13 każde wypożyczenie z puli ponownie sprawdza zapisany klucz hosta względem bieżącej polityki zaufania.

## Implementacja {#implementation}

- `packages/ssh/src/connection-pool.ts`: własność połączeń i nasłuchiwaczy.
- `packages/core/src/adapters/ssh/index.ts`: adaptacja poleceń, strumieni i wyników w Core.

## Zobacz także {#see-also}

- [Pulowanie połączeń](/pl/docs/core/execution-engine/features/connection-pooling)
- [Optymalizacja wydajności](/pl/docs/core/execution-engine/performance/optimization)
- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Wykonywanie równoległe](/pl/docs/core/execution-engine/performance/parallel-execution)
