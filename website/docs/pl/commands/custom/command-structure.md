---
title: "Struktura poleceń"
description: "Jak zbudowane są wbudowane polecenia CLI i jak wywołania do nich trafiają"
slug: "/pl/docs/commands/custom/command-structure"
locale: "pl"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Struktura poleceń {#command-structure}

Jak zbudowane są wbudowane polecenia CLI i w jaki sposób wywołanie do nich
dociera. Jest to dokumentacja wewnętrzna — nic z tego nie jest wymagane do
pisania własnych poleceń; w tej sprawie zobacz
[Tworzenie poleceń](./creating-commands.md).

## Układ źródeł {#source-layout}

- `apps/xec/src/main.ts` — konfiguracja programu i trasowanie wywołań
- `apps/xec/src/utils/command-manifest.ts` — nazwy, opisy i aliasy wbudowanych
  poleceń
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  obsługa opcji
- `apps/xec/src/commands/*.ts` — jeden moduł na wbudowane polecenie
- `apps/xec/src/utils/cli-command-manager.ts` — wykrywanie i ładowanie
  dynamicznych poleceń z katalogu `.xec/commands/`

## Manifest poleceń {#the-command-manifest}

`xec --help` potrzebuje nazwy oraz jednej linii opisu dla każdego polecenia — a nie
ich implementacji. Manifest zawiera metadane wymagane przez pomoc bez
natychmiastowego importowania każdej implementacji i jej zależności. Moduł
polecenia jest importowany dopiero wtedy, gdy polecenie zostanie faktycznie wywołane:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Rozbieżności między manifestem a rzeczywistymi modułami wykrywa test
`apps/xec/test/command-manifest.test.ts`, który ładuje każdy moduł i kończy się
błędem, jeśli oba się nie zgadzają.

Przy uruchomieniu `registerBuiltInCommands()` (w `main.ts`) importuje jeden
moduł, do którego odnosi się rozpoznane słowo polecenia (`findCommand()`
rozwiązuje nazwy i aliasy — `xec cfg` ładuje moduł `config`). Każde inne
polecenie jest rejestrowane jako zaślepka (stub) zawierająca wyłącznie nazwę,
opis i aliasy z manifestu. Główny parser odróżnia wartości opcji od słowa
polecenia: `xec --cwd /x config get` wybiera `config`, a nie `/x`. Jeśli
wywołana zostanie opisana zaślepka, jej akcja rejestruje właściwy natywny
schemat i parsuje wywołanie.

Polecenia dynamiczne są traktowane tak samo: ich nazwa, opis oraz dosłowne
ciągi znaków `.alias()` są odczytywane z tekstu źródłowego bez importowania
pliku, a moduł jest importowany dopiero przy wywołaniu. Dlatego opis i aliasy
polecenia dynamicznego pojawiają się w `--help` bez uruchamiania samego pliku.

## BaseCommand {#basecommand}

Każde wbudowane polecenie jest klasą dziedziczącą po `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Konstruktor przyjmuje konfigurację
deklaratywną; `create()` zamienia ją w obiekt `Command` biblioteki commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` dodaje do każdego polecenia trzy opcje — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` oraz `--dry-run` — a także
zadeklarowane argumenty, aliasy i opcje niestandardowe. Krótkie `-v` i `-q`
należą do programu głównego; długie `--verbose` i `--quiet` są również
rejestrowane na poleceniu. Zadeklarowana flaga nie oznacza, że każde polecenie
obsługuje każdy format wyjścia lub podgląd: właściwa akcja weryfikuje te
kombinacje przed wywołaniem efektów. Zadeklarowane przykłady są dołączane do
wyjścia `--help`.

### Od argv do execute() {#from-argv-to-execute}

Procedura obsługi akcji instalowana przez `create()` rozpakowuje sygnaturę
wywołania commander `(...positionals, options, command)`, scala opcje polecenia
z flagami `verbose`/`quiet` głównego programu, zachowuje informację o pochodzeniu
opcji w Commanderze, uruchamia hak `validateOptions` (jeśli został
zadeklarowany), konfiguruje formater wyjścia i na końcu wywołuje:

`this.execute([...positionalArgs, this.options])`. Jest to wewnętrzny kształt wywołania, a nie samodzielny skrypt.

Wewnątrz `execute()` scalony obiekt opcji jest więc **ostatnim** elementem,
a argumenty pozycyjne znajdują się przed nim — schemat, za którym podąża każde
polecenie:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Wszystko, co zostanie rzucone z `execute()`, jest przechwytywane przez obsługę
akcji i przekazywane do `handleError()` z `@xec-sh/ops`, które wypisuje
rozszerzony błąd i kończy proces kodem z mapowania `getExitCode()` — tabela
znajduje się w [dokumentacji referencyjnej CLI](../cli-reference.md#exit-codes).

### Rejestracja {#registration}

Moduł polecenia domyślnie eksportuje funkcję, która je rejestruje:

Wbudowana funkcja rejestrująca tworzy instancję klasy polecenia i przekazuje
`cmd.create()` do `program.addCommand(...)`. Polecenia projektu korzystają z
publicznej rejestracji `command(program)` pokazanej w
[Tworzeniu poleceń](./creating-commands.md) i nie importują wewnętrznych klas
`RunCommand` ani `BaseCommand`.

### Funkcje pomocnicze obsługujące konfigurację {#configuration-aware-helpers}

`BaseCommand` udostępnia mechanizmy potrzebne poleceniu do pracy z
konfiguracją projektu; wszystkie są inicjalizowane na żądanie przez
`initializeConfig()`:

- `initializeConfig(options)` — buduje `ConfigurationManager` (z uwzględnieniem
  `--config` i profilu), `TargetResolver` oraz `TaskManager`.
- `getCommandDefaults()` — własne wartości domyślne polecenia z sekcji
  `commands.<name>` w konfiguracji; `applyDefaults()` scala je dopiero po
  walidacji względem rzeczywistego natywnego schematu. Wartości jawne mają
  pierwszeństwo przed skonfigurowanymi, a konfiguracja nadpisuje domyślne
  wartości parsera. Uczestniczą w tym tylko polecenia deklarujące obsługę
  domyślnych wartości konfiguracji.
- `resolveTarget(spec)` / `findTargets(pattern)` — wyszukiwanie
  skonfigurowanych celów (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — mapuje rozwiązany cel na silnik wykonawczy:
  `local` zwraca globalny obiekt `$`, a `ssh`/`docker`/`kubernetes` zwracają
  `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` zbudowane na podstawie konfiguracji
  celu (w tym polityki kluczy hosta SSH oraz zmiennych `env` dla danego celu).

### Funkcje pomocnicze wyjścia i interakcji {#output-and-interaction-helpers}

Jednolity UX wynika z klasy bazowej, a nie z poszczególnych poleceń:
`output()`/`table()` przechodzą przez `OutputFormatter` i respektują
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` oraz `log()`
uwzględniają tryb cichy; akcje interaktywne korzystają z `@xec-sh/kit` i muszą
jawnie obsługiwać anulowanie; `isDryRun()`/`isVerbose()`/`isQuiet()` odczytują
scalone opcje.

### SubcommandBase {#subcommandbase}

Polecenia będące grupami podpoleceń (jednym z nich jest `docker`) dziedziczą po
`SubcommandBase`, implementują `setupSubcommands(command)` i dziedziczą metodę
`execute()`, która wyświetla pomoc, gdy nie podano żadnego podpolecenia.

`ConfigAwareCommand` jest aliasem wstecznej kompatybilności dla `BaseCommand` —
niektóre moduły nadal importują go pod tą nazwą.

## Trasowanie wywołań {#invocation-routing}

`run()` w `main.ts` trasuje bieżące źródła w następującej kolejności. Jawna
granica lokalnego `argv` oraz poprawiony zakres opcji są nowsze niż wersja npm
0.12.0:

1. Samodzielne `--version`/`-V` wypisuje wersję i kończy działanie — bez
   ładowania poleceń i bez odczytu konfiguracji.
2. Rozwiązanie opcji głównych i zastosowanie `--cwd`. Jawne
   `-- <executable> [args]` uruchamia lokalne `argv` bez ładowania poleceń
   projektu, konfiguracji czy celów.
3. Wykrycie wybranego natywnego polecenia. Główne `-e` / `--eval` oraz `--repl`
   kierują przez polecenie `run`; te same zapisy po słowie polecenia należą do
   tego polecenia lub skryptu.
4. Słowo polecenia będące ścieżką do skryptu jest uruchamiane przez środowisko
   uruchomieniowe skryptów.
5. Skonfigurowana nazwa zadania nienależąca do polecenia jest uruchamiana przez
   `TaskManager`, z tą samą gramatyką nazwanych parametrów co `xec run <task>`.
6. Inne nazwy plików wykonywalnych uruchamiają się lokalnie z dosłownym `argv`.
   Nie ma bezpośrednich form z prefiksem celu; wyborem celu zarządzają `on`,
   `in` oraz definicje zadań. Prawdopodobna literówka nazwy wbudowanego polecenia
   nieobecnego w `PATH` otrzymuje sugestię i kończy się kodem `127`.
7. Natywna dyspozycja Commandera obsługuje polecenia wbudowane i projektowe po
   nazwie lub aliasie. Brak argumentów wyświetla pomoc; nieprawidłowe
   opcje/argumenty są błędami parsera.

## Powiązane tematy {#related-topics}

- [Tworzenie poleceń](./creating-commands.md) — pisanie dynamicznych poleceń w
  `.xec/commands/`
- [Testowanie poleceń](./command-testing.md) — strategie testowania
- [Dokumentacja referencyjna CLI](../cli-reference.md) — flagi, zmienne
  środowiskowe, kody wyjścia
