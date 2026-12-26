---
sidebar_position: 5
sidebar_label: "Kontrole kondycji"
title: "Framework kontroli kondycji"
description: "Asynchroniczne kontrole HTTP, TCP, poleceń i niestandardowe z jawnym anulowaniem"
slug: "/pl/docs/ops/health"
locale: "pl"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Framework kontroli kondycji {#health-check-framework}

`HealthChecker` ocenia zadeklarowane obserwacje i zwraca wynik dla każdej kontroli. Kontrole działają domyślnie współbieżnie; `run({ sequential: true })` uruchamia je w kolejności deklaracji.

## Użycie {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Typy kontroli {#check-types}

### HTTP {#http}

`http(url, options)` porównuje status odpowiedzi z wartością `status` (domyślnie 200). Opcjonalne pole `contains` sprawdza również treść odpowiedzi. `method`, `headers` oraz `body` są przekazywane do wywołania fetch. Limit czasu obejmuje nagłówki odpowiedzi oraz odczyt treści i domyślnie wynosi dziesięć sekund.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` raportuje, czy udało się nawiązać połączenie TCP. Nie uwierzytelnia ani nie waliduje protokołu usługi. Gniazdo jest zamykane przed rozstrzygnięciem kontroli. Domyślny limit czasu wynosi pięć sekund.

### Polecenie {#command}

`command(source, options)` akceptuje zaufane źródło powłoki lub obiekt `Command` z pakietu core z dosłownym `args`. Polecenie korzysta ze wspólnego asynchronicznego silnika wykonywania Xec. Jego domyślny termin wykonania to dziesięć sekund.

Zarówno `exitCode` (domyślnie zero), jak i opcjonalne `contains` muszą się zgadzać. Niezerowy status może być wartością oczekiwaną, ale nigdy nie omija predykatu wyjścia. Anulowane lub zakończone sygnałem polecenie nie jest uznawane za zdrowe. Predykat odczytuje dokładne wyjście protokołu; komunikaty diagnostyczne pozostają poddane sanityzacji.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Opcje polecenia przyjmują również `env`, `cwd` oraz `signal`. Preferuj wektory argumentów zamiast interpolowanych ciągów powłoki, gdy wartości pochodzą z konfiguracji lub od użytkowników.

### Niestandardowa {#custom}

Kontrola niestandardowa zwraca wartość logiczną albo ciąg znaków oznaczający zdrowy wynik wraz z tym komunikatem. Otrzymuje opcjonalny sygnał anulowania danego uruchomienia. Niestandardowa praca asynchroniczna musi współpracować z anulowaniem.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Oczekiwanie na zdrowy stan {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Odpytywanie (polling) korzysta z jednego łącznego terminu końcowego obejmującego aktywne kontrole oraz opóźnienia między próbami. Nie wykonuje dodatkowej nieograniczonej kontroli po upływie terminu. Przekazany przez wywołującego `signal` anuluje odpytywanie oraz aktywne polecenia. Anulowanie odrzuca uruchomienie, zamiast udawać zwykłą niezdrową obserwację.

## Struktura raportu {#report-structure}

Raport zawiera pola `healthy`, `timestamp`, całkowity `duration`, uporządkowaną listę `checks` oraz podsumowanie liczby zdrowych/niezdrowych kontroli. Każda kontrola zawiera `name`, `healthy`, `duration` oraz opcjonalnie `message` lub `error`. Pusty obiekt sprawdzający nie zawiera żadnych obserwacji; zadeklaruj kontrole wymagane przez Twoją politykę gotowości przed potraktowaniem raportu jako dowodu gotowości.
