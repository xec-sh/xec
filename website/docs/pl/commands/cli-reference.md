---
title: "Dokumentacja CLI"
description: "Składnia zainstalowanego polecenia, zakres opcji, środowisko oraz kontrakty błędów"
slug: "/pl/docs/commands/cli-reference"
locale: "pl"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Dokumentacja CLI {#cli-reference}

Używaj CLI przypiętego do projektu, na przykład `pnpm exec xec`. Poniższe przykłady zakładają taką instalację. Nazwy wbudowanych poleceń oraz aliasy są zadeklarowane w `apps/xec/src/utils/command-manifest.ts`; każde polecenie jest właścicielem własnego schematu natywnych opcji.

## Składnia {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Skrócona forma zadania (`xec check`) jest dostępna tylko wtedy, gdy żadne zarejestrowane polecenie nie posiada tej nazwy. `deploy`, `build` oraz `test` są definicjami projektu, a nie wbudowanymi przepływami pracy. Przed ich użyciem sprawdź ich pomoc lub definicję zadania w projekcie.

## Opcje globalne {#global-options}

| Opcja | Znaczenie |
| --- | --- |
| `-h, --help` | Wyświetl pomoc główną lub wybranego polecenia |
| `-V, --version` | Wyświetl zainstalowaną wersję CLI |
| `--cwd <path>` | Ustaw katalog roboczy przed wykrywaniem i wykonaniem |
| `-v, --verbose` | Włącz szczegółową diagnostykę |
| `-q, --quiet` | Pomiń nieistotne elementy prezentacji Xec |
| `--no-color` | Wyłącz kolorowanie wyjścia |
| `-e, --eval <code>` | Wykonaj kod w środowisku uruchomieniowym skryptów Xec |
| `--repl` | Otwórz interaktywne środowisko uruchomieniowe skryptów |

### Zakres opcji {#output-control}

Umieszczaj opcje główne przed nazwą polecenia. Krótkie flagi mogą mieć inne znaczenie w obrębie polecenia: główne `-v` oznacza tryb szczegółowy; `logs -v` odwraca filtr. Tryb cichy nie może tłumić dowolnego wyjścia emitowanego przez kod projektu.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

W przypadku jawnego wykonania lokalnego `xec -- <executable> [arguments]` zachowuje każdy argument jako dane. Spacje, cudzysłowy, znaki dolara oraz operatory powłoki nie są ponownie interpretowane. Zażądaj powłoki jawnie, gdy taka jest zamierzona operacja, na przykład `xec -- sh -c 'printf "%s\\n" hello | wc -l'` w systemach POSIX. Bieżące źródło pomija wykrywanie poleceń i konfiguracji projektu dla tej formy i nigdy nie zgaduje hosta, kontenera ani poda. Do wykonania zdalnego użyj `on` lub `in`. Te poprawki dotyczące `argv` oraz wykrywania są nowsze niż wydanie npm 0.12.0.

## Opcje poleceń {#command-options}

Użyj `xec <command> --help` oraz pomocy podpoleceń dla zainstalowanego schematu. `--config`, `--profile`, `--dry-run` oraz `--output` nie są flagami głównymi. Ich obsługa i zakres należą do wybranej operacji.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Współbieżność {#parallel-execution}

`copy` przyjmuje dokładnie dwa punkty końcowe i nie ma opcji `--timeout`. `on` działa sekwencyjnie, chyba że podano `--parallel`; jego limit współbieżności wynosi domyślnie 10. `copy` używa limitu 4 przy żądaniu kopiowania równoległego. Limity opisują współbieżną pracę, a nie gwarancję liniowego przyspieszenia.

### Skrypty {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Parametry zadań {#3-task-execution}

Przykłady zadań wymagają zadeklarowanego zadania `hello` z parametrem `message`. Nieznane argumenty skryptu są przekazywane dalej; parametry zadań muszą być nazwane i są walidowane względem definicji zadania. Parametr zadania o nazwie `profile` nie jest selektorem profilu. Konfigurację zadania wybieraj za pomocą `XEC_PROFILE`.

Plik `.ts`, `.js` lub `.mjs` można także wywołać bezpośrednio. Skrypt wykonuje się lokalnie z `args`, `argv`, `$` oraz udokumentowanymi narzędziami skryptowymi. Jego silnik wykonywania decyduje o tym, gdzie uruchamiane są polecenia powłoki. Transpilacja TypeScript wykorzystuje mechanizm wczytywania Xec; osobne uruchamianie przez `tsx` lub `ts-node` nie jest konieczne.

### Polecenia dynamiczne {#5-dynamic-commands}

Projekt jest właścicielem poleceń w `.xec/commands/`. Eksportowana przez nie funkcja rejestrująca otrzymuje natywny obiekt programu Commander. Walidację i pomoc umieszczaj w tym schemacie, a w akcji wywołuj publiczne API pakietów Core/Ops. Polecenie dynamiczne jest zaufanym kodem programu i może wywoływać efekty uboczne nawet podczas ładowania modułu; `--help` lub niestandardowa flaga `--dry-run` nie stanowi ogólnej piaskownicy.

## Kolejność pierwszeństwa konfiguracji {#configuration-precedence}

Warstwy konfiguracji, od najniższego do najwyższego priorytetu, to: wbudowana konfiguracja bazowa, plik globalny, plik projektu, dodatkowy plik `XEC_CONFIG`, wartości `XEC_*`, aktywny profil. Jawne opcje polecenia są następnie stosowane przez polecenie CLI będące ich właścicielem. Parametry zadań tworzą osobną przestrzeń nazw wywołania.

### Domyślne opcje CLI i poleceń {#1-command-line-options}

Bieżące źródło rozwiązuje domyślne wartości poleceń na podstawie rzeczywistego schematu danego polecenia: jawne wartości CLI wygrywają z konfiguracją, która wygrywa z wartościami domyślnymi parsera. Zachowuje jawne wartości `false`, `0` i puste ciągi znaków oraz odrzuca nieznane klucze. Tych poprawek nie ma w wydaniu npm 0.12.0; w tamtej wersji przekazuj krytyczne wartości jawnie. Zobacz [pola konfiguracji](../configuration/config-file.md#commands-section).

## Zmienne środowiskowe {#environment-variables}

| Zmienna | Znaczenie |
| --- | --- |
| `XEC_HOME_DIR` | Globalny katalog konfiguracji zamiast `~/.xec` |
| `XEC_CONFIG` | Dodatkowy plik konfiguracyjny, ponad plikiem projektu |
| `XEC_PROFILE` | Aktywny profil konfiguracji |
| `XEC_COMMANDS_PATH` | Dodatkowe katalogi poleceń dynamicznych |
| `XEC_DEBUG` | Dodatkowa diagnostyka w odpowiednim podsystemie |
| `XEC_NO_INTERACTIVE` | Wyłączenie monitów generatora szablonów; uruchomienia nieterminalowe również nie mogą wyświetlać monitów |
| `NO_COLOR`, `FORCE_COLOR=0` | Standardowe zmienne sterujące kolorami |

Nadpisania ścieżek stosują zamianę na małe litery i zamieniają każde podkreślenie na kropkę: `XEC_VARS_APP_NAME=web` oznacza `vars.app.name = 'web'`. Wartości pozostają ciągami znaków. Nie istnieją uniwersalne zmienne sterujące wykonaniem o nazwach `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` ani `XEC_VERBOSE`. Używaj rzeczywistych opcji polecenia lub ustawień celu/zadania.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Powyższe przypisania wykorzystują składnię powłoki POSIX. W systemie Windows ustawiaj zmienne środowiskowe procesu zgodnie ze składnią wywołującej powłoki; Xec nie przepisuje powłoki hosta.

## Podgląd i wyjście maszynowe {#preview-and-machine-output}

Obsługiwane uruchomienie próbne musi identyfikować to, co jest znane bez wykonywania efektu. Bieżące źródło odrzuca podstawienia poleceń w konfiguracji podczas uruchomienia próbnego; podglądy dla skryptów oraz `eval` nie ewaluują programu i dlatego nie mogą wyliczyć jego efektów. `new` jawnie odrzuca nieobsługiwane podglądy zamiast zapisywać pliki pod flagą `--dry-run`. Te zabezpieczenia są nowsze niż wydanie npm 0.12.0.

Używaj wyjścia strukturalnego wyłącznie tam, gdzie polecenie definiuje wynik strukturalny. `xec config --output json validate` zwraca `valid`, `errors` oraz `warnings`. Nie parsuj kolorowanego tekstu jako potwierdzenia wdrożenia ani nie zakładaj, że ogólna flaga wyjścia serializuje wszystko, co wypisuje skrypt projektu.

### Wydanie przestrzeni roboczej {#workspace-release}

Po [zarejestrowaniu polecenia](../ops/release.md#use-the-library-in-another-workspace) uruchom `pnpm exec xec release --help`. Wybierz jedną operację na wywołanie.

| Operacja | Efekt po potwierdzeniu |
| --- | --- |
| `--list-packages` | Wypisz wykaz publicznych pakietów w kolejności zależności. Wersja ani potwierdzenie nie są wymagane. |
| `--prepare` | Zatwierdź wersje, zbuduj, zweryfikuj archiwa i utwórz lokalny tag. Dodaj `--offline` dla zależności z pamięci podręcznej. |
| `--push` | Wypchnij skonfigurowaną gałąź oraz dokładny tag atomowo. |
| `--ship` lub `--resume` | Wymagaj skonfigurowanego CI wypychania, uzgodnij przesyłanie do rejestru i zweryfikuj GitHub. Dodaj `--managed-registry` wyłącznie dla publikacji w Omnitron. |
| `--github-only` | Zweryfikuj wszystkie istniejące przesłane paczki i odzyskaj stan GitHub. Tylko ta operacja akceptuje `--workspace <path>`. |

Podaj dokładną wersję bez wiodącego `v`. Użyj `--dry-run`, aby uzyskać plan lokalny, oraz `--yes`, aby wykonać wybraną operację. Plan nie odpytuje usług zdalnych. Zachowaj ten sam [punkt odniesienia notatek](../ops/release.md#changelog-and-release-notes) podczas prób wysyłki i odzyskiwania.

## Kody zakończenia {#exit-codes}

Wspólna procedura obsługi błędów mapuje rozpoznane błędy w następujący sposób. Błędy natywnego parsera, zwykłe rzucone błędy oraz jawne kody zakończenia projektu mogą mieć inne pochodzenie; sam kod `1` nie klasyfikuje zdalnego wyniku operacji.

| Kod | Znaczenie |
| --- | --- |
| 0 | Polecenie zakończone pomyślnie |
| 1 | Ogólny lub niesklasyfikowany błąd |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Anulowanie przez `SIGINT` / `SIGTERM` |

Zakończone polecenie potomne zachowuje swój niezerowy kod zakończenia, również w trybie cichym. Dla udanego polecenia bezpośredniego stdout i stderr zachowują swój strumień oraz białe znaki; tryb cichy tłumi oba przechwycone strumienie. Nieudane polecenia używają stderr do diagnostyki. Bieżące źródło zawiera zredagowany podgląd każdego przechwyconego strumienia, ograniczony do 16 KiB, i jawnie oznacza obcięcie. Błędy JSON/YAML zachowują `exitCode`, `signal`, `stdout`, `stderr` oraz `outputTruncated`, gdy są dostępne; tryb debugowania nie dodaje tekstu wokół tego dokumentu. Zagnieżdżone przyczyny poleceń używają tego samego podglądu. Naprawia to brakujące wyjście/status z wydania npm 0.12.0. Limit dotyczy wyświetlania diagnostyki, a nie kontraktu przechwytywania wyników Core.

### Anulowanie {#cancellation}

Bieżące źródło przerywa nadrzędny zakres wykonywania przy pierwszym sygnale zakończenia i oczekuje na jego czyszczenie. Nadal obowiązują własne terminy operacji. Drugi sygnał wymusza zakończenie i zgłasza niekompletne czyszczenie. Ta skoordynowana ścieżka anulowania jest nowsza niż opublikowana wersja 0.12.0.

Preferuj zwrócenie wyniku lub rzucenie wyjątku ze skryptu zamiast wywołania `process.exit()`, które pomija oczekiwane czyszczenie. Lokalne anulowanie lub utrata transportu nie dowodzą, że zdalna mutacja została wycofana. Uzgodnij stan celu przed jej ponowieniem.

## Rozwiązywanie problemów {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Zastąp `<command>` diagnozowanym poleceniem. Porównaj zainstalowaną wersję oraz jej pomoc z plikiem lockfile projektu. Nie usuwaj współdzielonej pamięci podręcznej ani nie restartuj usług wyłącznie w celu zdiagnozowania parsowania poleceń.

### Pomiar wydajności {#performance-profiling}

W raporcie opóźnień zanotuj polecenie, zainstalowaną wersję, środowisko uruchomieniowe, platformę, stan zimnej/ciepłej pamięci podręcznej oraz powtórzone pomiary czasu. Nie ma uniwersalnej gwarancji milisekundowej ani pamięciowej dla uzgodnień SSH, kompilacji modułów czy wykrywania projektu.

## Zobacz także {#see-also}

- [Wybór interfejsu poleceń](./overview.md)
- [Pliki konfiguracyjne](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Polecenia niestandardowe](./custom/creating-commands.md)
- [Przenośne skrypty](../introduction/portable-scripts.md)
