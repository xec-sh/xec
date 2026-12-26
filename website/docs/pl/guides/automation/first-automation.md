---
sidebar_position: 1
title: "Twoja pierwsza automatyzacja w Xec"
description: "Przekształć regułę cenową katalogu w jedno powtarzalne sprawdzenie dla programistów i CI."
slug: "/pl/docs/guides/automation/first-automation"
locale: "pl"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Twoja pierwsza automatyzacja w Xec {#your-first-xec-automation}

Sklep importuje ceny w centach. Wartość `12.50` oznaczałaby dwanaście i pół centa, więc zespół chce wychwytywać takie błędy przed publikacją katalogu. Zapewnij programistom i CI jedno polecenie, `xec run check`, które kończy się niepowodzeniem przy błędnych danych.

## Wymagania wstępne {#prerequisites}

Zacznij w projekcie z Node.js 22.18 lub nowszym, pnpm oraz [lokalnie zainstalowanym CLI](../../introduction/installation.md#project-installation). Uruchamiaj przykłady z katalogu zawierającego `package.json`. Potwierdź, że `pnpm exec xec --version` wypisuje przypiętą wersję.

Utwórz dwa katalogi: `test` oraz `.xec`. Poniższe trzy pliki tworzą kompletne sprawdzenie. Node uruchamia asercje, a Xec daje zespołowi jedno nazwane zadanie. Nie ma żadnego procesu budowania ani usługi do uruchomienia.

## Napisz test katalogu {#your-first-script}

### 1. Utwórz mały katalog {#1-create-a-simple-script}

Zapisz tę listę jako `catalog.json`. Darmowy produkt jest prawidłowy.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Wymuś błąd sprawdzania przy nieprawidłowych danych {#2-add-error-handling}

Utwórz `test/catalog.test.mjs`. Umieść regułę cenową w teście, aby potrafił dokładnie wyjaśnić, który produkt zawiódł.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Zdecyduj, gdzie należy umieścić interakcję {#3-make-it-interactive}

Ten sam plik powinien przechodzić lub kończyć się niepowodzeniem identycznie w terminalu oraz w CI. Utrzymuj test bezobsługowy. Jeśli redaktor potrzebuje pomocy przy wyborze katalogu, umieść ten wybór w osobnym [monicie Kit](../../kit/index.md) przed uruchomieniem sprawdzenia.

## Korzystanie z plików konfiguracyjnych {#using-configuration-files}

### Utwórz plik `.xec/config.yaml` {#create-xecconfigyaml}

Nadaj sprawdzeniu nazwę i termin wykonania. Xec uruchamia test bezpośrednio.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Uruchom skonfigurowane zadanie {#use-configuration-in-scripts}

Uruchom `pnpm exec xec inspect tasks` i poszukaj `check`. Wyświetl podgląd zadania, a następnie je wykonaj.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

Pierwsze polecenie pokazuje plan. Drugie uruchamia test i kończy się pomyślnie dla przykładowego katalogu. Zmień `priceCents` kubka z `1250` na `12.50` i uruchom drugie polecenie ponownie. Oczekuj niezerowego kodu zakończenia. Uruchom `node --test test/catalog.test.mjs`, aby zobaczyć asercję bezpośrednio. Przywróć `1250` i powtórz sprawdzenie.

## Automatyzacja w wielu środowiskach {#multi-environment-automation}

### Wykonywanie lokalne i zdalne {#local-and-remote-execution}

W przypadku CI pobierz tę samą rewizję i uruchom `pnpm install --frozen-lockfile`. Użyj `pnpm exec xec run check` w kroku weryfikacji [przepisu dla GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). Przepis używa nazwy `ci` dla większego zestawu testów, więc podstaw nazwę zadania z tego projektu.

Jeśli katalog znajduje się na innym hoście, zdecyduj, którą kopię zwalidować. Lokalne wywołanie `readFile` odczytuje lokalną kopię nawet wtedy, gdy skrypt wykonuje również [polecenia SSH](../../targets/ssh/overview.md).

### Automatyzacja w kontenerach Docker {#docker-container-automation}

W przypadku testu w kontenerze zapewnij Node, test oraz katalog w tym samym układzie katalogu roboczego. Uruchom sprawdzenie wewnątrz tego środowiska. Samo podanie nazwy kontenera nie kopiuje plików ani nie instaluje narzędzi.

## Wykonywanie równoległe {#parallel-execution}

Drugie niezależne sprawdzenie katalogu może znajdować się w tym samym zestawie testów. Publikację wykonuj dopiero po pomyślnym przejściu każdego wymaganego sprawdzenia. Dla osobnych poleceń o różnych wymaganiach wstępnych użyj [potoku (pipeline)](../../ops/pipeline.md).

## Dobre praktyki {#best-practices}

### 1. Zachowuj błędy {#1-always-handle-errors}

Nieprzechwycona asercja już powoduje niepowodzenie programu uruchamiającego. Przechwytuj ją wyłącznie po to, by dodać przydatny kontekst, a następnie przekaż błąd dalej.

### 2. Ogranicz środowisko {#2-use-environment-variables-safely}

Test odczytuje publiczne dane testowe. Nie potrzebuje tokenu rejestru ani tokenu wdrożeniowego.

### 3. Informuj o postępie {#3-provide-progress-feedback}

Nazwij każdy test zgodnie z regułą, którą egzekwuje. Dołączaj identyfikator produktu do komunikatów błędów, aby redaktor mógł poprawić właściwy wiersz.

### 4. Zadbaj o idempotentność powtórnych uruchomień {#4-make-scripts-idempotent}

Sprawdzenie pozostawia dane wejściowe bez zmian. Uruchom je dwukrotnie na tym samym pliku przed dodaniem go do CI.

## Typowe wzorce {#common-patterns}

### Czyszczenie po zakończeniu {#cleanup-on-exit}

Jeśli późniejszy test tworzy kopię tymczasową, zarejestruj jej czyszczenie w programie uruchamiającym testy natychmiast po utworzeniu kopii. Usuwaj wyłącznie tę kopię, której właścicielem jest dany test.

### Wykonywanie warunkowe {#conditional-execution}

Zdecyduj, czy brakujący katalog jest błędem. Tutaj jest on wymagany, więc nieudany odczyt przerywa sprawdzenie.

### Szablon ze zmiennymi {#template-with-variables}

Zachowaj stałą nazwę pliku do czasu pojawienia się drugiego katalogu. Gdy dodasz [parametr zadania](../../commands/built-in/run.md#task-parameters), zweryfikuj wybrany katalog względem dozwolonego zestawu.

## Rozwiązywanie problemów {#troubleshooting}

### Nie znaleziono polecenia {#command-not-found}

Sprawdź `node --version` oraz `pnpm exec xec --version`. Użyj `pnpm exec xec inspect tasks`, aby potwierdzić, że Xec znalazł `check`.

### Brak uprawnień {#permission-denied}

Program uruchamiający potrzebuje uprawnień do odczytu obu plików. Sprawdź ich właściciela oraz katalog roboczy przed zmianą uprawnień.

### Debugowanie skryptów {#debugging-scripts}

Uruchom test Node bezpośrednio z katalogu głównego projektu. Jeśli tam przechodzi, porównaj podgląd zadania z poleceniem, które właśnie uruchomiłeś.

## Podsumowanie {#summary}

Test jest właścicielem jednej reguły biznesowej. Zadanie nadaje mu stabilną nazwę i termin wykonania. CI uruchamia to samo sprawdzenie na rewizji, którą zamierza opublikować.

## Następne kroki {#next-steps}

- [Dodaj typowane polecenie projektu wykorzystujące istniejące sprawdzenie Ops](./workflow-design.md)
- [Uruchom kilka sprawdzeń po kolei](./ci-cd-pipelines.md#simple-build-pipeline)
- [Przenieś istniejący skrypt npm](../../migration/from-npm-scripts.md)
- [Zweryfikuj wydanie pakietu](../../ops/release.md)
