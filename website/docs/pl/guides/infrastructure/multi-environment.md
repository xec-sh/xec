---
sidebar_position: 3
title: "Praca między środowiskami"
description: "Współdziel typowane kroki między celami lokalnymi, SSH, Docker oraz Kubernetes"
slug: "/pl/docs/guides/infrastructure/multi-environment"
locale: "pl"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Praca między środowiskami {#working-across-environments}

Xec używa jednego interfejsu poleceń dla procesów lokalnych, hostów SSH, kontenerów
Docker oraz podów Kubernetes. Współdziel krok polecenia, a następnie wybierz jego cel
w miejscu wywołania. Przykłady zakładają, że wskazane hosty, kontenery i pody
już istnieją, a wywołujący ma do nich dostęp.

## Krok to funkcja przyjmująca silnik {#a-step-is-a-function-that-takes-an-engine}

Współdzielony krok potrzebuje jedynie wywoływalnego interfejsu poleceń. Konteksty celów udostępniają
dodatkowe operacje, takie jak transfery SSH czy logi Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Uruchamianie jednego kroku na wielu celach {#running-one-step-against-many-targets}

`parallel` uruchamia leniwe polecenia z zadeklarowanym limitem współbieżności i czeka
na ich wyniki. Sonda tylko do odczytu może sprawdzić każdy cel w jednym przebiegu.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Domyślne `stopOnError: false` zbiera zarówno odrzucone polecenia, jak i zwrócone
niezerowe wyniki. `.nothrow()` zachowuje wynik nieudanego polecenia do inspekcji.

### Wskazywanie celu, który zawiódł {#naming-which-target-failed}

`results` zachowuje kolejność danych wejściowych. Niepowodzenie może zawierać wynik wykonania lub
błąd zgłoszony przed ukończeniem polecenia.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Zatrzymanie na pierwszym wadliwym celu {#stopping-at-the-first-bad-target}

Użyj `stopOnError` ze współbieżnością równą jeden dla wdrożenia sekwencyjnego. Polecenia, które
już wystartowały, mogą się zakończyć. Utrzymuj wejściowe polecenia jako leniwe, aby
limit kontrolował moment ich uruchomienia.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Ponawianie niestabilnego kroku {#retrying-a-flaky-step}

`retry` klasyfikuje wyniki poleceń za pomocą `isRetryable`. Ten przykład powtarza
żądanie gotowości tylko do odczytu dla wybranych błędów curl. Utrata połączenia SSH z
nieznanym wynikiem zdalnym jest propagowana do wywołującego w celu inspekcji.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

W przypadku operacji zmieniających stan określ wynik poprzedniej próby oraz
jej kontrakt idempotentności przed podjęciem decyzji o ponownym wykonaniu.

## Etapy zależne od siebie nawzajem {#stages-that-depend-on-each-other}

W krótkim skrypcie `await` sprawia, że kolejność jest jawna. Publiczne metody transferu SSH
współdzielą jego konfigurację celu i obsługę połączeń.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Dla wielokrotnie używanych grafów budowania użyj zadań Xec z `dependsOn`, konfiguracją współbieżności,
macierzy i pamięci podręcznej. Do wdrażania aplikacji użyj współdzielonych operacji
wdrożeniowych oraz zdefiniuj procedury kontroli kondycji i wycofywania aplikacji. [Konfiguracja
zadań](../../configuration/tasks/overview.md), [Operacje
wdrożeniowe](../../ops/deploy.md)

## Współdzielenie konfiguracji między celami {#sharing-configuration-between-targets}

Utwórz skonfigurowany cel raz i przekaż go do kroków, które go potrzebują.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` ogranicza zasięg konfiguracji do operacji asynchronicznej, w tym jej
współbieżnych zadań.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Czego to rozwiązanie nie zapewnia {#what-this-does-not-give-you}

Odzyskiwanie specyficzne dla aplikacji nadal wymaga zadeklarowanej procedury oraz kontroli
kondycji. Ukończone polecenie dowodzi jedynie własnego kodu wyjścia. Zweryfikuj wdrożoną
wersję i stan usługi przed oznaczeniem wdrożenia jako zaakceptowanego. Trwałe
kontrolery mogą budować na tych API poleceń, zadań i wdrożeń, zachowując własny
rejestr aplikacji oraz politykę odzyskiwania.
