---
title: "Windows i skrypty wieloplatformowe"
description: "Co zachowuje się identycznie w każdym systemie operacyjnym, co nie może i jak pisać polecenia odporne na oba światy"
slug: "/pl/docs/targets/local/cross-platform"
locale: "pl"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows i skrypty wieloplatformowe {#windows-and-cross-platform-scripts}

Xec działa w systemach Linux, macOS i Windows, a jego zestaw testów jednostkowych uruchamiany jest w systemie Windows w ramach CI.
Ta strona wyznacza granicę między tym, co Xec gwarantuje, a tym, czego zagwarantować nie może.

W skrócie: **Xec ujednolica wyniki poleceń, cytowanie i cykl życia procesu, natomiast składnia powłoki zależy od wybranej powłoki.** Skrypt, który traktuje polecenia jak programy z argumentami, jest przenośny. Skrypt piszący składnię powłoki jest tak przenośny, jak sama ta składnia.

## Co jest identyczne na każdej platformie {#what-is-identical-on-every-platform}

To są własne zachowania Xec i nie zmieniają się pomiędzy systemami:

| | |
|---|---|
| **Cytowanie (Escaping)** | Interpolowana wartość trafia do polecenia jako dokładnie jeden argument, cokolwiek zawiera — wycytowana dla powłoki, która będzie ją parsować, niezależnie od tego, jaka to powłoka. |
| **Ścieżki** | `cd`, `cwd` oraz każda opcja ścieżki są składane przez `path.resolve`, więc tam, gdzie platforma ma literę dysku, pojawia się ona automatycznie. |
| **`glob`** | Zwraca wszędzie ścieżki rozdzielone znakiem `/`, dzięki czemu wyniki można porównywać i przekazywać z powrotem do wzorców. Pojedyncza gwiazdka `*` nigdy nie przekracza granicy katalogu. |
| **`lines()` i iteracja po liniach** | Linia kończy się znakiem `\n` lub `\r\n`; separator końca linii nigdy nie staje się częścią samej linii. |
| **Limity czasu i `.kill()`** | Kończą proces oraz wszystko, co uruchomił — grupę procesów w systemach POSIX lub `taskkill /t` w systemie Windows. |
| **Strumienie** | `stdout`, `stderr`, `buffer()` oraz iteracja asynchroniczna dostarczają te same bajty. |
| **Kody wyjścia i `ok`** | Zabity lub zakończony błędem proces nigdy nie jest raportowany jako sukces. |

## O czym decyduje platforma {#what-the-platform-decides}

### Powłoka {#the-shell}

Przy `shell: true` — co jest ustawieniem domyślnym — polecenia działają przez `/bin/sh` w systemach POSIX
oraz `cmd.exe` w systemie Windows. Cytowanie podąża za wyborem: wartości są cytowane w dialekcie danej
powłoki, więc ochrona zawsze odpowiada parserowi.

Wskaż inną powłokę, a oba elementy się do niej dostosują:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec nie szuka samoczynnie powłoki bash w systemie Windows. Wybieranie powłoki na podstawie tego, co
akurat jest zainstalowane, oznaczałoby, że ta sama maszyna zachowuje się inaczej
przed i po tym, jak ktoś zainstaluje Git — dlatego wartością domyślną jest własna powłoka platformy,
a przełączenie jest jawne.

### Co powłoka robi z Twoim poleceniem {#what-the-shell-does-with-your-command}

Tutaj kończy się przenośność i żadna ilość cytowania tego nie zmieni:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Bity uprawnień (`chmod`) i sygnały POSIX należą do tej samej kategorii. Windows nie ma
żadnego z nich: `.kill('SIGKILL')` kończy proces i zwraca zwykły
niezerowy kod wyjścia, bez pola `signal`, ponieważ nie ma sygnału do zaraportowania.

## Pisanie poleceń działających na obu systemach {#writing-commands-that-work-on-both}

### Przekazuj wartości jako argumenty, a nie jako tekst powłoki {#pass-values-as-arguments-not-as-shell-text}

Na tym polega cała technika. Program i jego argumenty są przenośne; wyrażenie
powłoki już nie.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Sięgaj po środowisko uruchomieniowe zamiast poleceń wbudowanych powłoki {#reach-for-the-runtime-instead-of-shell-built-ins}

Wszystko, co napisałbyś za pomocą `echo`, `cat`, `printf` czy `test`, ma
odpowiednik zachowujący się identycznie wszędzie, ponieważ jest to ten sam
program:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

W większości przypadków rozwiązaniem jest po prostu niewywoływanie powłoki: `node:fs`,
`node:path` oraz [zmienne globalne skryptów](../../scripting/basics/execution-context.md)
już pokrywają to, do czego służyły te polecenia.

### Albo wskaż konkretną powłokę świadomie {#or-name-a-shell-and-mean-it}

Gdy skrypt naprawdę potrzebuje składni POSIX, powiedz to wprost w jednym miejscu:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

W systemie Windows wymaga to obecności powłoki bash — z Git for Windows lub WSL — i
kończy się czytelnym błędem, jeśli jej brakuje, co jest lepsze niż ciche różnice w zachowaniu.

## Cele zdalne to nie cele lokalne {#remote-targets-are-not-local-ones}

Cel SSH, Docker lub Kubernetes uruchamia polecenia na *zdalnym* hoście, więc
liczy się powłoka zdalna, a nie Twoja lokalna. Uruchomienie Xec z systemu Windows
przeciwko serwerowi Linux daje semantykę POSIX, ponieważ to znajduje się po
drugiej stronie.

## Zobacz także {#see-also}

- [Konfiguracja powłoki](./shell-config.md) — wybieranie i wyłączanie powłoki
- [Literały szablonowe](../../core/execution-engine/template-literals.md) — jak działają interpolacja i cytowanie
- [Skrypty przenośne](../../introduction/portable-scripts.md) — `$target` i przenośność między środowiskami, a nie systemami operacyjnymi
