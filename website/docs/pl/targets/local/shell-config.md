---
sidebar_position: 2
title: "Konfiguracja powłoki"
description: "Wybór powłoki, cytowanie oraz wieloplatformowe escapowanie poleceń dla wykonania lokalnego"
slug: "/pl/docs/targets/local/shell-config"
locale: "pl"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Konfiguracja powłoki {#shell-configuration}

Opcja `shell` określa, czy polecenie ma zostać uruchomione przez powłokę, a
jeśli tak — przez którą. Każda wartość interpolowana w szablonie `` $`...` ``
jest automatycznie cytowana zgodnie z zasadami tej powłoki.

## Opcja `shell` {#the-shell-option}

Opcja `shell` ma typ `boolean | string`:

- **`true` (domyślnie)** — deleguje wykonanie do wbudowanej obsługi powłoki Node: `/bin/sh -c "command"` w systemach POSIX oraz `cmd.exe` w systemie Windows. Tak działa Xec, gdy `shell` nie zostanie ustawione.
- **ciąg znaków** — ścieżka lub sama nazwa pojedynczego pliku wykonywalnego, wywoływanego jako `<shell> -c "command"`. Musi to być wyłącznie plik wykonywalny: `'/bin/bash -i'` nie jest prawidłową ścieżką i uruchomienie go kończy się błędem `ENOENT` — nie ma osobnego pola na dodatkowe flagi.
- **`false`** — brak powłoki. `command` jest wykonywane jako `argv[0]` z `args` jako argumentami; potoki, przekierowania oraz rozwijanie zmiennych `$VAR` nie są dostępne.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

Metoda `.shell(...)` istnieje zarówno na `$` (utrzymuje ustawienie w zwracanym
silniku), jak i na pojedynczym oczekującym poleceniu — `` $`cmd`.shell('/bin/zsh') ``,
gdzie jest stosowana przed jego uruchomieniem.

Powłoka podana jako ciąg znaków jest zawsze wywoływana z flagą `-c`, dlatego
działa to dla powłok obsługujących tę flagę dla ciągu polecenia — robią to
`bash`, `zsh`, `sh`, `dash` oraz `fish`. W systemie Windows pozostaw `cmd.exe`
jako wartość domyślną (`shell: true`): jawne `shell: 'cmd.exe'` nadal zostałoby
wywołane z flagą `-c`, której `cmd.exe` nie rozumie — wymaga ona `/c`, więc nie
można jej w ten sposób wybrać jako powłoki tekstowej.

## Konfigurowanie powłoki celu {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Nie ma pola `shellArgs` — `shell` stanowi całość konfiguracji i przyjmuje
dokładnie jedną ścieżkę pliku wykonywalnego.

## Pliki startowe {#startup-files}

Powłoka podana jako ciąg znaków uruchamia się nieinteraktywnie z użyciem `-c`,
więc interaktywne i logowaniowe pliki startowe nie są wczytywane automatycznie:

| Powłoka | Wczytywane przez `-c` |
|---------|-----------------------|
| bash    | `$BASH_ENV`, jeśli ustawione — nie `.bashrc` ani `.bash_profile` |
| zsh     | `$ZDOTDIR/.zshenv` — nie `.zshrc` |
| sh      | nic |

Wczytaj to, czego potrzebujesz, w sposób jawny:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Cytowanie i escapowanie {#quoting-and-escaping}

Wartości interpolowane w szablonie `` $`...` `` są cytowane zgodnie z regułami
powłoki, która je uruchomi. Dialekt (`'posix'`, `'cmd'` lub `'powershell'`) jest
rozwiązywany na podstawie aktualnie ustawionej opcji `.shell(...)`, a nie na
podstawie systemu operacyjnego hosta:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Cytowanie zapobiega wyłącznie wstrzykiwaniu *wartości*. Nie chroni przed
wstrzykiwaniem *opcji* — wartość `-rf` jest poprawnym argumentem w każdym
dialekcie. Użyj jawnego separatora `--` w miejscu wywołania, jeśli wartość może
być kontrolowana przez atakującego i zostać odczytana jako flaga.

Aby samodzielnie zacytować wartość wstawianą do budowanego ręcznie ciągu
polecenia — dla `$.exec()`, generowanego skryptu lub wiersza logu — zamiast
korzystać z szablonu z automatycznym escapowaniem:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Przenośność {#portability}

`sh` działa wyłącznie w środowisku POSIX — brak w nim tablic, `[[ ]]` oraz
rozwijania nawiasów klamrowych:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Żadna z tych konstrukcji nie zadziała w systemie Windows, którego domyślną
powłoką jest `cmd.exe` — posiada on `[`. Zobacz
[Skrypty dla Windows i wieloplatformowe](./cross-platform.md), aby sprawdzić, co
przenosi się między systemami operacyjnymi, a co nie.

## Powiązana dokumentacja {#related-documentation}

- [Przegląd wykonania lokalnego](./overview.md) — podstawy celu lokalnego
- [Skrypty dla Windows i wieloplatformowe](./cross-platform.md) — co zachowuje się identycznie w każdym systemie operacyjnym
- [Rozwiązywanie problemów](./troubleshooting.md) — typowe problemy z powłoką
