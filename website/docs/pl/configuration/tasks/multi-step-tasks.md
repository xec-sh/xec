---
title: "Zadania wieloetapowe"
description: "Twórz zadania o przewidywalnej kolejności, ograniczonej równoległości, jawnym czyszczeniu oraz wynikach błędów"
slug: "/pl/docs/configuration/tasks/multi-step-tasks"
locale: "pl"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Zadania wieloetapowe {#multi-step-tasks}

Potok (pipeline) koordynuje polecenia należące do jednej operacji. Może zatrzymać zakolejkowaną pracę po wystąpieniu błędu i uruchomić jawne czyszczenie. Nie zapewnia on trwałej transakcji, automatycznego wycofywania usług ani dostarczania dokładnie jeden raz (exactly-once).

Poprawiony kontrakt wykonywania opisany poniżej znajduje się w wersji **Xec 0.13.0**. Opublikowana wersja 0.12.0 gubi część dziedziczonych wartości domyślnych i może pominąć `alwaysRun` po zadziałaniu fail-fast; zobacz [granicę wersji](./overview.md#version-boundary).

## Podstawowa struktura wieloetapowa {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Kroki domyślnie wykonują się sekwencyjnie. Następne polecenie uruchamia się dopiero po zakończeniu poprzedniego. `timeout` dotyczy każdego polecenia osobno, a nie całego potoku.

## Typy kroków {#step-types}

Krok wybiera dokładnie jedno z pól: `command`, `task` lub `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Plik raportu jest skryptem należącym do projektu. Zagnieżdżone zadania dziedziczą parametry, a następnie stosują własne wartości domyślne dla brakujących danych. Brak wymaganych parametrów, cykle oraz zagnieżdżenie przekraczające dziesięć zadań kończą się jawnym błędem. Argumenty skryptu to ciągi znaków przekazywane przez kontekst skryptowy Xec; zagnieżdżone zadanie otrzymuje parametry, a nie `args`.

## Zakres wykonywania {#execution-scope}

Cel, środowisko, katalog roboczy i limit czasu poleceń zadania nadrzędnego są przekazywane do kroków i zagnieżdżonych zadań. `step.target` wybiera inny cel dla danego kroku; `step.env` nadpisuje środowisko zadania, przy czym środowisko wywołującego ma najwyższy priorytet. Krok nie definiuje własnego `workdir` ani `timeout`. Dziedziczone opcje wywołującego mają również pierwszeństwo przed wartościami domyślnymi zagnieżdżonego zadania. Gdy potrzebny jest odrębny zakres, użyj osobnego zadania najwyższego poziomu lub jawnego uchwytu wykonania w TypeScript.

`step.targets` obsługuje ograniczone rozgałęzienie (fan-out) polecenia na wiele celów. Nie można tego łączyć z pojedynczym celem, krokiem skryptu/zagnieżdżonego zadania ani obiektowymi handlerami odzyskiwania. Twórz osobne zadania dla poszczególnych celów, gdy odzyskiwanie zależy od maszyny, na której wystąpił błąd.

## Wykonywanie warunkowe {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Warunek może być wartością logiczną, liczbą lub ciągiem wyrażenia; liczbowe zero oznacza fałsz. Fałszywy warunek rejestruje krok jako pominięty. Niepoprawnie sformułowane wyrażenie lub nierozwiązana wartość powoduje błąd, a nie pomyślne pominięcie. Warunki korzystają z ewaluatora wyrażeń konfiguracyjnych; nie wykonują dowolnego kodu JavaScript ani poleceń powłoki.

## Zarejestrowane wyjście {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` zapisuje przycięte (trimmed) standardowe wyjście w `vars` dla kolejnych kroków sekwencyjnych. Nie jest to parser JSON ani trwały artefakt. Puste wyjście również może zostać zarejestrowane. Kroki zakończone błędem lub pominięte nie dostarczają nowej wartości. Zapisany tekst pozostaje danymi, nawet jeśli zawiera `${cmd:...}`. Kroki równoległe nie mogą rejestrować zależnych wyjść.

## Błędy i czyszczenie {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Projekt musi dostarczać `report` oraz `fixture:release`. Czyszczenie musi dotyczyć wyłącznie zasobów należących do tej operacji i być bezpieczne także wtedy, gdy konfiguracja wstępna nie została ukończona.

| Ustawienie | Efekt |
| --- | --- |
| `failFast: true` (domyślnie) | Zatrzymaj uruchamianie zwykłych kroków po nieobsłużonym błędzie |
| `failFast: false` | Kontynuuj zwykłe kroki przy zachowaniu informacji o błędzie |
| `onFailure: continue` lub `ignore` | Jawnie zaakceptuj ten nieudany krok na potrzeby kontynuacji potoku i zbiorczego sukcesu; w wynikach krok pozostaje oznaczony jako nieudany |
| `onFailure: abort` | Zatrzymaj zakolejkowane zwykłe kroki nawet wtedy, gdy fail-fast jest wyłączony |
| `onSuccess: abort` | Zakończ zwykłą pracę po tym pomyślnym kroku |
| `alwaysRun: true` | Uruchom ten krok nawet po zatrzymaniu zwykłej pracy |

Błąd ewaluacji warunku nie może zostać zaakceptowany jako spełniony warunek przez handler błędów. Niepowodzenie czyszczenia również powoduje błąd całego potoku. Wyniki zachowują kolejność źródłową ze stabilnymi indeksami i powodami pominięcia, dzięki czemu zduplikowane nazwy wyświetlane nie zmieniają klasyfikacji błędów.

## Ponawianie i odzyskiwanie {#retry-and-recovery}

Obiektowe `onFailure` może określać `retry` i `delay` dla **pojedynczego polecenia na jednym celu**. Ponawiane jest wyłącznie potwierdzone zakończenie polecenia niezerowym kodem wyjścia. Przekroczenie limitu czasu, anulowanie transportu lub nieznany wynik nie są ślepo powtarzane. Autor zadania nadal musi zapewnić, że powtórzenie ukończonego, nieudanego polecenia jest bezpieczne.

Po wyczerpaniu ponowień `onFailure.command` lub `onFailure.task` może uruchomić jawną akcję odzyskiwania. Wybierz jedną z nich. Jej wynik jest zapisywany osobno jako `recovery`; nawet pomyślne czyszczenie nie zamienia pierwotnej nieudanej akcji w sukces. Jeśli odzyskiwanie również zawiedzie, oba błędy pozostają dostępne.

W przypadku wdrożenia sprawdź rzeczywisty stan operacji przed podjęciem decyzji o ponowieniu. Użyj [API Pipeline](../../ops/pipeline.md) lub natywnego mechanizmu wdrożeniowego systemu, gdy wymagany jest jego kontrakt stanu i wycofywania; samo harmonogramowanie w YAML nie dostarcza takiego kontraktu.

## Wykonywanie równoległe {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Używaj tego wyłącznie dla niezależnych operacji. Domyślny limit równoległości wynosi 8. Fail-fast zatrzymuje zakolejkowane kroki, ale oczekuje na te już uruchomione. Kroki `alwaysRun` tworzą uporządkowaną fazę czyszczenia po ustabilizowaniu się całej rozpoczętej zwykłej pracy, zapobiegając wyścigom między czyszczeniem a wciąż działającym zadaniem roboczym.

Skrypty działające w ramach tego samego procesu nie mogą być uruchamiane w potoku równoległym, w tym także przez zagnieżdżone zadanie. Ich efektów na poziomie procesu i stanu globalnego nie da się odizolować obietnicą (Promise). Użyj kroków poleceń dla izolowanych procesów programów albo pozwól programowi w TypeScript jawnie zarządzać swoją współbieżnością.

## Zobacz też {#see-also}

- [Kontrakt zadań i granica wydania](./overview.md)
- [Zadania poleceń i skryptów](./simple-tasks.md)
- [Parametry i konfiguracja](../variables/overview.md)
- [API Pipeline](../../ops/pipeline.md)
