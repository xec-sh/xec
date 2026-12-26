---
sidebar_position: 4
title: "Automatyzacja testów"
description: "Uruchamiaj ukierunkowane testy przez zadania Xec i weryfikuj, czy niespełnione wymagania wstępne blokują dalsze działania."
slug: "/pl/docs/guides/automation/testing"
locale: "pl"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Automatyzacja testów {#test-automation}

Dobre polecenie testowe pozwala odtworzyć błąd lokalnie i informuje CI, kiedy należy przerwać pracę. Testuj także samą automatyzację. W szczególności niepowodzenie sprawdzenia musi uniemożliwić uruchomienie zależnej od niego akcji.

## Przegląd {#overview}

Wybierz najmniejszy interfejs, który odpowiada potrzebom zestawu testów.

| Potrzeba | Właściciel |
| --- | --- |
| Asercje, fikstury, migawki i raporty z testów | Istniejący runner testów |
| Nazwane polecenie lub uporządkowane sprawdzenia | Zadanie w `.xec/config.yaml` |
| Opcje, plan odczytywalny maszynowo lub graf zależności | Polecenie projektu w `.xec/commands/` używające Ops |
| Wersje środowisk uruchomieniowych, kontenery usług i przechowywanie raportów | Dostawca CI |

## Testy jednostkowe automatyzacji {#unit-testing-automation}

### Podstawowy runner testów {#basic-test-runner}

[Przykład CI](./ci-cd-pipelines.md#simple-build-pipeline) definiuje `ci:unit` oraz nadrzędne zadanie `ci`. W projekcie z zainstalowanym opublikowanym CLI uruchom najpierw najmniejszy zestaw kończący się błędem, a następnie przećwicz pełną ścieżkę.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Jeśli pakiet definiuje już własne polecenie testów jednostkowych, skieruj zadanie na to polecenie. Konfigurację runnera testów oraz wybór plików trzymaj w jednym miejscu.

### Menedżer zestawów testów {#test-suite-manager}

W przypadku grafu zależności testuj obserwowalny rezultat niepowodzenia. Mając `@xec-sh/ops` w zależnościach deweloperskich projektu, zapisz poniższy kod jako `.xec/tests/gate.test.mjs`. Uruchamia on prawdziwy proces Node, który kończy się kodem 7, i sprawdza, że funkcja zależna nigdy nie zostanie uruchomiona.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Dodaj zadanie do istniejącego mapowania `tasks` w `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Test przechodzi, gdy wewnętrzny potok zawiedzie w oczekiwany sposób. Usuń `dependsOn` w tymczasowej kopii i upewnij się, że test wykrywa ten błąd. Przywróć go przed dodaniem `- task: test:automation` do kroków `ci`. W sprawdzeniach produkcyjnych przekazuj wynik nieudanego potoku do wywołującego. [API Pipeline](../../ops/pipeline.md) dokumentuje również anulowanie i obserwatorów.

## Testy integracyjne {#integration-testing}

### Testowanie API {#api-testing}

Uruchom jednorazową instancję na unikalnym porcie. Poczekaj na oczekiwaną tożsamość usługi i gotowość w ramach ustalonego terminu (deadline). Wykonaj publiczne żądanie, zweryfikuj odpowiedź i sprawdź każdy utrwalony efekt kolejnym żądaniem. Samo akceptowanie połączeń przez port dowodzi jedynie, że coś na nim nasłuchuje.

### Testowanie baz danych {#database-testing}

Przydziel każdemu workerowi własną bazę danych lub schemat. Uruchom prawdziwe migracje i przećwicz transakcję przez ten sam sterownik, którego używa aplikacja. W przypadku ponowionego zapisu sprawdź końcową liczbę wierszy oraz ich wartości. Brakującą bazę danych odnotuj jako niespełnione wymaganie, jeśli zadanie obiecuje pokrycie integracyjne.

## Testy End-to-End {#end-to-end-testing}

### Testowanie w przeglądarce za pomocą Playwright {#browser-testing-with-playwright}

Zbuduj projekt raz, sprawdź wygenerowane trasy i zaserwuj to samo wyjście do przeglądarki. Przetestuj bezpośredni adres URL, przeładowanie strony, nawigację po stronie klienta oraz fokus klawiatury. Uwzględnij sprawdzenie przed hydracją, jeśli produkt gwarantuje zawartość renderowaną po stronie serwera.

Zadanie `docs:build` w repozytorium Xec uruchamia Lumen i sprawdzenie tras. Następnie przepływ pracy strony internetowej uruchamia udokumentowane przykłady CLI oraz zestaw testów przeglądarkowych. Zadanie przeglądarkowe jawnie przygotowuje Chromium. Zachowaj ślad (trace) na wypadek awarii i przed udostępnieniem usuń z niego dane uwierzytelniające oraz dane osobowe.

### Testowanie mobilne {#mobile-testing}

Przetestuj mały ekran z obsługą dotyku i nawigacją z klawiatury. Uwzględnij otwarte menu, zmianę trasy oraz powrót do poprzedniej strony. Pokrycie na fizycznych urządzeniach śledź oddzielnie od emulacji w przeglądarce.

## Testy wydajnościowe {#performance-testing}

### Testy obciążeniowe {#load-testing}

Utrzymuj stały artefakt, maszynę, zbiór danych i profil żądań. Zmierz punkt odniesienia, rozgrzej usługę, a następnie uruchom to samo obciążenie na wersji kandydującej. Oddziel próbki na zimno od próbek na ciepło. Raportuj łącznie liczbę próbek, odsetek błędów, przepustowość i percentyle opóźnień.

### Testy wytrzymałościowe {#stress-testing}

Korzystaj z odizolowanego środowiska i określ warunek zatrzymania przed zwiększeniem współbieżności. Sprawdź, jak usługa odzyskuje sprawność po powrocie ruchu do normy. Rejestruj zużycie zasobów i niekompletne żądania, aby niższa przepustowość nie wyglądała jak poprawa opóźnień.

## Testy bezpieczeństwa {#security-testing}

### Skanowanie podatności {#vulnerability-scanning}

Uruchamiaj audyt zależności projektu względem zablokowanego grafu (pliku blokady). Powiąż raport z audytu ze skrótem pliku blokady. Niedostępne dane o podatnościach oznaczaj jako niepełne sprawdzenie. Test odmowy dostępu powinien weryfikować nie tylko odpowiedź, ale i to, że chroniony rekord pozostał niezmieniony.

## Zarządzanie danymi testowymi {#test-data-management}

### Generator danych testowych {#test-data-generator}

Przechowuj dane syntetyczne w fiksturach runnera. Przy każdym błędzie zapisuj ziarno (seed) oraz identyfikator workera. Jeśli test wymaga przesunięcia czasu, wstrzyknij zegar lub użyj mechanizmów sterowania czasem w runnerze. Do testów terminów (deadline) i anulowania używaj prawdziwych zegarów.

## Testowanie ciągłe {#continuous-testing}

### Testowanie w trybie watch {#watch-mode-testing}

Wystaw osobne zadanie lokalne dla polecenia w trybie watch runnera testów. CI wymaga skończonego wywołania z limitem czasu. Proces w trybie watch, który wypisał pozytywny wynik, nadal posiada zasoby, dopóki się nie zakończy.

### Analiza wpływu testów {#test-impact-analysis}

Użyj grafu zależności narzędzia przestrzeni roboczej dla dotkniętych pakietów. Uwzględnij pakiety zależne od zmienionych interfejsów publicznych. Zmiana pliku blokady, współdzielonej konfiguracji lub automatyzacji może wpłynąć na wiele pakietów, więc uruchom szerszy zestaw, gdy zbiór dotkniętych pakietów jest niepewny.

## Raportowanie testów {#test-reporting}

### Kompleksowy raport z testów {#comprehensive-test-reporter}

Szczegóły asercji przechowuj w raporcie runnera testów, a wynik potoku wykorzystaj do wyjaśnienia, które etapy zostały uruchomione.

| Pole | Interpretacja |
| --- | --- |
| `status` | Ogólny stan: `success`, `failed` lub `cancelled`. |
| `steps[].skipped` | Sprawdź warunek lub niespełnione wymaganie wstępne. Pominięcie nie stanowi dowodu przejścia testu. |
| `steps[].continued` | Krokowi zakończonemu błędem pozwolono kontynuować. Zweryfikuj go przed zaakceptowaniem wyniku. |
| `steps[].outputTruncated` | Zachowane wyjście jest niepełne. Zabezpiecz odpowiedni raport runnera. |

## Dobre praktyki {#best-practices}

### 1. Izolacja testów {#1-test-isolation}

Twórz zasoby na potrzeby pojedynczego uruchomienia i rejestruj czyszczenie natychmiast po ustaleniu własności. Zamykaj klientów przed zatrzymaniem ich usług. Zgłaszaj błędy czyszczenia równolegle z pierwotnym błędem testu.

### 2. Zarządzanie niestabilnymi testami {#2-flaky-test-management}

Zachowaj pierwszą awarię, jej ziarno oraz dokładne dane wejściowe. Ponawiaj sprawdzenie gotowości tylko do odczytu w ramach jego limitu czasu. W przypadku zapisu z utraconą odpowiedzią uzgodnij pierwotną operację przed wysłaniem kolejnego żądania.

### 3. Równoleglenie testów {#3-test-parallelization}

Budżetuj workery w poszczególnych warstwach. Dwa zadania CI uruchamiające po trzy zestawy z czterema workerami każde mogą używać 24 workerów. Ustawiaj limity tam, gdzie praca jest planowana, oraz mierz liczbę połączeń z bazą danych, pamięć i rywalizację o dysk.

## Rozwiązywanie problemów {#troubleshooting}

### Częste problemy {#common-issues}

| Objaw | Diagnostyka |
| --- | --- |
| Zależna akcja uruchomiła się po błędzie | Sprawdź nazwy w `dependsOn` oraz wszelkie ustawienia `continueOnError`. |
| Zadanie zawiesza się po przejściu testów | Sprawdź tryb watch, otwarte gniazda oraz hooki zamykające. |
| Funkcja z limitem czasu nadal działa | Przekaż `ctx.signal` do oczekiwanej operacji i poczekaj na posprzątanie. Kroki funkcyjne wymagają współpracy. |
| Testy w przeglądarce przechodzą na starym wyjściu | Sprawdź serwowany katalog oraz rewizję z kroku budowania. |

## Następne kroki {#next-steps}

- [Testowanie poleceń projektu](../../commands/custom/command-testing.md)
- [Integracja z GitHub Actions](../../recipes/integration/github-actions.md)
- [Przećwicz niepowodzenie wdrożenia](./deployment.md#simple-file-based-deployment)

## Podsumowanie {#summary}

Użyteczny raport z testów wskazuje niespełnioną asercję, pracę, która została pominięta, oraz zasoby wciąż wymagające posprzątania. Przećwicz tę ścieżkę raportowania, zanim zaufasz jej jako bramce przed wdrożeniem.
