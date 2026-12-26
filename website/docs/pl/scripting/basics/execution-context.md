---
title: "Kontekst wykonania skryptu"
description: "Wybieraj miejsce uruchamiania poleceń, odczytuj argumenty skryptu oraz jawnie rozdzielaj efekty lokalne i zdalne."
slug: "/pl/docs/scripting/basics/execution-context"
locale: "pl"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Kontekst wykonania skryptu {#script-execution-context}

Skrypt działa w lokalnym procesie Xec. Jego polecenia mogą być uruchamiane lokalnie albo na hoście SSH, w kontenerze Dockera czy w podzie Kubernetesa wskazanym przez CLI. To rozróżnienie ma znaczenie: odczyt lokalnego pliku oraz uruchomienie polecenia na serwerze to odrębne efekty.

## Zrozumienie `$target` i `$` {#understanding-target-and-}

| Silnik | Gdzie uruchamiane są jego polecenia |
| --- | --- |
| `$` | Lokalna maszyna uruchamiająca Xec |
| `$target` | Cel wybrany przez `xec run`, `xec on` lub `xec in` |

Polecenia `xec run inspect.ts`, `xec inspect.ts` i `xec -e` wiążą oba silniki z maszyną lokalną. `xec on hosts.staging inspect.ts` wiąże `$target` ze skonfigurowanym hostem SSH; `$` pozostaje lokalny. Wybór zdalnego celu nie przenosi samego skryptu.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Nieudane zdalne polecenie nie może przełączać się awaryjnie na `$`: zmieniłoby to maszynę, na której wykonywana jest operacja. Obsłuż awarię lub zatrzymaj przepływ pracy.

## Globalne zmienne kontekstowe {#global-context-variables}

Xec udostępnia te wartości podczas ładowania skryptu:

| Zmienna globalna | Znaczenie |
| --- | --- |
| `$` | Lokalny wywoływalny silnik wykonania |
| `$target` | Wywoływalny silnik wykonania powiązany z wybranym celem |
| `$targetInfo` | Tożsamość i konfiguracja celu |
| `args` | Argumenty przekazane do skryptu, bez ścieżki pliku wykonywalnego i skryptu |
| `argv` | Interpreter, ścieżka skryptu, a następnie argumenty skryptu |
| `__filename`, `__dirname` | Lokalny plik i katalog skryptu |

Te zmienne globalne należą do runnera Xec. Zwykłe `node inspect.ts` ich nie dostarcza. Biblioteki przeznaczone dla obu środowisk powinny przyjmować silnik jako argument zamiast polegać na globalnym kontekście.

### Informacje o celu {#target-information}

`$targetInfo.type` przyjmuje wartość `local`, `ssh`, `docker` lub `kubernetes`. Pole `name` identyfikuje wybrany cel; `host`, `container`, `pod` oraz `namespace` to opcjonalne metadane dla odpowiedniego typu celu.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Wykorzystuj tę tożsamość do weryfikacji warunków wstępnych skryptu. Nie loguj całego obiektu `config`: może on zawierać ustawienia uwierzytelniania.

## Funkcje pomocnicze {#utility-functions}

Runner dostarcza również narzędzia z `@xec-sh/ops`, w tym `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` i `csv`. Narzędzia terminalowe obejmują `log`, `echo`, `prism`, `kit` i `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Narzędzia systemu plików działają na maszynie lokalnej, nawet gdy `$target` jest zdalny. `glob` zwraca ścieżki względne względem katalogu roboczego z separatorami `/` na każdej platformie; `{ absolute: true }` zwraca natywne ścieżki bezwzględne. `*` dopasowuje w obrębie jednego katalogu, a `**` może przechodzić przez katalogi. Zobacz [konfigurację TypeScript](./typescript-setup.md#type-definitions-for-global-context), aby zapoznać się z pełnymi deklaracjami globalnymi i konfiguracją edytora.

## Praca z wieloma celami {#working-with-multiple-targets}

Uruchom ten sam skrypt na zadeklarowanym celu:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Wewnątrz skryptu używaj `$target` dla poleceń przeznaczonych dla tego wyboru. Jeśli skrypt wymaga określonego typu celu, odrzuć niezgodny wybór przed wprowadzeniem zmian:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

W przypadku kilku niezależnie skonfigurowanych celów w jednym przepływie pracy użyj [adapterów Core](../../core/execution-engine/adapters/concept.md) lub [potoku](../../ops/pipeline.md). Wykorzystuj ponownie ich kontrakty połączeń i anulowania zamiast wywoływać kolejny proces CLI w celu odtworzenia celu.

## Parsowanie parametrów {#parameter-parsing}

Skrypt otrzymuje surowe `args`. Dostarczona funkcja `parseArgs` obsługuje proste flagi, pary `--key=value` oraz argumenty pozycyjne:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Wartości pozostają ciągami znaków lub wartościami logicznymi. Zweryfikuj wymagane wartości przed wykonaniem efektów. Gdy przepływ pracy potrzebuje typowanych opcji, tekstu pomocy lub uzupełniania, zdefiniuj [polecenie projektu](../../commands/custom/creating-commands.md) ze schematem poleceń Xec zamiast budować kolejny parser argumentów.

Flagi należące do CLI, takie jak `--watch` i `--dry-run`, są konsumowane przez runner. Umieść je po `--`, aby przekazać je do skryptu: `xec run inspect.ts -- --dry-run`. Skrypt otrzymujący taki argument musi samodzielnie zaimplementować swoje zachowanie trybu próbnego.

## Izolacja kontekstu {#context-isolation}

Wywołanie CLI posiada własny proces. Xec przywraca wstrzyknięte zmienne globalne po zakończeniu skryptu. Nie uruchamia jednak skryptu w piaskownicy i nie śledzi dowolnych wartości przypisanych do `globalThis`.

Tryb obserwacji (`watch`) ponownie uruchamia kod w tym samym procesie. Pomocniki o zasięgu modułu oraz jawne sprzątanie zapobiegają wyciekom stanu, timerów lub zasobów pomiędzy uruchomieniami. Uruchamiaj wyłącznie skrypty i importy, którym ufasz.

## Kontekst REPL {#repl-context}

Uruchom interaktywny runner poleceniem `xec run --repl`. Zapewnia on te same lokalne silniki oraz globalne narzędzia pomocnicze. Polecenia REPL Node, takie jak `.help` i `.clear`, są poleceniami z kropką, a nie funkcjami JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Rozszerzanie własnego kontekstu {#custom-context-extension}

Preferuj zwykłą funkcję z jawnym argumentem silnika. Można ją importować, testować i używać lokalnie lub zdalnie bez modyfikowania zmiennych globalnych:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Zmienne środowiskowe {#environment-variables}

Polecenia lokalne dziedziczą środowisko lokalnego procesu. Środowisko zdalnych poleceń deklaruj jawnie za pomocą `.env()`; nie zakładaj, że cel posiada Twoje lokalne zmienne ani narzędzia.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec odczytuje `XEC_CONFIG`, aby wybrać plik konfiguracyjny, `XEC_PROFILE`, aby wybrać profil, oraz `XEC_DEBUG` dla wyjścia debugowania. Nadpisania konfiguracji są ograniczone do obsługiwanych ścieżek danych, takich jak `XEC_VARS_APP_NAME`; zmienna środowiskowa nie może zastąpić polecenia zadania. Zobacz [zmienne środowiskowe](../../configuration/variables/environment.md), aby poznać dokładny kontrakt konfiguracji. Sekrety przekazywać należy przez przeznaczone do tego środowisko lub dostawcę sekretów, utrzymując ich wartości poza ciągami poleceń oraz logami.

## Dobre praktyki {#best-practices}

- Waliduj cel i argumenty przed wprowadzeniem zmian.
- Utrzymuj lokalne przygotowania na `$`, a operacje na wybranym celu na `$target`.
- Używaj interpolacji w tagowanych szablonach dla danych; użyj `exec` z `args` i `shell: false`, gdy powłoka nie jest potrzebna.
- Zachowuj błędy i anulowanie. `.nothrow()` pozwala sprawdzić kod wyjścia ukończonego polecenia; nie dowodzi jednak, że utracona operacja zdalna nie wywołała efektu.
- Zarządzaj tworzonymi przez siebie zasobami i oczekuj na ich sprzątanie w bloku `finally`.

## Kompletny przykład {#complete-example}

Ta inspekcja tylko do odczytu wymaga Node na wybranym celu. Awaria po stronie celu przerywa skrypt; nigdy nie ponawia polecenia lokalnie.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Powiązane poradniki {#related-guides}

- [Przenośne skrypty](../../introduction/portable-scripts.md)
- [Konfiguracja TypeScript](./typescript-setup.md)
- [Polecenia projektu](../../commands/custom/creating-commands.md)
- [Obsługa błędów](../../core/execution-engine/features/error-handling.md)
