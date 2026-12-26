---
title: "new"
description: "Tworzenie gotowych do uruchomienia szablonów projektów, skryptów, poleceń, zadań i profili"
slug: "/pl/docs/commands/built-in/new"
locale: "pl"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` tworzy niewielki punkt wyjścia, nad którym masz kontrolę i który poddajesz przeglądowi. Nie wdraża aplikacji ani nie rejestruje środowiska uruchomieniowego rozszerzeń.

:::note Tworzenie szkieletów w Xec 0.13.0
Przykłady używają wersji Xec 0.13.10. Wersja 0.12.0 zawiera starsze szablony projektów, zadań i profili, niedziałający generator rozszerzeń oraz opcje, które nie realizują deklarowanego zachowania. Bieżący kod źródłowy naprawia te szablony startowe, odrzuca nieobsługiwane podglądy oraz usuwa `--from` i niedziałającą opcję `new --profile`. W wersji 0.12.0 używaj jawnej, zweryfikowanej konfiguracji.
:::

## Składnia {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argumenty {#arguments}

Obsługiwane typy to `project`, `script`, `command`, `task` oraz `profile`. W terminalu interaktywnym pominięte wybory są wyświetlane jako pytania. W potoku lub środowisku CI podaj typ i nazwę jawnie; `new project` może zainicjować bieżący katalog.

## Opcje {#options}

| Opcja | Zakres |
| --- | --- |
| `-d, --desc <text>` | Opis artefaktu |
| `-f, --force` | Jawne zastąpienie wskazanego istniejącego artefaktu |
| `-m, --minimal` | Projekt bez przykładowego skryptu i dokumentacji |
| `--skip-git` | Pominięcie inicjalizacji Git dla projektu |
| `--advanced` | Rozszerzony skrypt/polecenie lub wieloetapowe zadanie / profil dla celu lokalnego |
| `--js` | Generowanie JavaScript zamiast TypeScript dla skryptu/polecenia |
| `-c, --config <path>` | Jawny plik edytowany przez `new task` lub `new profile` |

Nie ma tu pobierania szablonów ani operacji aktywacji profilu. Bieżący kod źródłowy odrzuca `--dry-run` oraz nietekstowe `--output` przed zapisaniem czegokolwiek: nie może wygenerować wiernego ogólnego podglądu szkieletu ani ustrukturyzowanego potwierdzenia. Generuj w odizolowanym katalogu, aby sprawdzić szablon przed jego przyjęciem.

## Inicjalizacja projektu {#project-creation}

Przed wykonaniem `pnpm add` skonfiguruj [rejestr pnpm 12](../../introduction/installation.md#project-installation) w wygenerowanym projekcie.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

W istniejącym projekcie Node polecenie używa bieżącego katalogu projektu oraz jego metadanych. Zweryfikuj wykryty katalog; przekazanie nazwy nie wymusza zagnieżdżonego projektu, gdy plik `package.json` już istnieje. `--force` autoryzuje zastąpienie konfiguracji Xec tego projektu.

Standardowy szkielet zawiera gotowe do uruchomienia zadanie `hello` oraz sekwencję `check`, która sprawdza Node i wywołuje `hello`. Tryb minimalny zachowuje małą konfigurację. Polecenie nie instaluje zależności za Ciebie.

:::filetree{title="Standardowy projekt"}
- `.xec/`
  - `config.yaml` — gotowe do uruchomienia definicje zadań
  - `.gitignore` — wygenerowane wykluczenia lokalnych artefaktów
  - `scripts/`
    - `example.ts` — przykład lokalnego skryptu
  - `commands/` — natywne polecenia projektu
- `package.json` — metadane nowego projektu i typy poleceń
- `README.md` — sposób użycia; istniejąca zawartość README jest zachowywana
:::

### Inicjalizacja Git {#git-integration}

W terminalu interaktywnym proponowana jest inicjalizacja Git, chyba że podano `--skip-git`. Nieinteraktywne tworzenie szkieletu nie inicjalizuje Git. Bieżący kod źródłowy wykonuje jedynie `git init` po potwierdzeniu; nie dodaje plików do poczekalni ani nie tworzy commita. Przejrzyj wygenerowaną zawartość i zatwierdź ją samodzielnie.

## Skrypty {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Pliki skryptów {#file-permissions}

Skrypty są zapisywane w `.xec/scripts/` i oznaczane jako wykonywalne. Podstawowy szablon wykonuje lokalne obserwacje. Zaawansowany szablon parsuje własne argumenty `--env`, `--dry-run` i `--verbose`. Środowisko `development` wybiera cel lokalny; `staging`/`production` wymagają odpowiadającego im skonfigurowanego celu SSH i nigdy nie cofają się do wykonania lokalnego. Ponawianie dotyczy wyłącznie idempotentnego sprawdzenia środowiska uruchomieniowego.

W bieżącym kodzie źródłowym jego podgląd zabrania ewaluacji poleceń konfiguracyjnych i nie wykonuje sprawdzenia środowiska uruchomieniowego. Nadal jest to zwykły program, który musisz zweryfikować przed dodaniem efektów lub szerszej logiki ponawiania.

## Natywne polecenia {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Polecenia są zapisywane w `.xec/commands/` i rejestrowane przez Commander. Zaawansowany przykład prezentuje podpolecenia oraz jawne potwierdzenie. Jego przykładowe akcje tworzenia/usuwania są demonstracjami; nie utrwalają żadnego inwentarza. Zastąp je rzeczywistą operacją docelową przed zaprezentowaniem polecenia jako API aplikacji.

Nie jest wymagany manifest rozszerzeń, prywatna klasa bazowa CLI ani drugi parser przekazujący. Zobacz [tworzenie natywnych poleceń](../custom/creating-commands.md).

## Zadania i profile {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Zadania i profile są dodawane do pliku projektu lub do jawnie wybranego pliku `--config`. Zastąpienie istniejących nazwanych wpisów wymaga `--force`. Wygenerowana konfiguracja jest walidowana przed zapisem, a opisy pozostają dosłownymi danymi YAML, nawet gdy zawierają znaki interpunkcyjne lub znaki nowej linii.

Zaawansowane zadanie ma zadeklarowany parametr typu string, mapowanie środowiska zadania oraz dwa lokalne kroki poleceń. Nie wymyśla harmonogramowania, hooków zdarzeń, automatycznego wdrażania ani wycofywania zmian.

### Profile {#profile-creation}

Zaawansowany profil dodaje zmienną `NODE_ENV` dla celu lokalnego; nie odwołuje się do nieistniejącego profilu bazowego ani zdalnego serwera. Ostatni przykład używa składni przypisywania zmiennych środowiskowych POSIX.

## Nieobsługiwane rozszerzenia {#extension-creation}

`new extension` kończy się teraz błędem przed utworzeniem plików, ponieważ Xec nie ma mechanizmu ładowania rozszerzeń. Stary klucz konfiguracyjny `extensions` jest również odrzucany przed inicjalizacją dostawców lub podstawianiem poleceń. Zamiast tego używaj natywnych poleceń, jawnych zadań lub zwykłych importowanych pakietów.

## Walidacja i błędy {#validation}

Nazwy nie mogą zawierać separatorów ścieżek. Nazwy projektów używają liter, cyfr, myślników i podkreśleń; nazwy skryptów dodatkowo dopuszczają kropki; nazwy poleceń/zadań/profili dodatkowo dopuszczają dwukropki. Bieżący katalog to jawny przypadek inicjalizacji projektu, a nie dowolne wyjście poza ścieżkę.

### Błędy {#error-handling}

W procesie nieinteraktywnym nie zakłada się akceptacji żadnego monitu. Nieprawidłowe dane wejściowe, nieobsługiwane funkcje oraz odrzucone nadpisania zwracają status błędu. Zobacz [wspólny kontrakt kodów wyjścia](../cli-reference.md#exit-codes); kody numeryczne specyficzne dla artefaktów nie są gwarantowane.

## Zobacz też {#see-also}

- [Run](./run.md)
- [Edycja konfiguracji](./config.md)
- [Tworzenie natywnych poleceń](../custom/creating-commands.md)
- [Instalacja](../../introduction/installation.md)
