---
title: "Tworzenie własnych poleceń"
description: "Dodawanie własnych poleceń projektu w katalogu .xec/commands"
slug: "/pl/docs/commands/custom/creating-commands"
locale: "pl"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Tworzenie własnych poleceń {#creating-custom-commands}

Użyj polecenia projektu, gdy dana operacja wymaga własnych argumentów, walidacji i
pomocy. Umieść je w `.xec/commands/` i wywołuj jako `xec <name>`. Do
skonfigurowanej sekwencji kroków użyj zadania, a do programu wielokrotnego użytku —
skryptu TypeScript; własne polecenie nie wymaga kolejnego narzędzia CLI do uruchamiania.

## Struktura polecenia {#command-structure}

Plik polecenia eksportuje funkcję, która otrzymuje obiekt programu
[Commander](https://github.com/tj/commander.js) z CLI i rejestruje się w nim:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Eksport może nazywać się `command`, `setup` lub być eksportem domyślnym —
loader akceptuje wszystkie trzy warianty. Zarejestrowana nazwa musi odpowiadać
wykrytej nazwie pliku (lub jego zagnieżdżonej nazwie). Kod TypeScript jest
transpilowany na żądanie; zaimportowanie polecenia powinno jedynie zarejestrować jego
schemat. Efekty uboczne umieszczaj wewnątrz akcji, aby wyświetlanie pomocy i
wykrywanie poleceń pozostały bezpieczne. Zainstaluj pakiet `commander` jako zależność
deweloperską, aby uzyskać typ `Command` używany w tych przykładach.

Loader w wersji 0.13.0 zachowuje oryginalny katalog dla zagnieżdżonych importów
TypeScript, w tym importów wykonywanych później przez akcję. Wymaga to
synchronicznych hooków modułowych Node (Node 22.15 lub nowszy z tym API; CLI
wymaga Node 22.18). Natomiast wersja 0.12.0 z npm przenosi transpilowany plik
wejściowy do `.xec/.tmp/`, przez co importy względne i `import.meta.url` mogą
wskazywać niewłaściwą lokalizację. Ta poprawka jest dostępna od wersji 0.13.0.

## Z czego może korzystać polecenie {#what-a-command-can-use}

### Zmienne globalne skryptu — bez importów {#script-globals--no-imports}

Każda zmienna globalna dostępna w skryptach `xec run` jest dostępna również wewnątrz
polecenia: `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`,
`yaml` i pozostałe. Pełną listę znajdziesz w dokumentacji
[Kontekstu wykonania](../../scripting/basics/execution-context.md).

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Typowane importy — nawet w pustym projekcie {#typed-imports--even-in-a-bare-project}

Aby uzyskać obsługę IntelliSense i jawne zależności, importuj pakiety statycznie.
W obsługiwanym środowisku Node CLI pakiety `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit`
oraz `@xec-sh/loader` są zależnościami dostarczanymi razem z narzędziem i są
udostępniane Twojemu poleceniu, gdy projekt sam ich nie zainstalował. Projekt, który
*zainstalował* któryś z nich — aby przypiąć konkretną wersję — zachowuje własną kopię:
standardowe rozwiązywanie modułów zawsze ma pierwszeństwo. Zainstaluj pakiety w
projekcie, jeśli potrzebujesz typów w edytorze lub przypiętej wersji uruchomieniowej.
Pozostałe importy zewnętrzne muszą zostać zadeklarowane i zainstalowane przez projekt.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Cele wykonania {#targets}

Silnik odpowiada za zdalne wykonanie i jego politykę transportową. Zrealizuj podgląd
przed utworzeniem silnika lub uruchomieniem jakiegokolwiek polecenia; sama flaga nie
czyni akcji bezpieczną w trybie podglądu. Ten przykład tylko do odczytu wymaga
niezależnie zweryfikowanego odcisku klucza hosta oraz agenta SSH:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Wdrożenie wymaga dodatkowo kontraktu aplikacji dotyczącego artefaktów, własności i
odzyskiwania po błędach. Wgranie katalogu i zrestartowanie procesu nie stanowi
wdrożenia transakcyjnego. Zamiast osadzać osobny protokół wydania w akcji CLI, użyj
właściwego API wdrożeniowego odpowiedzialnego za ten proces.

### Konfiguracja projektu {#project-configuration}

Konfiguracja używana przez resztę CLI jest dostępna za pomocą jednego importu:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Wykrywanie poleceń {#discovery}

Xec szuka plików poleceń w następujących lokalizacjach:

1. `.xec/commands/` oraz `.xec/cli/` w bieżącym katalogu
2. `.xec/commands/` w katalogach nadrzędnych, do trzech poziomów w górę
3. Katalogach ze zmiennej `XEC_COMMANDS_PATH`, rozdzielonych separatorem ścieżek
   właściwym dla platformy (`:` w systemach Unix, `;` w Windows w bieżącym kodzie;
   wersja 0.12.0 z npm dzieli zawsze po `:`)

Rejestrowane są pliki z rozszerzeniami `.js`, `.mjs`, `.ts`, `.tsx`; pliki
`.test.*`, `.spec.*` oraz pliki zaczynające się od kropki są pomijane. Dynamiczne
polecenie o tej samej nazwie co polecenie wbudowane zastępuje je.

### Polecenia zagnieżdżone {#nested-commands}

Podkatalogi stają się nazwami rozdzielonymi dwukropkiem:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Opisy i aliasy bez wykonywania kodu {#descriptions-and-aliases-without-execution}

Polecenie `xec --help` musi wypisać jeden wiersz na każde polecenie bez wykonywania
wszystkich plików poleceń — ładowanie ich wszystkich uruchomiłoby transpilację
TypeScript oraz wszystko, co importuje każdy plik, tylko po to, by wyświetlić jedno
zdanie. Dlatego mechanizm wykrywania *odczytuje* plik i pobiera:

1. Pierwszy literał przekazany do `.description('...')` lub literał właściwości
   `description: '...'`
2. W przeciwnym razie — pierwszy wiersz komentarza `/** ... */` otwierającego plik
3. W przeciwnym razie — komentarz jednowierszowy `// Description: ...`

Aliasy działają tak samo: literały przekazane do `.alias('...')` oraz
`.aliases([...])` są respektowane jeszcze zanim plik zostanie załadowany, więc
`xec dep` odnajdzie Twoje polecenie `deploy`. Opis lub alias *wyliczany* w czasie
wykonania jest niewidoczny aż do faktycznego wywołania polecenia — zapisuj je jako
literały.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Samo wywoływane polecenie jest zawsze ładowane w całości, więc jego własne opcje oraz
`--help` działają w pełni dynamicznie.

## Błędy i kody wyjścia {#errors-and-exit-codes}

Rzucenie błędu wewnątrz akcji jest raportowane i kończy proces niezerowym kodem
wyjścia — w środowisku CI jest to obserwowalny rezultat działania. Polecenie,
które zakończyło się niepowodzeniem, mogło już wprowadzić zmiany; zachowaj przyczynę
błędu i sprawdź stan docelowy przed ponowną próbą:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Testowanie poleceń {#testing-commands}

Plik polecenia jest zwykłym modułem; testuj go w ten sam sposób:

Zaimportuj wyeksportowaną funkcję `command` z rzeczywistego pliku polecenia w zestawie
testów Vitest, a następnie zarejestruj ją na świeżej instancji `Command` z pakietu
Commander. Zweryfikuj zarejestrowaną nazwę, opcje i opis, a także wywołaj prawdziwe
CLI, aby przetestować obserwowalne zachowanie podczas wykonania. W
[przewodniku testowania poleceń](./command-testing.md#output-capture) znajdziesz
kompletny test względem zainstalowanego CLI.

W testach end-to-end samo CLI stanowi środowisko testowe:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Rozwiązywanie problemów {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

W loaderze 0.13.0 nie jest zapisywany żaden przeniesiony kod źródłowy TypeScript.
`import.meta.url` zachowuje URL pliku źródłowego z prywatnym parametrem zapytania
grafu modułów; użyj `fileURLToPath(import.meta.url)`, aby uzyskać ścieżkę pliku, lub
`new URL('./asset', import.meta.url)` dla zasobów względnych. Każde załadowanie
otrzymuje niezależny lokalny stan ESM; zwykłe pakiety i moduły CommonJS zachowują
standardową pamięć podręczną Node. CLI utrzymuje graf przez czas trwania akcji i
sprzątania, po czym wyrejestrowuje swoje hooki. Jest to zaufany kod lokalny, a nie
piaskownica bezpieczeństwa.

Autorzy bibliotek mogą w wersji 0.13.0 używać klasy `ModuleGraph` z `@xec-sh/loader`.
Utrzymuj ją przy życiu przez czas trwania odroczonych wywołań zwrotnych i wywołaj
`dispose` po ich zakończeniu. Zwolnienie grafu nie cofa skutków ubocznych ani nie
usuwa wpisów z rejestru ESM Node; w przypadku nieograniczonych cykli obserwowania i
przeładowywania używaj świeżego procesu. Wersja 0.12.0 z npm nadal zapisuje plik
tymczasowy i zachowuje go, gdy włączona jest zmienna `XEC_DEBUG`.

## Współdzielenie poleceń {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` dodaje katalog do wyszukiwania
- Katalog `.xec/commands/` w katalogu nadrzędnym obsługuje wszystkie projekty pod nim —
  katalog główny monorepo jest naturalnym miejscem na współdzielone polecenia
