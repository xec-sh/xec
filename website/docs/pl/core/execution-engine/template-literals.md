---
sidebar_label: "Literały szablonowe"
title: "API literałów szablonowych"
description: "Oddziel zaufaną składnię poleceń od danych argumentów dzięki jawnym kontraktom powłoki i argv"
slug: "/pl/docs/core/execution-engine/template-literals"
locale: "pl"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API literałów szablonowych {#template-literals-api}

Tagowany szablon oddziela napisane przez Ciebie polecenie od wartości
otrzymywanych w czasie wykonania. Części literałowe to zaufana składnia programu;
podstawiane wartości to argumenty. Zachowuj tę granicę, gdy wartości pochodzą
od użytkownika, z konfiguracji, pliku, API lub innego polecenia.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Ten przykład wykorzystuje narzędzia POSIX. Wybieraj narzędzia dostępne na
docelowym środowisku wykonania; bezpieczna interpolacja nie czyni składni
powłoki ani samych programów przenośnymi.

## Podstawowe użycie {#basic-usage}

Szablon jest programem powłoki. Operatory w jego tekście literałowym, takie jak
`|`, `&&` oraz `>`, są interpretowane przez wybraną powłokę. Operatory wewnątrz
interpolowanej wartości pozostają danymi.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Tam, gdzie wywoływany program obsługuje jawny separator `--`, użyj go.
Escapowanie zapobiega przekształceniu wartości w kod źródłowy powłoki, ale nie
powstrzyma programu przed potraktowaniem argumentu takiego jak `--delete` jako
opcji.

## Automatyczne escapowanie {#automatic-escaping}

Cytowanie odpowiada docelowej powłoce: słowom w pojedynczym cudzysłowie POSIX,
ciągom literałowym PowerShell lub obsługiwanemu kodowaniu `cmd.exe`. Powłoka
jest wybierana przez konfigurację silnika lub celu, a nie odgadywana na
podstawie samego argumentu.

**Granica wydania:** obsługa otaczających cudzysłowów oraz poniższe reguły
fail-closed (bezpieczne odrzucanie przy błędzie) są poprawkami w **Xec 0.13.0**,
a nie w opublikowanej wersji 0.12.0. W wersji 0.12.0 umieszczaj podstawienia
skalarne poza literałowymi cudzysłowami; gdy potrzebujesz dokładnie dowolnych
danych, używaj jawnych tablic argumentów z `shell: false`.

W Xec 0.13.0 obsługiwane są również zwykłe wartości skalarne w cudzysłowach
POSIX i PowerShell. Nie dodawaj cudzysłowów wyłącznie w celu zabezpieczenia
argumentu; Xec robi to już automatycznie.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Złożone rozwinięcia powłoki, dokumenty here-document, literały w cudzysłowie
ANSI-C oraz interpolacja po znaku ucieczki lub wewnątrz komentarza są
odrzucane, gdy szablon zawiera wartości. Tablice wewnątrz cudzysłowów są
odrzucane, ponieważ jedno cytowane słowo nie może reprezentować kilku
argumentów. Rozwiązuj takie operacje osobno lub użyj skryptu z jawnymi tablicami
argumentów; nie omijaj odrzucenia za pomocą `.raw` dla niezaufanych danych
wejściowych.

Rozwinięcia procentowe w `cmd.exe`, opóźnione rozwinięcia zmiennych oraz znaki
nowej linii nie mogą zostać niezawodnie zneutralizowane przez cytowanie znakiem
daszka (`^`) we wszystkich trybach wywołania. Wzmocniona gałąź `main` odrzuca
takie interpolowane wartości oraz interpolację wewnątrz literałowych cudzysłowów
`cmd`. Właściwą ścieżką jest bezpośrednie wykonanie `argv`. Bajty NUL są
odrzucane, ponieważ systemowe ciągi argumentów nie mogą ich zawierać.

## Bezpośrednie argumenty bez powłoki {#direct-arguments-without-a-shell}

Gdy masz plik wykonywalny i tablicę argumentów, użyj publicznego obiektu
polecenia:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Zachowuje to granice argumentów bez udziału parsera powłoki. Wywoływany program
nadal sam interpretuje swoje opcje i dane wejściowe; zweryfikuj tę semantykę
osobno. Adapter zdalny może wymagać zakodowania `argv` na potrzeby swojego
transportu, więc sprawdź kontrakt danego celu zamiast zakładać, że każdy
protokół zdalny natywnie obsługuje `argv`.

## Typy danych i ich obsługa {#data-types-and-their-handling}

| Wartość | Reprezentacja |
| --- | --- |
| Ciąg znaków (`string`) | Jeden wyescapowany argument |
| Liczba lub wartość logiczna | Jej tekstowa reprezentacja |
| Tablica | Osobne wyescapowane argumenty; pusta tablica nie dodaje żadnego |
| Zwykły obiekt | Tekst JSON jako jeden argument |
| `null` lub `undefined` | Jeden pusty argument, zachowujący swoją pozycję |
| Obietnica (`Promise`/thenable) | Oczekiwana (awaited) przed wyrenderowaniem |
| Wynik wykonania | Jego przycięte wyjście tekstowe |

Wywołaj funkcję, aby użyć zwracanej przez nią wartości; interpolacja samej
referencji do funkcji jej nie wywołuje. Unikaj przekazywania nieserializowalnych
obiektów jako danych wejściowych polecenia: obiekty z cyklami mogą spaść do
swojej reprezentacji tekstowej, co nie stanowi użytecznego kontraktu danych.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Nie używaj `undefined` do pominięcia flagi: dodaje ono pusty argument. Zbuduj
tablicę zawierającą wyłącznie faktycznie potrzebne argumenty.

## Obietnice i wartości asynchroniczne {#promises-and-async-values}

Zwrócony wynik polecenia pozostaje danymi w kolejnej operacji:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Wartości `Promise` są oczekiwane przed uruchomieniem polecenia. Samo utworzenie
wejściowej obietnicy `Promise` może już rozpocząć pracę, więc leniwa ewaluacja
szablonu nie oznacza bezefektowego podglądu całego kodu użytego do zbudowania
jego danych wejściowych.

## Tryb surowy — bez escapowania {#raw-mode---without-escaping}

`$.exec(command)` przyjmuje zaufany, kompletny ciąg polecenia. `$.raw` to
tagowany szablon, który wstawia wartości dosłownie. Oba mechanizmy celowo
nadają swoim danym wejściowym uprawnienia programu powłoki.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Nie buduj tych ciągów z parametrów użytkownika, odpowiedzi API, sekretów ani
wyjścia `stdout` poleceń. Lokalny plik konfiguracyjny nie jest automatycznie
zaufany tylko dlatego, że znajduje się na dysku. Polecenia zadań YAML we
wzmocnionej gałęzi `main` korzystają z tej samej granicy literałów i danych
pakietu Core; nie zamieniają każdej rozwiązanej wartości w kod źródłowy `.raw`.

## Praca ze środowiskiem {#working-with-environment}

Przekazuj środowisko jawnie przez API polecenia:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Dla poświadczeń używaj kontraktu środowiska lub `stdin` danego celu i rejestruj
sekrety na potrzeby maskowania w diagnostyce. Escapowanie nie jest maskowaniem:
umieszczenie sekretu w argumencie może ujawnić go poprzez metadane procesu, nawet
jeśli powłoka nie może go wykonać jako kodu.

## Obsługa błędów w literałach szablonowych {#error-handling-in-template-literals}

Polecenia domyślnie odrzucają obietnicę w przypadku błędu. `.nothrow()` pozwala
zbadać wynik ukończonego polecenia; sprawdź `ok` lub `exitCode`. Nie zamienia
to jednak utraty transportu ani niepotwierdzonego anulowania w sukces.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Oczekuj (await) na polecenie, którego ukończenie ma znaczenie. Utrata
potwierdzenia nie jest dowodem na to, że operacja zdalna nic nie zrobiła, a
powtórzenie polecenia wymaga decyzji specyficznej dla danej operacji.

## Debugowanie literałów szablonowych {#debugging-template-literals}

Tryb szczegółowy (`verbose`) i zdarzenia `command:start` opisują wykonanie. Nie
są one interfejsami API trybu próbnego (dry-run). `ProcessPromise.toString()`
nie ujawnia rozwiązanego planu polecenia. W celu uzyskania weryfikowalnej
automatyzacji oddziel czystą walidację wejścia i planu od wykonania oraz utrzymuj
dostawców wywołujących efekty uboczne poza ścieżkami podglądu.

## Zobacz też {#see-also}

- [Konfiguracja powłoki lokalnej](../../targets/local/shell-config.md)
- [Przenośne skrypty](../../introduction/portable-scripts.md)
- [Kontrakt wartości zadań i podglądu](../../configuration/tasks/overview.md)
- [Błędy wykonania](./features/error-handling.md)
