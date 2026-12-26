---
title: "run"
description: "Uruchamianie zadania projektu, lokalnego programu JavaScript lub TypeScript albo interaktywnej ewaluacji"
slug: "/pl/docs/commands/built-in/run"
locale: "pl"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` wybiera nazwane zadanie lub ładuje lokalny plik JavaScript/TypeScript. Użyj
[polecenia projektu](../custom/creating-commands.md), gdy operacja potrzebuje własnych opcji,
pomocy oraz wielokrotnego użycia w interfejsie CLI.

## Składnia {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Użyj `pnpm exec xec`, aby uruchomić CLI przypięte do bieżącego projektu. `run` wykonuje kod w
środowisku uruchomieniowym, które uruchomiło Xec; nie wybiera Node, Bun ani Deno poprzez
flagę środowiska uruchomieniowego dla pojedynczego polecenia.

## Wybór pliku lub zadania {#choosing-a-file-or-task}

Nazwa zawierająca `.`, `/` lub `\` jest traktowana jako ścieżka pliku. W przeciwnym razie Xec szuka
skonfigurowanego zadania, a następnie istniejącego pliku bez rozszerzenia. Użyj `./script`, aby
jawnie wskazać plik. Pliki JavaScript i TypeScript przechodzą przez moduł ładujący skrypty;
nie jest to uniwersalny mechanizm wykonywania plików shebang ani dowolnych plików binarnych.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Pole `script:` w konfiguracji zadania jest również ścieżką pliku, a nie kodem źródłowym wstawionym bezpośrednio.

## Opcje {#options}

| Opcja | Zachowanie |
| --- | --- |
| `-e, --eval <code>` | Ewaluacja lokalnego kodu JavaScript w kontekście skryptu Xec |
| `--typescript` | Włączenie transformacji TypeScript dla ewaluacji w linii/REPL; pliki `.ts` są obsługiwane przez moduł ładujący |
| `--repl` | Uruchomienie interaktywnego ewaluatora |
| `--watch` | Obserwowanie pliku skryptu i ponowne uruchomienie w nowym procesie po zmianie |
| `-p, --param <key=value>` | Nazwany parametr zadania; powtórz, aby przekazać wiele parametrów |
| `-c, --config <path>` | Wybór jawnego pliku konfiguracji zadań zamiast automatycznego wyszukiwania plików projektu |
| `--dry-run` | Wzmocniona gałąź `main`: podgląd bez ładowania/ewaluacji programów lub wykonywalnych wartości konfiguracyjnych |
| `--verbose`, `--quiet` | Kontrola diagnostyki polecenia |

Tryb obserwacji dotyczy wykonywania plików, a nie nazwanych zadań czy `--eval`. Ponownie uruchamia on
program; nie zapewnia własności aplikacji, kontroli kondycji ani wycofania zmian.
Użyj właściciela środowiska uruchomieniowego aplikacji, gdy te gwarancje mają znaczenie.

Ogólne flagi formatowania wyjścia nie konwertują dowolnego wyjścia `console.log` skryptu
na ustrukturyzowany JSON. Program przeznaczony do automatyzacji powinien samodzielnie emitować
stabilny, czytelny maszynowo wynik oraz sygnalizować błąd niezerowym kodem wyjścia lub rzuconym wyjątkiem.

## Argumenty skryptu {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Separator `--` zapobiega przechwytywaniu flag specyficznych dla skryptu przez Xec. Skrypt
otrzymuje pozostałe ciągi znaków przez `args` oraz kontekst skryptu;
Xec nie wnioskuje schematu argumentów aplikacji.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Skrypty działają lokalnie, nawet gdy wybierają cel poleceń SSH/kontener/pod.
Tylko polecenia wywoływane przez ten cel działają zdalnie. Dowolne operacje na systemie plików i
żądania HTTP pozostają w lokalnym procesie JavaScript.

## Parametry zadania {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Wartości rozpoznają typy logiczne, liczby oraz poprawny JSON. Nadal obowiązuje cytowanie powłoki;
łańcuchy JSON wymagają podwójnych cudzysłowów wewnątrz argumentu cytowanego w powłoce. Nazwy z kropkami
pozostają dosłownymi kluczami zamiast tworzyć zagnieżdżone obiekty. Jawne pary `-p` mają
pierwszeństwo przed parametrami sparsowanymi z końcowych tokenów zadania. Nienazwane argumenty zadania
są odrzucane.

Definicja parametrów zadania określa wymagane wartości, wartości domyślne, typy i
granice. Przekazany parametr nie uprawnia do traktowania jego zawartości jako kodu źródłowego powłoki.
Zobacz [parametry zadań](../../configuration/tasks/simple-tasks.md#parameters).

## Podgląd i granica wydania {#preview-and-release-boundary}

Opublikowana wersja **0.12.0** nie respektuje `--dry-run` przy wykonywaniu skryptów/ewaluacji i zawiera niebezpieczną
interpolację surowych poleceń YAML. Nie używaj opcji dry-run z tamtego wydania jako gwarancji braku skutków
ubocznych ani nie przekazuj niezaufanych danych wejściowych do jego poleceń YAML.

W wersji **Xec 0.13.0** flaga `--dry-run` nie ładuje skryptów, nie ewaluuje kodu w linii,
nie uruchamia REPL, nie rozwiązuje celów zadań, nie wykonuje warunków ani nie inicjalizuje dostawców sekretów.
Jeśli konfiguracja wymaga `${cmd:...}` lub wartości z dostawcy sekretów, podgląd kończy się niepowodzeniem z
jawnym powodem nieznanej wartości, nawet jeśli konfiguracja była wcześniej zaufana.
Podglądy zadań pokazują zdefiniowane operacje z nieewaluowanymi wartościami. Nie są one
potwierdzeniami wykonania, kontrolą gotowości celów ani symulowanym wycofaniem zmian.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Przed poleganiem na nowym zachowaniu upewnij się, że zainstalowane jest wydanie zawierające te poprawki.

## Błędy i wyniki {#errors-and-results}

Niepowodzenie zadania powoduje błąd CLI. Niezerowy kod wyjścia ukończonego polecenia zostaje
zachowany. Anulowanie lub utracone potwierdzenie mogą pozostawić nieznany wynik;
przed ponowieniem efektu ubocznego sprawdź stan bazowej operacji.

Wywołujący z poziomu biblioteki używają `TaskManager.run()` i sprawdzają `TaskResult.success`. Niepowodzenie zadania
może zostać zwrócone jako wynik zamiast odrzuconej obietnicy Promise. Skrypt,
który przechwytuje błąd i kończy działanie normalnie, zgłasza sukces swojemu wywołującemu.

`run` jest implementowane przez `RunCommand`, `TaskManager`, `TaskExecutor` oraz współdzielony
adapter `ScriptLoader`. Konfiguracja i zadania znajdują się w `@xec-sh/ops`; nie ma
osobnego `ScriptRunner` ani zduplikowanego silnika konfiguracji specyficznego dla CLI.

## Zobacz też {#see-also}

- [Zadania](../../configuration/tasks/overview.md)
- [CLI, skrypty i API biblioteczne](../../introduction/when-to-use.md)
- [Polecenia projektu](../custom/creating-commands.md)
- [Dokumentacja poleceń](../cli-reference.md)
