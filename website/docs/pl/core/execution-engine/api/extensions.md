---
title: "Rozszerzanie Xec"
description: "Komponowanie i rozszerzanie silnika bez systemu wtyczek"
slug: "/pl/docs/core/execution-engine/api/extensions"
locale: "pl"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Rozszerzanie Xec {#extending-xec}

Xec celowo nie ma systemu wtyczek. `$` jest funkcją, a `$.with()`
zwraca kolejne `$`, więc te same sposoby komponowania funkcji i obiektów w
TypeScript, które już znasz, służą do rozszerzania Xec. Niczego nie trzeba rejestrować, a nic,
co zbudujesz, nie zostanie zepsute przez zmianę kontraktu wtyczki.

Ta strona omawia cztery istniejące punkty rozszerzeń: skonfigurowane silniki,
wrappery, zdarzenia oraz konfigurację dla całego procesu.

## Skonfigurowane silniki {#configured-engines}

`$.with(config)` zwraca nowy silnik zawierający Twoje ustawienia. Oryginał pozostaje
nienaruszony, więc gotowy zestaw ustawień (preset) jest po prostu wartością, którą można eksportować i współdzielić.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Zestawy ustawień można komponować, ponieważ wynik `.with()` również posiada `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

To samo wywołanie wybiera cel, dzięki czemu preset staje się specyficzny dla środowiska:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Funkcje opakowujące (wrappery) {#wrappers}

Aby dodać zachowanie zamiast konfiguracji, opakuj `$`. Jest ono zwykłą funkcją,
więc wrapper też jest zwykłą funkcją.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

W przypadku wszystkiego, co nie dotyczy pojedynczego polecenia — kroku wdrożenia, sprawdzenia kondycji,
wydania — napisz zwykłą funkcję asynchroniczną przyjmującą silnik. Wtedy działa ona
w każdym środowisku bez wiedzy o tym, które z nich otrzymała:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Taka sygnatura — przyjmij silnik, zwróć wynik — stanowi cały model rozszerzeń.
To dzięki niej krok napisany dla jednego środowiska uruchamia się bez zmian w innym.

## Zdarzenia {#events}

Silnik emituje zdarzenia dla poleceń, połączeń, transferów i pamięci podręcznej. Wykorzystuj
je do logowania, metryk i ścieżek audytu.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Wrażliwe wartości są maskowane przed wyemitowaniem zdarzenia, dzięki czemu nasłuchiwacz zapisujący
do logu nie ujawni hasła, które pojawiło się w poleceniu.

### Nazwy zdarzeń {#event-names}

| Grupa | Zdarzenia |
|---|---|
| Polecenia | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Pliki | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Połączenia | `connection:open`, `connection:close` |
| Pamięć podręczna | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Ponawianie | `retry:attempt`, `retry:success`, `retry:failed` |
| Pliki tymczasowe | `temp:create`, `temp:cleanup` |

### Wzorce i filtry {#patterns-and-filters}

`onFiltered` akceptuje symbol wieloznaczny `*` oraz opcjonalny predykat, który decyduje,
czy nasłuchiwacz ma zostać uruchomiony.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Nasłuchiwacze są silnie typowane dla każdego zdarzenia, więc zarówno `event.duration` dla
`command:complete`, jak i `event.host` dla `ssh:connect` są sprawdzane w czasie
kompilacji.

## Konfiguracja dla całego procesu {#process-wide-configuration}

`configure()` ustawia wartości domyślne dla domyślnego `$`. Wywołaj tę funkcję raz, podczas uruchamiania.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Tam gdzie to możliwe, preferuj `$.with()`. `configure()` modyfikuje obiekt globalny, więc nadaje się
do punktu wejścia programu, ale jest niewłaściwa dla biblioteki.

Aby zmienić konfigurację tylko dla części programu zamiast dla całości, użyj
`within()`, które ogranicza zmianę do własnego zakresu nawet pomiędzy współbieżnymi
zadaniami:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Niestandardowe adaptery {#custom-adapters}

`$.registerAdapter(name, adapter)` istnieje, lecz `BaseAdapter` nie należy do
publicznego API, więc obecnie nie można napisać adaptera poza tym pakietem. Jeśli
potrzebujesz, aby Xec obsługiwał środowisko, którego jeszcze nie wspiera, zgłoś problem (issue) zamiast
obchodzić to ograniczenie — nowe środowisko stanowi zmianę kontraktu rdzenia
i powinno zostać przeanalizowane jako taka zmiana.

Aby uruchomić dziś coś, dla czego Xec nie ma adaptera, opakuj własne CLI danego narzędzia w
funkcję przyjmującą silnik, jak pokazano w sekcji [Funkcje opakowujące](#wrappers). Utrzyma to
jednolitość miejsca wywołania bez udawania, że środowisko jest natywne.
