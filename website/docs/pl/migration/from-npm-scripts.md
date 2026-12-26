---
title: "Migracja ze skryptów npm"
description: "Przenieś sprawdzenie npm do Xec, zachowując kolejność poleceń, obsługę błędów i istniejących wywołujących."
slug: "/pl/docs/migration/from-npm-scripts"
locale: "pl"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migracja ze skryptów npm do Xec {#migrating-from-npm-scripts-to-xec}

## Przegląd {#overview}

Sklep sprawdza ceny w katalogu przed testowaniem procesu zakupu. Błędna cena
musi zatrzymać uruchomienie. Przenieś tę decyzję do jednego zadania Xec i
zachowaj obie reguły biznesowe w istniejących testach.

## Dlaczego warto migrować? {#why-migrate-to-xec}

### Gdzie skrypty npm stają się trudne w utrzymaniu {#limitations-of-npm-scripts}

Załóżmy, że `package.json` zawiera ten skrypt i oba pliki istnieją.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

Łańcuch działa. Problemy zaczynają się, gdy CI powtarza go z innymi flagami
albo inny programista dopisze polecenie czyszczące, które ukrywa kod wyjścia.

### Co dodaje Xec {#xec-advantages}

Zadanie nadaje każdemu krokowi nazwę, kolejność i politykę błędów. CI oraz
programiści mogą przeglądać i uruchamiać to zadanie z tego samego katalogu
głównego projektu.

## Wybór strategii migracji {#migration-strategies}

### Zachowaj istniejących wywołujących {#strategy-1-gradual-migration}

[Zainstaluj CLI lokalnie](../introduction/installation.md#project-installation)
i zatwierdź plik blokady. Porównaj stare i nowe polecenia zarówno dla danych
przechodzących, jak i powodujących błąd. Następnie zastąp starą implementację
[aliasem zgodności](#compatibility-bridge).

### Zmień wszystkich wywołujących naraz {#strategy-2-full-migration}

Jeśli projekt jest właścicielem wszystkich wywołujących, zaktualizuj jednocześnie
CI, instrukcje dla programistów oraz zadania edytora. Usuń stary skrypt w tej
samej zmianie.

## Przenoszenie typowych wzorców {#common-patterns-migration}

### Jedno polecenie {#1-simple-commands}

Pojedynczy plik wykonywalny pasuje do pola `command` zadania.
[Twoja pierwsza automatyzacja](../guides/automation/first-automation.md) zawiera
kompletny test katalogu, który możesz uruchomić od pustego projektu.

### Polecenia po kolei {#2-sequential-commands}

Dla sklepu zapisz oba kroki w `.xec/config.yaml`. Domyślne jest wykonanie
sekwencyjne, gdzie błąd zatrzymuje pozostałe zwykłe kroki.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Użyj lokalnie zainstalowanego CLI. Podejrzyj kolejność kroków, a następnie
uruchom testy.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Spraw, by jedna cena w katalogu była nieprawidłowa. Drugie polecenie musi
zakończyć się błędem przed uruchomieniem testów zakupu. Przywróć cenę i
potwierdź, że oba testy przechodzą.

### Niezależne polecenia {#3-parallel-commands}

Dla niezależnych kroków ustaw `parallel: true` oraz `maxConcurrent` na zadaniu.
Zachowaj sekwencyjność sprawdzeń sklepu, ponieważ testy zakupu zależą od
prawidłowych cen.

### Zmienne środowiskowe {#4-environment-variables}

Przenieś wspólne ustawienia do `env` zadania. Użyj `env` kroku dla
pojedynczego polecenia, na przykład `env: { NODE_ENV: test }`. Sekrety
przekazuj przez runner.

### Haki cyklu życia {#5-prepost-hooks}

Sprawdź obecność `precheck` i `postcheck` przed przełączeniem wywołujących.
Bezpośrednie wywołanie Xec pomija haki cyklu życia npm. Przenieś wymagane
przygotowanie do wcześniejszego kroku. Użyj `alwaysRun: true` dla czyszczenia,
które musi wykonać się także po błędzie. Musi ono tolerować niepełną
konfigurację początkową.

### Polecenia wieloplatformowe {#6-cross-platform-commands}

Używaj tego samego pliku wykonywalnego i argumentów na każdym obsługiwanym
runnerze. Polecenia specyficzne dla powłoki, takie jak `cp` czy `export`,
sprawdzaj osobno.

## Złożone przepływy pracy {#complex-workflows}

### Budowanie i wdrażanie {#build-and-deploy-pipeline}

Użyj [potoku](../ops/pipeline.md), gdy kilka sprawdzeń zależy od jednego
budowania. Zweryfikuj powstały artefakt przed wdrożeniem. W przypadku pakietów
postępuj zgodnie z [przepływem pracy wydań](../ops/release.md), aby wznowić
publikację dokładnie tych archiwów, które przeszły weryfikację.

## Praca z monorepo {#working-with-monorepos}

Uruchamiaj zadanie z katalogu głównego przestrzeni roboczej. Jeśli Turbo już
określa, które pakiety muszą zostać zbudowane najpierw, wywołaj jego graf raz.
Utrzymuj tę kolejność zależności w `turbo.json`.

## Lista kontrolna migracji {#migration-checklist}

### 1. Zapisz punkt odniesienia {#phase-1-setup}

Zapisz katalog roboczy, narzędzia, dane wejściowe, wyjściowe oraz kody wyjścia.

### 2. Sprawdź jedno polecenie {#phase-2-migrate-simple-scripts}

Porównaj znany błąd i sukces z oryginalnym skryptem npm.

### 3. Sprawdź kolejność {#phase-3-migrate-complex-workflows}

Wywołaj błąd na wczesnym kroku. Zweryfikuj, czy zależna praca się zatrzymuje, a
czyszczenie wykonuje.

### 4. Sprawdź każde środowisko {#phase-4-migrate-environment-specific-scripts}

Przetestuj na czystej kopii roboczej z `npm ci` i tą samą wersją Node co w CI.

### 5. Przełącz wywołujących {#phase-5-complete-migration}

Wyszukaj pozostałe wywołania `npm run check`. Zachowaj alias tylko tak długo,
jak długo wywołujący nadal go potrzebuje.

## Mostek zgodności {#compatibility-bridge}

Jeśli inne projekty wywołują `npm run check`, zastąp oryginalny skrypt tym
aliasem po zmigrowaniu ewentualnych haków.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Polecenia testowe trzymaj w Xec. Wywołanie `npm run check` wewnątrz zadania Xec
spowodowałoby rekurencję.

## Co dalej {#advanced-features-after-migration}

### Wiele celów {#1-multi-target-deployment}

Zdefiniuj nazwane [cele](../configuration/overview.md). Zweryfikuj, gdzie
znajdują się pliki wejściowe przed przeniesieniem polecenia na innego hosta.

### Wykonanie warunkowe {#2-conditional-execution}

Użyj `when` kroku dla prac opcjonalnych. Wymagane sprawdzenia pozostaw
bezwarunkowe.

### Monity interaktywne {#3-interactive-prompts}

Używaj [Kit](../kit/index.md) do zbierania lokalnych wyborów. W CI przyjmuj
jawne dane wejściowe, ponieważ nikt tam nie odpowie na monit.

### Śledzenie postępu {#4-progress-tracking}

Nazwij każdy krok od jego obserwowalnego rezultatu. Nieudane sprawdzenie
powinno wskazywać operatorowi, który test uruchomić bezpośrednio.

## Rozwiązywanie problemów {#common-gotchas}

### Ścieżki {#1-path-differences}

Jeśli brakuje pliku, porównaj oryginalny katalog pakietu z katalogiem, z
którego wywołano Xec.

### Powłoki {#2-shell-differences}

Jeśli cytowanie zmienia argumenty, użyj
[bezpośredniego API argumentów](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Środowisko {#3-environment-variables}

Jeśli polecenie polega na `npm_package_*` lub `npm_lifecycle_event`, przekaż
wymaganą wartość jawnie. Sprawdzaj nazwę zmiennej bez logowania jej zawartości.

## Uzyskiwanie pomocy {#getting-help}

Użyj `npm exec -- xec inspect tasks`, aby sprawdzić wykrywanie zadań, oraz
[dokumentacji referencyjnej run](../commands/built-in/run.md), aby sprawdzić
opcje.

## Podsumowanie {#summary}

Migracja jest zakończona, gdy lokalne uruchomienia i CI są zgodne co do danych
wejściowych, wyniku oraz kroków pominiętych po błędzie. Oba używają tego samego
zadania.
