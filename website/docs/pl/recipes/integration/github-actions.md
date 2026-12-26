---
title: "Integracja z GitHub Actions"
description: "Konfiguracja zablokowanego projektu Xec na runnerze GitHub i wywoływanie tego samego zadania weryfikacyjnego, które jest używane lokalnie."
slug: "/pl/docs/recipes/integration/github-actions"
locale: "pl"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Integracja z GitHub Actions {#github-actions-integration}

## Problem {#problem}

Test dodany do lokalnego polecenia programisty może zniknąć z CI, jeśli przepływ pracy utrzymuje osobną listę sprawdzeń. Zapewnij zadaniu jeden punkt wejścia projektu, a konfigurację runnera pozostaw w GitHub Actions.

## Rozwiązanie {#solution}

Użyj zatwierdzonego w repozytorium pliku `.xec/config.yaml` na potrzeby sprawdzeń oraz zablokowanej zależności deweloperskiej od `@xec-sh/cli`. Żądanie ściągnięcia (pull request) może wtedy uruchomić ten sam kod z dostępem do repozytorium wyłącznie do odczytu i bez poświadczeń publikacyjnych.

## Szybki przykład {#quick-example}

Zacznij od [zadania `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline). Po pobraniu repozytorium i instalacji ze zamrożonego pliku blokady (frozen install) wywołaj je w jednym kroku.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` jest nazwą zadania w projekcie. W repozytorium posiadającym typowane polecenie weryfikacji użyj zamiast tego jego zadeklarowanego interfejsu. Przykładowo repozytorium Xec używa `pnpm exec xec verify --ci` do swoich sprawdzeń automatyzacji.

## Kompletne receptury GitHub Actions {#complete-github-actions-recipes}

### Konfiguracja akcji Xec {#xec-action-setup}

Akcja [setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) działa z wbudowanymi modułami Node jeszcze przed zainstalowaniem Xec. Odczytuje dokładną wersję `packageManager` z pobranego pliku `package.json` projektu i wymaga pasującego wpisu w pierwszym dokumencie pliku `pnpm-lock.yaml`. Platforma oraz architektura runnera determinują wybór archiwum `@pnpm/exe.*`. Akcja pobiera je anonimowo z `https://registry.omnitron.dev/`, weryfikuje sumę SHA-512 przed rozpakowaniem i sprawdza wersję pliku wykonywalnego.

Najpierw uruchom `actions/setup-node`. Pomiń poświadczenia rejestru i uruchom instalację zamrożoną w **kolejnym** kroku, aby widziała nowy `PATH` oraz odizolowaną konfigurację npm. Dla zależności natywnych w systemie Linux ustaw `node-gyp: 'true'` w sekcji `with`, aby użyć nakładki (shim) i plików nagłówkowych dostarczonych z wybranym środowiskiem Node. Inne platformy ignorują tę opcję.

Przykład wykorzystuje akcję ze zweryfikowanego commita Xec. Możesz użyć jej ponownie bez kopiowania żadnych skryptów do swojego repozytorium. W samym projekcie Xec przepływy pracy używają `./.github/actions/setup-pnpm` do testowania pobranej rewizji. Przed włączeniem przepływu pracy skonfiguruj [dostęp do rejestru](../../introduction/installation.md#project-installation) i zatwierdź plik blokady.

### Kompletny przepływ pracy CI/CD {#complete-cicd-workflow}

Zapisz jako `.github/workflows/ci.yml` w projekcie zawierającym zadanie `ci`. To zadanie (job) odpowiada za walidację. Wdrożenie utrzymuj w chronionym zadaniu, które pobiera zaakceptowany artefakt ze zweryfikowanego commita.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

Przykład przypina rewizje akcji. Weryfikuj te przypięcia oraz macierz wersji Node równolegle ze zmianami wspieranych przez projekt środowisk uruchomieniowych.

### Skrypty Xec dla CI/CD {#xec-scripts-for-cicd}

Gdy zadanie wymaga typowanych opcji lub ustrukturyzowanego wyjścia, zarejestruj polecenie w `.xec/commands/`. Pozwól, aby to polecenie zarządzało walidacją argumentów, kolejnością kroków, limitami czasu oraz propagacją błędów. Przed użyciem go w zadaniu przejrzyj wygenerowaną dla niego pomoc. Polecenie automatyzacji może raportować plan bez jego uruchamiania, jeśli projekt implementuje taką opcję.

### Testowanie macierzowe {#matrix-testing}

Każde zadanie macierzy instaluje zablokowany graf zależności w swoim własnym środowisku uruchomieniowym. Przy `fail-fast: false` niepowodzenie na starszej wersji Node nadal pozwala zakończyć się zadaniu dla nowszej wersji Node. Uwzględnij środowisko uruchomieniowe i platformę w nazwach artefaktów. Utrzymuj jednego wyznaczonego producenta dla serii wydania, aby osobne uruchomienia nie mogły opublikować konkurujących ze sobą bajtów.

### Przepływy pracy wielokrotnego użytku {#reusable-workflows}

Współdziel konfigurację runnera poprzez `workflow_call`, gdy wiele projektów korzysta z tego samego kontraktu. Utrzymuj stałe polecenie i przekazuj ograniczone dane wejściowe, takie jak wspierane wersje środowiska uruchomieniowego. Unikaj przyjmowania dowolnego tekstu powłoki lub przekazywania każdego sekretu od wywołującego.

## Przykłady użycia {#usage-examples}

Mając już dostępne przypięte `pnpm`, odtwórz kończące się błędem zadanie macierzy z czystego pobrania kodu (clean checkout) na tej samej wersji Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Podgląd ułatwia sprawdzenie sekwencji kroków. Jedynie ostatnie wywołanie faktycznie uruchamia sprawdzenia. W tym przykładzie `pnpm exec xec run ci:unit` izoluje testy.

## Najlepsze praktyki {#best-practices}

Oddziel uprzywilejowaną publikację od żądań ściągnięcia (pull requests). Jeśli publikacja wymaga pomyślnego `push` na `main`, zweryfikuj przepływ pracy, zdarzenie, gałąź, commit oraz wynik przed pierwszym przesłaniem. Moduł Ops [release API](../../ops/release.md) dostarcza współdzieloną ścieżkę publikacji dla poleceń projektu. Pomyślny test na referencji scalającej PR obejmuje inną tożsamość kodu źródłowego.

## Rozwiązywanie problemów {#troubleshooting}

### Debugowanie przepływów pracy {#workflow-debugging}

| Objaw | Co sprawdzić |
| --- | --- |
| Niezgodność blokady menedżera pakietów | Dokładne pole `packageManager` oraz pierwszy dokument YAML w pliku blokady. |
| Brak `pnpm` | Krok inicjalizacji (bootstrap), jego kod wyjścia oraz to, czy instalacja rozpoczyna się w kolejnym kroku. |
| `Task 'ci' not found` | Katalog pobrania repozytorium (checkout), plik `.xec/config.yaml` oraz nazwę zadania. |
| Zadanie raportuje sukces po nieudanym teście | Obsługę błędów kroku, warunki pomijania oraz to, czy polecenie propaguje wynik niepowodzenia. |

### Problemy z uprawnieniami {#permission-issues}

Błąd odczytu podczas instalacji zależności wymaga sprawdzenia adresów URL rejestru, konfiguracji zakresów (scopes) oraz żądanej wersji. Publiczne pakiety Xec są dostępne bez tokena wydawcy. W przypadku błędu uprawnień artefaktu lub wdrożenia sprawdź osobno konkretne zadanie oraz chronione środowisko.

## Powiązane tematy {#related-topics}

- [Potoki CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Polecenia projektu](../../commands/custom/creating-commands.md)
- [Automatyzacja wdrożeń](../../guides/automation/deployment.md)
