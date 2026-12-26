---
title: "inspect"
description: "Inspekcja zadań, celów, zmiennych, skryptów, poleceń oraz lokalnego środowiska uruchomieniowego"
slug: "/pl/docs/commands/built-in/inspect"
locale: "pl"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` odczytuje definicje projektu za pośrednictwem standardowych menedżerów konfiguracji i zadań. Wyświetla wybrane zasoby, rozwiązane wartości oraz plany wykonania.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Typy zasobów {#resource-types}

| Typ | Zawartość | Opcjonalna nazwa |
| --- | --- | --- |
| `tasks` | Definicje i metadane zadań | Nazwa zadania |
| `targets` | Skonfigurowane hosty, kontenery, pody i cele lokalne | Kwalifikowana lub prosta nazwa celu |
| `vars` | Zmienne konfiguracyjne | Nazwa zmiennej |
| `scripts` | Pliki w katalogu `.xec/scripts` | Nazwa skryptu |
| `commands` | Wbudowane i wykryte polecenia niestandardowe | Nazwa polecenia |
| `system` | Obserwacje lokalnego środowiska uruchomieniowego i systemu | Kategoria systemowa |
| `cache` | Statystyki pamięci podręcznej modułów | `stats` lub `clear` |
| `all` | Zasoby projektu i obserwacje systemowe | Filtr nazwy zasobu |

Uruchomienie `xec inspect` bez argumentów otwiera menu Kit. Wymaga ono interaktywnego terminala. Anulowanie zamyka bieżącą inspekcję. W potokach i środowiskach CI wybierz typ zasobu jawnie.

## Zadania i plany wykonania {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

Flaga `--explain` pobiera z menedżera zadań plan wykonania wskazanego zadania i dołącza go do metadanych wyniku. Flaga `--resolve` dołącza zinterpolowane wartości lub błąd rozwiązania obok oryginalnej definicji.

## Cele {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Kwalifikowany identyfikator wybiera swój skonfigurowany zakres. Prosta nazwa może wyświetlić wpisy z kilku grup celów. Dla wskazanego celu flaga `--validate` rozwiązuje jego definicję i zgłasza ewentualne błędy rozwiązania. Aby sprawdzić łączność zdalną, użyj polecenia wykonania lub kontroli kondycji.

## Zmienne {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Wyniki dla zmiennych zawierają zapisaną wartość, jej typ oraz informację, czy zawiera interpolację. Flaga `--resolve` dodaje do metadanych rozwiązaną wartość lub jej błąd.

## Skrypty i polecenia {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Inspekcja skryptów raportuje ścieżki i metadane z `.xec/scripts`. Inspekcja poleceń korzysta z mechanizmu wykrywania poleceń CLI i raportuje zarówno definicje wbudowane, jak i niestandardowe, w tym błędy wykrywania.

## System lokalny {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Kategorie systemowe to: `runtime`, `os`, `hardware`, `environment`, `network`, `tools` oraz `project`. Wersje narzędzi pochodzą z ich rzeczywistych lokalnych poleceń sprawdzania wersji. Brakujące narzędzia są zgłaszane jako niedostępne. Ta sama ścieżka inspekcji działa w konfiguracjach środowiskowych development, test i production.

Flaga `--explain` renderuje szczegółowe informacje o systemie w trybie tekstowym. Wyjście maszynowe zachowuje ustrukturyzowany wynik.

## Pamięć podręczna modułów {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` raportuje wpisy w pamięci, wpisy w systemie plików, rozmiar oraz katalog pamięci podręcznej. `clear` jawnie usuwa zbuforowane moduły za pośrednictwem modułu ładującego.

## Filtrowanie i format wyjścia {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

Flaga `--filter` stosuje wyrażenie regularne JavaScript bez rozróżniania wielkości liter do nazwy każdego zasobu oraz jego danych. Flaga `--format` wybiera `table`, `tree`, `json` lub `yaml`. Wspólna flaga `--output` wybiera `text`, `json`, `yaml` lub `csv` na potrzeby automatyzacji. Wyjście JSON i YAML zawiera pełne rekordy zasobów wraz z metadanymi.

| Opcja | Działanie |
| --- | --- |
| `-c, --config <path>` | Wczytaj wskazany plik konfiguracyjny |
| `-p, --profile <name>` | Wybierz profil konfiguracji |
| `-f, --filter <pattern>` | Filtruj nazwy i dane |
| `-r, --resolve` | Dołącz wyniki interpolacji |
| `-e, --explain` | Dołącz plan nazwanego zadania lub szczegółowy widok systemu |
| `--validate` | Waliduj definicje nazwanych celów |
| `-v, --verbose` | Dołącz dodatkową diagnostykę tekstową |

## Powiązane przewodniki {#related-guides}

- [Config](./config.md)
- [Konfiguracja zadań](../../configuration/tasks/overview.md)
- [Polecenia niestandardowe](../custom/creating-commands.md)
