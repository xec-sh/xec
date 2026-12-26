---
title: "Przegląd systemu poleceń"
description: "Wybierz wbudowane polecenia, skrypty, zadania lub natywne polecenia projektu"
slug: "/pl/docs/commands/overview"
locale: "pl"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Przegląd systemu poleceń {#command-system-overview}

Xec zapewnia projektowi jeden interfejs operatorski do wykonywania operacji lokalnych i zdalnych.
Zacznij od wbudowanego polecenia w przypadku pojedynczej operacji. Umieszczaj wielokrotnie używaną orkiestrację
w TypeScript lub konfiguracji, a natywne polecenie udostępniaj wtedy, gdy potrzebuje własnych
argumentów, opcji oraz pomocy.

## Wybór interfejsu {#command-types}

| Potrzeba | Interfejs | Przykład |
| --- | --- | --- |
| Inspekcja skonfigurowanego hosta SSH | Wbudowane polecenie | `xec on hosts.staging node --version` |
| Ponowne użycie nazwanej sekwencji | Zadanie w konfiguracji | `xec run check` |
| Rozgałęzianie na podstawie typowanych wyników lub implementacja odzyskiwania | Skrypt TypeScript | `xec run .xec/scripts/check.ts` |
| Udostępnienie zwalidowanej operacji projektu | Natywne polecenie projektu | `xec deploy --help`, po jego zdefiniowaniu |
| Osadzenie wykonywania w innej aplikacji | Biblioteka Core/Ops | Zaimportowanie API w tej aplikacji |

Projekty definiują `deploy`, `build`, `test` oraz `release`. Użyj ponownie
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
dla wydania pnpm z natywnymi opcjami i obsługą odzyskiwania. Istniejące narzędzia budowania mogą
zachować swój graf pakietów i pamięć podręczną.

## Wbudowane polecenia {#1-built-in-commands}

| Polecenie | Przeznaczenie |
| --- | --- |
| [run](built-in/run.md) | Uruchamia skrypt, zadanie, program wbudowany w wierszu poleceń lub REPL |
| [on](built-in/on.md) | Wykonuje na hostach SSH |
| [in](built-in/in.md) | Wykonuje w kontenerze lub podzie Kubernetes |
| [copy](built-in/copy.md) | Przesyła dane między ścieżką źródłową a docelową |
| [forward](built-in/forward.md) | Przekierowuje port |
| [logs](built-in/logs.md) | Odczytuje lub śledzi logi celu |
| [watch](built-in/watch.md) | Uruchamia zadeklarowaną akcję po zmianach plików |
| `docker` | Obsługuje zasoby Dockera za pośrednictwem współdzielonego API Docker |
| [config](built-in/config.md) | Sprawdza i edytuje konfigurację |
| [inspect](built-in/inspect.md) | Sprawdza cele, zadania i metadane projektu |
| [secrets](built-in/secrets.md) | Zarządza wartościami za pośrednictwem dostawcy sekretów |
| [new](built-in/new.md) | Tworzy szkielet projektu, skryptu, polecenia, zadania lub profilu |
| [doctor](built-in/doctor.md) | Sprawdza lokalne środowisko wykonawcze |
| [completion](built-in/completion.md) | Generuje uzupełnianie powłoki |

Korzystaj z przypiętej instalacji, na przykład `pnpm exec xec`, aby lokalny terminal,
CI oraz agenci AI używali tej samej wersji. Flaga `--help` zainstalowanego polecenia stanowi
dokumentację opcji dla tej konkretnej wersji.

## Struktura poleceń {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Flagi główne (root flags) podaje się przed poleceniem. `--config`, `--profile` oraz `--dry-run` są
specyficzne dla poszczególnych poleceń, a nie są uniwersalnymi przełącznikami głównymi. `--` oddziela własne
argumenty skryptu od opcji Xec.

### Rozwiązywanie poleceń {#command-resolution}

Zadanie można również wywołać bezpośrednio po jego nazwie (`xec check`), gdy żadne zarejestrowane polecenie
nie ma tej nazwy. `xec run check` jawnie wskazuje intencję uruchomienia zadania. Wbudowane i dynamiczne
polecenia mają pierwszeństwo przed skrótem nazwy zadania. Aby uruchomić lokalny plik wykonywalny
w sposób jednoznaczny, użyj `xec -- <executable> [arguments]`. Bieżąca wersja źródłowa zachowuje
dosłowne `argv` i omija wykrywanie projektu dla tej formy; wykonanie zdalne
wymaga jawnego celu `on`, `in` lub celu zadania.

## Natywne polecenia projektu {#command-development}

Umieść pliki JavaScript lub TypeScript w katalogu `.xec/commands/`. Wyeksportuj funkcję
`command(program)`, `setup(program)` lub domyślną funkcję rejestrującą. Zarejestruj
argumenty, opcje, podpolecenia i akcje w dostarczonym obiekcie programu Commander.
Ten schemat zapewnia parsowanie oraz generowaną pomoc; nie dodawaj polecenia przekazującego
i drugiego parsera za nim.

Kod projektu może korzystać ze zmiennych globalnych skryptów Xec oraz publicznych interfejsów Core/Ops API. Nie importuj
prywatnych klas bazowych CLI Xec. Zobacz [polecenia niestandardowe](custom/creating-commands.md),
aby poznać szczegóły rejestracji i wykrywania.

## Cele i współbieżność {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Wykonanie równoległe {#parallel-execution}

`on` działa domyślnie sekwencyjnie; zażądaj ograniczonej równoległości dla niezależnych
operacji. Ujmuj wzorce celów w cudzysłów, aby powłoka wywołująca ich nie rozwijała.
Kwalifikowane nazwy takie jak `hosts.staging`, `containers.worker` i `pods.api` zapobiegają
niejednoznaczności. Polecenie `copy` przyjmuje dwa punkty końcowe, a nie źródło, cel i miejsce docelowe
jako trzy osobne argumenty.

## Plany, wyjście i obsługa błędów {#error-handling}

### Podgląd {#dry-run-mode}

Gdy to przydatne, przed wywołaniem efektu użyj obsługiwanej przez dane polecenie flagi `--dry-run`. Jest to
kontrakt podglądu należący do tego polecenia, a nie piaskownica (sandbox) dla dowolnego kodu.
Bieżący kod źródłowy odrzuca ewaluację poleceń w czasie ładowania podczas obsługiwanych uruchomień próbnych;
opublikowana wersja 0.12.0 nie zawiera wszystkich tych zabezpieczeń.

### Wyjście i kod zakończenia {#exit-codes}

Wyjście nadające się do odczytu maszynowego jest również specyficzne dla polecenia. Na przykład
`xec config --output json validate` zwraca jeden dokument walidacji. Ogólna flaga
wyjścia nie potrafi przekształcić dowolnego wyjścia `stdout` skryptu w ustrukturyzowane potwierdzenie.

Utrata odpowiedzi SSH lub lokalny przekroczony limit czasu nie dowodzi, że efekt zdalny nigdy nie
nastąpił. Przed ponowną próbą sprawdź tę samą operację oraz stan celu.
Informacje o obsłużonych błędach i anulowaniu znajdziesz w sekcji [kody zakończenia](cli-reference.md#exit-codes).

## Zobacz także {#see-also}

- [Dokumentacja referencyjna CLI](./cli-reference.md)
- [Konfiguracja](../configuration/overview.md)
- [Tworzenie własnych poleceń](./custom/creating-commands.md)
- [Przenośne skrypty](../introduction/portable-scripts.md)
