---
title: "Przekierowanie portów"
description: "Uzyskuj dostęp do zdalnych usług przez zarządzane przekierowania SSH i Kubernetes"
slug: "/pl/docs/core/execution-engine/features/port-forwarding"
locale: "pl"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Przekierowanie portów {#port-forwarding}

Przekierowanie udostępnia jedną zdalną usługę przez lokalny nasłuch. Odwrotne
przekierowanie SSH udostępnia lokalną usługę przez nasłuch na serwerze SSH.
Zachowaj uchwyt przez całą operację i zamknij go w bloku `finally`.

## Przegląd {#overview}

- Lokalne tunele SSH przekierowują ruch do zdalnego hosta i portu.
- Odwrotne tunele SSH przekierowują ruch ze zdalnego nasłuchu do lokalnego hosta i portu.
- Przekierowania Kubernetes udostępniają określony port poda przez `kubectl`.

Używaj portów przydzielanych przez system operacyjny, gdy wywołujący może
użyć zwróconego adresu. Aplikacja korzystająca z przekierowania nadal odpowiada
za uwierzytelnianie i gotowość usługi.

## Przekierowanie portów SSH {#ssh-port-forwarding}

### Lokalne przekierowanie portów {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Zwrócony uchwyt udostępnia właściwości `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` oraz `closed`. `open()` ponownie otwiera zamknięty tunel
lokalny.

### Odwrotne przekierowanie portów {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Lokalna usługa musi już działać. Zdalny nasłuch domyślnie wiąże się z pętlą
zwrotną (loopback). Powiąż inny adres tylko wtedy, gdy polityka dostępu
wdrożenia wymaga takiego wystawienia.

## Przekierowanie portów Kubernetes {#kubernetes-port-forwarding}

API poda czeka, aż `kubectl` zgłosi gotowość, zanim zwróci uchwyt. Korzystaj
ze zwróconego portu, także przy wyborze portu dynamicznego.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Aby użyć stałego portu lokalnego, wywołaj `pod.portForward(8080, 3000, options)`.
Przekierowanie udostępnia `localPort`, `remotePort`, `isOpen`, `open()` oraz `close()`.

## Wiele przekierowań {#multiple-forwards}

Podczas otwierania partii przekierowań zachowuj pomyślne uchwyty nawet wtedy,
gdy inne otwarcie zakończy się niepowodzeniem. Poczekaj na wyniki wszystkich
otwarć przed czyszczeniem, aby późniejszy sukces również został zamknięty.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Ta sama zasada własności dotyczy wielu przekierowań podów.

## Względy bezpieczeństwa {#security-considerations}

Wiąż nasłuchy z pętlą zwrotną (loopback), weryfikuj tożsamości hostów SSH oraz
przypinaj kontekst i przestrzeń nazw Kubernetes. Przekierowanie daje dostęp z
uprawnieniami konta SSH lub Kubernetes. Zastosuj również własną politykę
uwierzytelniania i autoryzacji usługi docelowej.

## Przypadki użycia {#use-cases}

### Dostęp do bazy danych {#database-access}

Korzystaj z klienta bazy danych przez zwrócony nasłuch. Ten przykład zakłada,
że uwierzytelnianie PostgreSQL dla `psql` jest skonfigurowane przez zatwierdzony
plik haseł lub środowisko poświadczeń.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Debugowanie zdalnego poda {#debugging-a-remote-pod}

Wystaw inspektor poda na dynamicznym porcie lokalnym i pozostaw go otwartego
do momentu zakończenia pracy przez operatora. Aplikacja musi mieć wcześniej
włączony inspektor.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Czego nie obsługuje {#what-isnt-supported}

Te interfejsy API opisują pojedyncze przekierowania o stałym miejscu docelowym.
Proksowanie SOCKS, wybieranie obiektów `Service` Kubernetes oraz automatyczne
ponowne łączenie wymagają dodatkowych kontraktów. Ponowne połączenie zmienia
transport i może unieważnić aktywne sesje klienckie, więc aplikacje muszą
sprawdzić wynik żądań będących w toku przed wznowieniem pracy.

## Obsługa błędów {#error-handling}

Błąd konfiguracji odrzuca wywołanie otwierające. Po skonfigurowaniu awarie mogą
ujawnić się przez żądanie klienta lub zamknięty transport. Utrzymuj operację
usługową oraz czyszczenie w jednym zakresie `await` i zachowuj ich błędy w
diagnostyce aplikacji.

### Automatyczny wybór portu {#automatic-port-selection}

Pomiń `localPort` w SSH lub wywołaj `pod.portForwardDynamic(remotePort)`, aby
pozwolić systemowi operacyjnemu wybrać port nasłuchu. Odczytaj faktycznie
zwrócony port po rozwiązaniu obietnicy otwarcia. Żądany stały port może zawieść,
jeśli jest zajęty.

## Dobre praktyki {#best-practices}

### Zalecane ✅ {#dos-}

- Zachowuj każdy uchwyt i oczekuj na `close()` w bloku `finally`.
- Zweryfikuj usługę docelową po otwarciu nasłuchu.
- Używaj zwróconych portów w konfiguracji klienta.
- Ograniczaj konfigurację i żądania klienta jawnymi terminami (deadline).
- Śledź udane uchwyty podczas równoległego otwierania wielu przekierowań.

### Niewskazane ❌ {#donts-}

- Gotowy nasłuch nie dowodzi zdrowia bazy danych ani aplikacji.
- Awaria transportu nie dowodzi, że mutacja będąca w toku została odrzucona.
- Nieudane otwarcie partii nie zamyka uchwytów, które już się powiodły.

## Szczegóły implementacji {#implementation-details}

Kontekst SSH korzysta ze współdzielonego adaptera SSH. Kubernetes używa
wspólnego cyklu życia lokalnego procesu dla `kubectl` i potwierdza gotowość
przekierowania z jego wyjścia. Każdy uchwyt jest właścicielem tworzonego przez
siebie nasłuchu lub procesu.

## Zobacz też {#see-also}

- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Kubernetes](/pl/docs/core/execution-engine/adapters/k8s-adapter)
- [Pula połączeń](/pl/docs/core/execution-engine/features/connection-pooling)
