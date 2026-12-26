---
title: "Przegląd zadań"
description: "Nazwane polecenia i ograniczone potoki z jawnymi kontraktami wykonania oraz obsługi błędów"
slug: "/pl/docs/configuration/tasks/overview"
locale: "pl"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Przegląd zadań {#tasks-overview}

Użyj zadania (task), gdy operacja powinna mieć stabilne polecenie projektowe: `xec run check`, `xec run build` lub `xec run report --format json`. Zadanie nadaje nazwę istniejącym narzędziom i koordynuje ich wykonanie. Nie zastępuje ono ich grafu budowania, pamięci podręcznej (cache), reguł migracji schematów ani cyklu życia usług.

Przykładowo Xec zarządza tym repozytorium poprzez polecenia i zadania `.xec`; Turbo nadal odpowiada za graf budowania/testowania pakietów i cache. Omnitron zarządza własnymi aplikacjami. Zachowaj ten podział odpowiedzialności podczas pisania własnej automatyzacji.

## Granica wersji {#version-boundary}

Opublikowane CLI w wersji **0.12.0** obsługuje zadania, ale jego mechanizm wykonawczy ma istotne wady: wartości poleceń z YAML są wstawiane jako surowy tekst powłoki, zadania skryptowe ignorują tryb `dry-run`, `fail-fast` może pominąć `alwaysRun`, a domyślne ustawienia potoku mogą zostać utracone. Nie używaj tej wersji do przyjmowania niezaufanych parametrów zadań ani do podglądu operacji wywołujących efekty uboczne. Program TypeScript z jawnymi tablicami argumentów Core stanowi właściwą granicę dla niezaufanych danych wejściowych w tamtym wydaniu.

Opisany poniżej kontrakt jest dostępny w **Xec 0.13.0**. Zaktualizuj starsze instalacje, zanim zaczniesz polegać na tych gwarancjach dotyczących parametrów, podglądu oraz czyszczenia.

## Podstawowa struktura zadania {#basic-task-structure}

Umieść zadania w pliku `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Polecenia te zakładają, że CLI jest przypięte w zależnościach projektu, a pakiet udostępnia skrypty `typecheck` oraz `test`. Sama nazwa zadania jest również dostępna przez dyspozytor CLI; `xec run <name>` jest jednoznaczne wtedy, gdy nazwa zadania mogłaby kolidować z poleceniem wbudowanym lub projektowym.

## Typy zadań {#task-types}

Zadanie definiuje dokładnie jedną formę wykonania:

| Forma | Znaczenie |
| --- | --- |
| `command: string` | Zaufany program powłoki, w którym skonfigurowane wartości przechodzą przez granicę ucieczki (escaping) Core |
| `script: path` | Lokalny plik JavaScript/TypeScript ładowany przez Xec; wartość jest ścieżką pliku, a nie kodem inline |
| `steps: [...]` | Uporządkowany lub ograniczony równoległy potok poleceń, zagnieżdżonych zadań i plików skryptów |

Użyj skryptu TypeScript do rozgałęzień logicznych, typowanego przetwarzania danych, zewnętrznych interfejsów API lub operacji, których stan musi zostać uzgodniony po przerwaniu. Użyj dynamicznego [polecenia projektowego](../../commands/custom/creating-commands.md) dla dedykowanego CLI z własnymi opcjami i pomocą. Zadania YAML są celowo prostsze niż te interfejsy API.

## Parametry i dane {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

W utwardzonym mechanizmie wykonawczym parametry, wartości środowiskowe, sekrety, wyjście poleceń oraz zarejestrowane wyjście kroków pozostają danymi. Wartość zawierająca `${cmd:...}` nie jest wykonywana ponownie. Jedynie szablony zmiennych utworzone w konfiguracji mogą rekurencyjnie odwoływać się do innych zadeklarowanych zmiennych. Nie czyni to niezaufanej konfiguracji bezpieczną: jej dosłowne polecenia i skrypty stanowią wykonywalny kod.

Nadpisania środowiskowe takie jak `XEC_VARS_NAME` pozostają dosłownymi danymi nawet przy odwołaniach do zmiennych oraz podczas zapisu i ponownego ładowania. Nie mogą wprowadzać definicji zadań, profili ani rozszerzeń. Osobny plik YAML profilu podlega tej samej bramce zaufania dla podstawiania poleceń co główna konfiguracja. Te zabezpieczenia są zawarte w wersji 0.13.0.

Tablice rozwijają się do osobnych argumentów i muszą występować poza dosłownymi cudzysłowami. Obsługiwane są zwykłe wartości skalarne w cudzysłowach POSIX/PowerShell. Złożone rozwinięcia powłoki, dokumenty here-document oraz eskejpowane pozycje interpolacji kończą się jawnym błędem; przenieś taką logikę do skryptu i użyj jawnej tablicy argumentów.

## Zakres wykonania {#execution-scope}

Potok przekazuje swoje wartości `target`, `workdir`, `env` oraz `timeout` polecenia do swoich kroków i zagnieżdżonych zadań. Jawnie określony `target` kroku nadpisuje odziedziczony cel; opcje wywołującego nadpisują ustawienia domyślne zadania. Przekazywanie środowiska obejmuje wyłącznie jawną konfigurację celu/zadania/kroku/wywołującego. Polecenia lokalne nadal dziedziczą lokalne środowisko procesu w adapterze lokalnym.

Zadanie typu command może podać odrębne `targets` do wykonania równoległego (fan-out). Każdy cel jest rozwiązywany przed startem poleceń; domyślny limit współbieżności wynosi 8. Ustaw `maxConcurrent`, gdy właściwy jest mniejszy lub większy ograniczony limit rozproszenia. `target` i `targets` wzajemnie się wykluczają. Wskazanie wielu celów w definicjach skryptów lub potoków jest odrzucane; zamiast tego wywołaj jawne zadania przypisane do konkretnego celu.

Skrypt działa lokalnie. Odziedziczone domyślne ustawienia polecenia konfigurują jego uchwyt `$target`; nie zmieniają one `process.cwd()`, nie mutują `process.env`, nie przenoszą kodu JavaScript na zdalnego hosta ani nie narzucają limitu czasu dowolnemu kodowi JavaScript. Kroki skryptowe działające w procesie, w tym zagnieżdżone zadania skryptowe, nie mogą działać w potoku równoległym.

## Zakończenie i błędy {#completion-and-failure}

CLI kończy pracę kodem niezerowym w razie niepowodzenia zadania. API `TaskManager` zwraca `TaskResult`; wywołujący muszą sprawdzić pole `success`, zamiast zakładać, że spełniona obietnica (resolved promise) oznacza sukces.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Wyniki potoku zachowują źródłową kolejność i indeksy nawet wtedy, gdy nazwy się powtarzają lub kroki kończą się współbieżnie. Pominięte kroki zawierają przyczynę. `alwaysRun` wykonuje czyszczenie po awarii; w potoku równoległym oczekuje na każdy już rozpoczęty krok. Udane czyszczenie nie zamienia nieudanej operacji w sukces.

`failFast` zatrzymuje zakolejkowaną pracę; nie anuluje pracy już uruchomionej. Automatyczne ponawianie jest ograniczone do pojedynczego polecenia z potwierdzonym kodem wyjścia różnym od zera. Przekroczenie limitu czasu lub utracona odpowiedź nie stanowią dowodu na to, że efekt nie wystąpił. Odzyskiwanie dla operacji krytycznych wymaga specyficznego dla operacji kontraktu stanu i własności; ogólny potok zadań nie dostarcza trwałych transakcji ani automatycznego wycofywania zmian (rollback).

## Podgląd {#preview}

W Xec 0.13.0 polecenie `xec run <task> --dry-run` waliduje strukturę zadania i pokazuje zadeklarowane operacje bez ładowania skryptów, rozwiązywania celów, ewaluowania warunków ani uruchamiania wykonywalnych dostawców wartości. Wartości wymagające wywołania poleceń lub dostawców sekretów podczas ładowania konfiguracji powodują jawną odmowę. Są one nieznane, a nie zastępowane wymyślonymi wartościami.

Sukces podglądu oznacza, że podgląd został ukończony. Nie jest on potwierdzeniem wykonania ani dowodem osiągalności celu. Aby korzystać z tego kontraktu podglądu, użyj wersji 0.13.0 lub nowszej.

## Celowe ograniczenia {#deliberate-limits}

Mechanizm wykonawczy zadań nie implementuje `hooks`, `emits`, subskrypcji zdarzeń przez `on`, `cache`, `schedule`, `template` ani `dependsOn`. Xec 0.13.0 odrzuca te klucze zamiast cicho je ignorować, a publiczny typ `TaskDefinition` ich nie udostępnia (`@xec-sh/ops/config/types`). Pole `TaskStep.parallel` również jest odrzucane; współbieżność należy do zadania nadrzędnego. Zaimplementowane pola `register`, `onSuccess` na poziomie kroku oraz `onSuccess`/`onError` na poziomie zadania pozostają dostępne. W stosownych przypadkach używaj jawnych kroków, API operacji będącej właścicielem procesu, zewnętrznego harmonogramu oraz pamięci podręcznej narzędzia budowania.

Flaga `private` ukrywa zadanie na zwykłej liście. Nie jest to mechanizm autoryzacji: wywołujący znający nazwę nadal może je uruchomić.

## Zobacz także {#see-also}

- [Zadania oparte na poleceniach i skryptach](./simple-tasks.md)
- [Wykonywanie potoków i odzyskiwanie](./multi-step-tasks.md)
- [Polecenie `run`](../../commands/built-in/run.md)
- [Wybór między CLI, skryptami, zadaniami a API bibliotek](../../introduction/when-to-use.md)
