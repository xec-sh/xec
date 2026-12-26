---
title: "Konfiguracja TypeScript"
description: "Konfiguracja TypeScript, typy publiczne i walidacja dla skryptów Xec"
slug: "/pl/docs/scripting/basics/typescript-setup"
locale: "pl"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Konfiguracja TypeScript dla skryptów Xec {#typescript-configuration-for-xec-scripts}

Xec ładuje skrypty TypeScript bezpośrednio. Transpilacja czyni skrypt
wykonywalnym, a `tsc --noEmit` osobno waliduje typy przed uruchomieniem.

## TypeScript bez konfiguracji {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Moduł ładujący skrypty obsługuje rozszerzenia `.ts`, `.mts` oraz JavaScript.
Skrypty nie są środowiskiem renderowania JSX.

## Wbudowane definicje typów {#built-in-type-definitions}

Korzystaj z publicznych typów pakietu zamiast odtwarzać interfejsy lokalnie:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Tworzenie projektu TypeScript {#creating-a-typescript-project}

### Podstawowa konfiguracja {#basic-setup}

Zadeklaruj bezpośrednio importowane pakiety w projekcie skryptu. Globalnie
zainstalowane CLI nie udostępnia swoich deklaracji TypeScript niepowiązanemu
projektowi.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Użyj rozwiązywania modułów zgodnego z ESM w `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Utwórz `xec-env.d.ts` z importem z następnej sekcji, a następnie zweryfikuj i uruchom:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Definicje typów dla kontekstu globalnego {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Ładuje to te same deklaracje, które są sprawdzane względem prawdziwego CLI
w testach Xec:

- `$`: lokalny wywoływalny silnik Core.
- `$target`: wybrany silnik dla `xec run`, `xec on` lub `xec in`.
- `$targetInfo`: metadane `TargetInfo` z Loadera; pola `name` i `type` są wymagane.
- `args` i `argv`: argumenty skryptu i kontekst wywołania.
- `use` i `x`: pomocnicze funkcje dynamicznego ładowania modułów.
- Narzędzia Ops, w tym `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`,
  `parseArgs`, `log`, `prism` oraz `kit`.
- Przestrzeń nazw typów `Xec` oraz jej publiczne typy Core i konfiguracji.

`__filename` i `__dirname` są wstrzykiwane w czasie wykonywania i deklarowane
przez typy Node. `fetch` jest dostarczane przez środowisko uruchomieniowe.
`$config`, `chalk`, `_` i `dayjs` nie są zmiennymi globalnymi Xec. Zależności
aplikacji importuj jawnie. Nie utrzymuj drugiej listy `declare global` obok
deklaracji pakietu.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Te deklaracje opisują skrypty wykonywane przez Xec. Samo zaimportowanie pliku
deklaracji nie wstrzykuje zmiennych globalnych do zwykłego wykonania `node`.

## Zaawansowane wzorce typów {#advanced-type-patterns}

### Własne konstruktory poleceń {#custom-command-builders}

Używaj istniejącego skonfigurowanego silnika zamiast wprowadzać kolejną klasę
konstruktora poleceń. Każde wywołanie konfiguracyjne zwraca kontekst wykonania:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Strażnicy typów wyników {#result-type-guards}

Rzeczywisty wynik zawiera już swój status. `ok` wymaga zarówno pomyślnego kodu
wyjścia, jak i braku sygnału kończącego:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Generyczne opakowania poleceń {#generic-command-wrappers}

Współdzielona funkcja pomocnicza `retry` przyjmuje fabrykę i zachowuje jej
wywnioskowany typ wyniku. Ponowne wywołanie `await` na istniejącym
`ProcessPromise` nie powtarza wykonania.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Ponawiaj tylko operacje, których powtórzone efekty uboczne są akceptowalne.
Nieznany stan ukończenia zdalnej mutacji wymaga uzgodnienia stanu, a nie
automatycznego ponowienia.

## Importy modułów i pakiety NPM {#module-imports-and-npm-packages}

### Importy dynamiczne z typami {#dynamic-imports-with-types}

Zwykły dynamiczny import zachowuje wyeksportowane typy pakietu:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` potrafi rozwiązywać lokalne lub zdalne moduły w czasie wykonywania. Nie
potrafi jednak wytworzyć deklaracji czasu kompilacji dla niezadeklarowanego
zdalnego pakietu. Zainstaluj i przypnij pakiet, gdy skrypt wymaga statycznego
sprawdzania typów; unikaj wymyślonych interfejsów ambientowych, które jedynie
zakładają kształt zdalnego API.

W opublikowanym kodzie źródłowym 0.13.0 brakujący import bezpośredni (bare import)
kończy się błędem lokalnie. Loader nie ujawnia wewnętrznej nazwy pakietu do CDN
ani nie pobiera publicznego pakietu o tej nazwie. Zdalne rozwiązywanie wymaga
jawnego URL lub zdalnego prefiksu, takiego jak `npm:`. Moduły te są wybierane
przez aplikację i nie stanowią własnych zależności uruchomieniowych Xec.

### Integralność modułów zdalnych {#remote-module-integrity}

Pobrane moduły wykonują się z uprawnieniami procesu. Loader weryfikuje zdalne
bajty przed wykonaniem i zapisuje ich skróty w swoim pliku blokady modułów.
Ta kontrola integralności nie izoluje zachowania modułu w piaskownicy.

| Tryb | Zachowanie |
| --- | --- |
| `lockfile` | Zapisuje skrót przy pierwszym pobraniu i wymaga zgodności kolejnych bajtów. |
| `strict` | Wymaga wcześniej zapisanego URL i skrótu. |
| `off` | Wyłącza wyłącznie weryfikację skrótów; polityka protokołów i hostów nadal obowiązuje. Nieodpowiednie dla zaufanych danych wejściowych budowania lub wdrożenia. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Przechowuj zarówno `module-lock.json`, jak i sąsiadujący katalog
`module-lock.json.pins/` wraz ze zweryfikowanymi danymi wejściowymi wydania. W
opublikowanej wersji 0.13.0 plik JSON jest deskryptorem magazynu w wersji v2;
każdy plik w katalogu przypina jeden kanoniczny URL do dokładnych bajtów UTF-8,
włączając początkowy BOM. Współbieżni zapisujący mogą dodawać różne przypięcia,
ale nie mogą zastąpić istniejącego skrótu. Tożsamość URL obejmuje ciąg
zapytania (query); zapisywane diagnostyczne adresy URL pomijają poświadczenia
oraz wartości parametrów zapytania.

Po wykryciu niezgodności sprawdź zamierzone źródło nadrzędne przed zmianą
danych zaufania. Usunięcie przypięcia w celu uciszenia błędu spowodowałoby
zaakceptowanie nowego kodu przy kolejnym użyciu. Starsze blokady
przekształconego kodu źródłowego oraz mutowalne migawki v2 są odrzucane bez
zmian; przed jawnym utworzeniem niezmiennego magazynu przejrzyj ich źródła.

Pobieranie HTTP ma jeden wspólny limit czasu obejmujący ponowienia,
przekierowania i treść odpowiedzi. Każdy przeskok musi spełniać politykę
hostów; niestandardowe nagłówki pozostają w oryginalnym pochodzeniu (origin)
i omijają współdzieloną pamięć podręczną odpowiedzi. Każde źródło jest
ograniczone do 8 MiB, wliczając odpowiedzi bez nagłówka długości treści.
Natywne przygotowanie grafu przyjmuje domyślnie 30 sekund, 128 adresów URL,
32 MiB łącznego kodu źródłowego oraz cztery współbieżne pobrania. Skonfiguruj
opcje `graph` loadera, aby ustawić inne limity.

### Natywne grafy modułów {#native-module-graphs}

Loader w opublikowanej wersji 0.13.0 przygotowuje każdą literalną zależność
zdalną przed ewaluacją punktu wejścia. Natywny ESM zachowuje cykle, żywe
powiązania (live bindings), eksporty domyślne oraz top-level await. Błędna
zależność przerywa wykonanie przed wystąpieniem efektów ubocznych modułu.
Zwykły JavaScript nie jest paczkowany ani przepisywany; TypeScript/JSX korzysta
ze współdzielonego transformatora.

Zdalne grafy wymagają zależności HTTP(S) ESM lub jawnych modułów wbudowanych
`node:`. Pakiety bez prefiksu (bare packages), CommonJS, atrybuty importu oraz
zasoby są odrzucane. Prefiksy dostawców wybierają adresy URL; nie konwertują
dowolnych pakietów do obsługiwanego ESM. Użyj zweryfikowanego punktu końcowego
ESM. Rozwiązywanie metadanych i map eksportów pakietów JSR nie jest
zaimplementowane.

Użyj `ModuleLoader.prepare(specifier, { signal })`, aby zweryfikować cel
zdalny bez jego ewaluacji. W przypadku wyliczanego importu dynamicznego
przygotuj możliwe cele przed wywołaniem wyeksportowanej funkcji. Nieprzygotowany
cel kończy się błędem `MODULE_NOT_PREPARED` bez wysłania żądania sieciowego.
Opakowanie błędu w czasie wykonywania może zachować komunikat bez
niestandardowego kodu błędu.

`ModuleGraph` zarządza także lokalnymi grafami poleceń. Wymaga natywnego
synchronicznego `module.registerHooks` (Node 22.15 lub nowszy z tą funkcją).
Natywne testy obejmują Node 22/24 oraz Deno 2.9.8. Node 20 i Bun odrzucają
tworzenie grafu przed rozpoczęciem pobierania; istniejące API skryptów zachowują
swoje zadeklarowane wsparcie środowisk uruchomieniowych.

Utrzymuj loader lub graf przy życiu do czasu rozstrzygnięcia wyeksportowanych
wywołań zwrotnych, a następnie wywołaj `dispose()`. Wywołanie `dispose()`
odrzuca operację przy aktywnym przygotowaniu lub ewaluacji. `AbortSignal`
anuluje przygotowanie i opróżnia żądania; nie potrafi przerwać już
wykonującego się kodu JavaScript ani top-level await. Użyj izolacji procesów,
gdy samo wykonanie wymaga twardego limitu czasu.

Wielokrotne importy na tym samym właścicielu współdzielą tę samą przestrzeń nazw
oraz efekty uboczne. `clearCache()` czyści odpowiedzi HTTP przy zachowaniu
przypięć, plików wywołujących i żywych tożsamości modułów; odrzuca wywołanie
przy aktywnych operacjach na modułach. `cache: false` wyłącza przechowywanie
odpowiedzi, ale zachowuje tę natywną tożsamość. Wywołanie `dispose()` nie
wyładowuje rejestru ESM środowiska uruchomieniowego; do nieograniczonego
przeładowywania użyj świeżego procesu.

Osobny `ModuleExecutor` domyślnie używa ESM i wymaga jawnego wyboru
CommonJS/UMD. Błędy wykonania nigdy nie są ponawiane w innym formacie. Ewaluacja
kodu wstawionego (inline) wymaga zapisywalnego katalogu roboczego, aby importy
zachowały znaczenie względne do projektu.

### Typy pakietów NPM {#npm-package-types}

Korzystaj z wbudowanego `fetch` i waliduj dane zewnętrzne w czasie wykonywania.
Sama asercja typu nie waliduje JSON-a:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Typy konfiguracji {#configuration-types}

### Typowany dostęp do konfiguracji {#typed-configuration-access}

Wczytaj publiczne API konfiguracji jawnie i użyj jego rzeczywistego typu konfiguracji:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Nazwane cele są pogrupowane pod kluczami `hosts`, `containers` i `pods`. Nie
tworzą płaskiej mapy, a `$targetInfo.config` zawiera wyłącznie konfigurację
wybranego celu.

## Obsługa błędów z typami {#error-handling-with-types}

### Własne typy błędów {#custom-error-types}

Zachowuj oryginalną przyczynę przy dodawaniu kontekstu aplikacji:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Integracja z IDE {#ide-integration}

### Konfiguracja VS Code {#vs-code-setup}

Używaj wersji TypeScript zainstalowanej w projekcie oraz tego samego pliku
`tsconfig.json`, co w CI. Dla standardowego pakietu TypeScript ścieżką SDK
obszaru roboczego jest `node_modules/typescript/lib`. Jeśli korzystasz
z aliasu kompilatora lub kompilatora natywnego, skonfiguruj SDK obsługiwane
przez edytor zamiast zakładać istnienie tej ścieżki.

Lokalną instalację CLI można debugować bez pośrednictwa skryptów opakowujących powłoki:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Testowanie skryptów TypeScript {#testing-typescript-scripts}

### Testy jednostkowe {#unit-testing-with-jest}

Te same funkcje aplikacji można testować w wybranym runnerze. Opublikowane
narzędzia pomocnicze fixture Xec wymagają **Vitest**, dlatego poniższe
przykłady wykorzystują ten runner:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Testy integracyjne {#integration-testing}

Testuj prawdziwe API wykonawcze bez fabrykowania `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Zobacz [Testowanie poleceń](../../commands/custom/command-testing.md) w celu
poznania testów na granicy CLI i izolowanych testów SSH. Utrzymuj widoczne
powody pominięcia testów integracyjnych.

## Dobre praktyki {#best-practices}

1. Waliduj typy przed wykonywaniem skryptów wywołujących efekty uboczne.
2. Importuj typy publiczne zamiast utrzymywać kopie lub szerokie deklaracje `any`.
3. Waliduj dane wejściowe użytkownika i zewnętrzny JSON przed zawężeniem ich typów.
4. Oczekuj na zakończenie operacji i sprzątanie zasobów; zachowuj anulowanie i przyczyny błędów.
5. Utrzymuj logikę wdrożeń, wydań i ponowień w istniejących współdzielonych API.

## Kompletny przykład TypeScript {#complete-typescript-example}

Użyj `pnpm exec xec release VERSION --prepare --dry-run` wraz z
[poleceniem wydania obszaru roboczego](../../ops/release.md#use-the-library-in-another-workspace),
aby sprawdzić wydanie. Przydatnym rozszerzeniem TypeScript jest specyficzne dla
projektu sprawdzenie rzeczywistego archiwum. Załóżmy, że pakiet katalogowy musi
dostarczać schemat mimo braku wpisu w `exports`.

Zapisz poniższy kod jako `.xec/lib/verify-catalog.ts`. Przykład wykorzystuje
zwalidowaną listę plików względną do pakietu dostępną w Xec 0.13.10. Przypnij
`@xec-sh/ops` obok CLI jako dokładną zależność deweloperską obszaru roboczego.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Zaimportuj `verifyCatalog` z `../lib/verify-catalog.ts` w poleceniu i ustaw
`verifyArtifact: verifyCatalog` w `workspaceRelease`. Xec sprawdził już manifest
oraz wylistował zawartość archiwum. Ścieżki pomijają prefiks `package/`.

Przetestuj, wykluczając `schema.json` z listy `files` pakietu w tymczasowym
obszarze roboczym. Przygotowanie powinno odrzucić archiwum nawet wtedy, gdy
plik źródłowy istnieje.
