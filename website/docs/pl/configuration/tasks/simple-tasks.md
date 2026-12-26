---
sidebar_label: "Proste zadania"
title: "Zadania poleceń i skryptów"
description: "Konfiguracja pojedynczego polecenia lub skryptu z jawnymi parametrami, celami wykonania i domyślnymi ustawieniami"
slug: "/pl/docs/configuration/tasks/simple-tasks"
locale: "pl"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Proste zadania {#simple-tasks}

Proste zadanie wskazuje jedno polecenie powłoki lub jeden plik skryptu. Zacznij od
polecenia, gdy używane narzędzie zapewnia już potrzebne zachowanie; użyj skryptu,
gdy operacja wymaga typowanych danych, rozgałęzień lub jawnej obsługi odzyskiwania po
błędach.

Opisane tu poprawki bezpieczeństwa i dziedziczenia znajdują się w wersji **Xec 0.13.0**.
Przed użyciem parametrów lub trybu dry-run w zainstalowanym wydaniu przeczytaj sekcję
[granica wydanej wersji 0.12.0](./overview.md#version-boundary).

## Zadania oparte na poleceniach {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

Pole `command` jest zaufanym kodem powłoki. Operatory takie jak potoki i
przekierowania należą do tego kodu; parametr zawierający `|`, `;` lub `$()` nie
uzyskuje takich samych uprawnień we wzmocnionym silniku wykonawczym. Dla dowolnych
argumentów programu skrypty mogą używać API Core z opcją `shell: false`.

## Właściwości zadania {#task-properties}

| Właściwość | Kontrakt |
| --- | --- |
| `description` | Tekst pomocy wyświetlany podczas inspekcji zadania |
| `command` lub `script` | Dokładnie jedna postać wykonywalna |
| `target` | Jedno skonfigurowane lub rozwiązywalne odniesienie do celu |
| `targets` | Rozłączne odniesienia do celów wyłącznie dla zadania opartego na poleceniu |
| `maxConcurrent` | Dodatnia liczba całkowita ograniczająca równoległe rozgałęzienie poleceń; domyślnie 8 |
| `workdir` | Katalog roboczy poleceń w ich docelowym środowisku wykonania |
| `env` | Jawne zmienne środowiskowe przekazywane do tego celu |
| `timeout` | Limit czasu na polecenie w milisekundach lub jako ciąg `ms`/`s`/`m`/`h`; zero wyłącza limit |
| `params` | Nazwane definicje parametrów i ich walidacja |
| `private` | Ukrywa zadanie na standardowej liście; nie ogranicza jego wykonania |

Domyślny awaryjny limit czasu polecenia wynosi 60 sekund, chyba że wywołujący,
zadanie, cel lub domyślna konfiguracja silnika wykonawczego określa inny. Ciąg
liczbowy bez jednostki oznacza w definicji zadania milisekundy; jawne jednostki
ułatwiają przegląd konfiguracji.

## Określanie celu {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Odniesienie wskazuje, gdzie uruchamiane jest polecenie. Nie kopiuje ono lokalnej
kopii roboczej na tę maszynę, nie instaluje zależności ani nie nadaje uprawnień. SSH
stosuje zadeklarowaną politykę kluczy hosta i uwierzytelniania.

Dla wielu maszyn pole `targets` jest listą jawnych odniesień, a nie wzorcem z
symbolami wieloznacznymi:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Oba wskazane hosty muszą istnieć w konfiguracji projektu. Wszystkie cele są
rozwiązywane przed rozpoczęciem wykonania. Uruchomione operacje są oczekiwane nawet
wtedy, gdy jedna z nich zawiedzie; częściowe niepowodzenie wykonania równoległego
jest raportowane jako błąd. Do odzyskiwania per cel użyj osobnych zadań.

## Zmienne środowiskowe {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

Kolejność pierwszeństwa to: cel, zadanie, krok, a następnie jawne środowisko
przekazane przez wywołującego. Lokalny obiekt `process.env` jest dostępny podczas
rozwiązywania wyrażeń `${env.NAME}`, ale nie jest automatycznie kopiowany na hosta
SSH, do kontenera ani do poda. Przekazuj wyłącznie te wartości, których potrzebuje
zdalna operacja. Dane uwierzytelniające nie powinny pojawiać się w argumentach
poleceń ani w przykładach.

## Parametry {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` to własny program raportujący projektu; Xec go nie dostarcza.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

Walidacja obsługuje typy `string`, `number`, `boolean`, `array` i `enum`, wraz ze
wzorcami ciągów znaków, ograniczeniami liczbowymi, ograniczeniami elementów/liczności
tablic, parametrami wymaganymi oraz wartościami domyślnymi. Parametry zadań są
nazwane. Nazwy CLI z kropkami są kluczami dosłownymi, a nie konstruktorem obiektów;
gdy program potrzebuje ustrukturyzowanych danych wejściowych, przekaż wartość JSON.

## Zadania oparte na skryptach {#script-tasks}

Wartość `script` wskazuje na plik. Nie zawiera ona wbudowanego kodu JavaScript:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Plik jest uruchamiany w lokalnym procesie Xec za pośrednictwem loadera skryptów.
W skrypcie zadania `$target` udostępnia wybrany cel oraz domyślne ustawienia
polecenia. Zwykłe `$` pozostaje standardowym silnikiem Core. Wywołania systemu plików
JavaScript oraz żądania HTTP nadal wykonują się lokalnie.

Pola `workdir`, `env` i `timeout` konfigurują polecenia wykonywane przez `$target`;
nie modyfikują całego procesu ani nie nakładają limitu czasu na własne zużycie CPU,
timery czy wywołania sieciowe skryptu. Program wymagający twardego limitu czasu procesu
umieść za zadaniem opartym na poleceniu.

## Obsługa błędów {#error-handling}

Niezerowy kod wyjścia polecenia kończy zadanie niepowodzeniem i zachowuje kod wyjścia.
Pole `onError.command` na poziomie zadania może uruchomić jawne polecenie
czyszczące; `onError.emit` emituje lokalne zdarzenie silnika wykonawczego dla
subskrybentów API. Nie jest to zewnętrzny broker zdarzeń. Te same pola w sekcji
`onSuccess` uruchamiają się po sukcesie we wzmocnionej gałęzi `main`.

Pierwotna przyczyna błędu pozostaje widoczna. Jeśli procedura obsługi błędu również
zawiedzie, zachowywane są obie przyczyny. Błędy konfiguracji nie uruchamiają procedur
obsługi błędów. Nie traktuj ogólnego polecenia czyszczącego jako dowodu, że
częściowo wykonane wdrożenie zostało wycofane.

## Zobacz także {#see-also}

- [Kontrakt zadań i granica wydania](./overview.md)
- [Zadania wielokrokowe](./multi-step-tasks.md)
- [Interpolacja konfiguracji](../variables/overview.md)
- [Literały szablonowe Core](../../core/execution-engine/template-literals.md)
