---
sidebar_position: 5
title: "Operacje wsadowe SSH"
description: "Uruchamianie poleceń na wielu hostach SSH"
slug: "/pl/docs/targets/ssh/batch-operations"
locale: "pl"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Operacje wsadowe SSH {#ssh-batch-operations}

## Przegląd {#overview}

Nie ma dedykowanego API typu „uruchom to na N hostach”. Wykonanie wielohostowe to zwykłe `Promise.all`/`Promise.allSettled` na liście kontekstów `$.ssh(host)` albo polecenie CLI `xec on` ze wzorcem celu. (`$.batch()` istnieje, ale służy do czegoś innego: zrównolegla tablicę ciągów poleceń lub obiektów `Command` wobec pojedynczego celu i zwraca bezpośrednio `Promise`, zamiast dawać się wywołać jako tagowany szablon — `$.batch(hosts)\`cmd\`` nie działa.)

## Uruchamianie na każdym hoście {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` jest zwykle lepszym rozwiązaniem niż `Promise.allSettled`, gdy chcesz po prostu uzyskać wynik każdego hosta bez rozpakowywania odrzuconych obietnic:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Ograniczanie współbieżności {#limiting-concurrency}

Uruchomienie `Promise.all` na setkach hostów otwiera tyle samo połączeń SSH jednocześnie. Zamiast tego podziel pracę na porcje:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Ponawianie na hostach z błędem {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` ponawia polecenie na pojedynczym hoście w przypadku błędu (zobacz [Przegląd SSH](./overview.md)). Ponowień używaj do operacji, których efekty można bezpiecznie powtarzać. Tutaj `command` jest skryptem powłoki należącym do aplikacji. Aby ponowić wyłącznie hosty, które zawiodły w partii, sprawdź każdy rozstrzygnięty wynik.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Wykonanie kroczące / sekwencyjne {#rolling--sequential-execution}

W przypadku zmian, które nie mogą trafić na wszystkie hosty naraz, wykonuj je po kolei i przerwij przy pierwszym błędzie:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Owiń ciało pętli blokiem `try`/`catch`, jeśli kolejne hosty powinny nadal zostać obsłużone po błędzie na jednym z nich.

## Z poziomu CLI {#from-the-cli}

`xec on` wykonuje polecenie na jednym lub większej liczbie skonfigurowanych hostów. Wzorzec celu zawierający `*` lub `{...}` jest rozwijany względem sekcji `targets.hosts` z `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` uruchamia dopasowane hosty współbieżnie (domyślnie maksymalnie 10 naraz, ustawiane przez `--max-concurrent`); bez tej flagi hosty wykonują się pojedynczo. `--fail-fast` wstrzymuje uruchamianie kolejnych hostów po pierwszym błędzie (już działające hosty nie są anulowane). Wzorce celów dopasowują nazwy hostów — nie ma wyboru na podstawie tagów.

## Powiązana dokumentacja {#related-documentation}

- [Przegląd SSH](./overview.md) - `.retry()` oraz inne metody łańcuchowe dla pojedynczego polecenia
- [Konfiguracja połączeń](./connection-config.md) - dobór rozmiaru puli przy rozsyłaniu do wielu hostów
- [Uwierzytelnianie](./authentication.md) - poświadczenia dla poszczególnych hostów
