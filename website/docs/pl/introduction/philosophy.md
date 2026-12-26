---
sidebar_position: 3
sidebar_label: "Filozofia"
title: "Filozofia i zasady projektowania"
description: "Zdecyduj, co należy do testu, zadania lub polecenia oraz jak obsługiwać błędy wykonania."
slug: "/pl/docs/introduction/philosophy"
locale: "pl"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Filozofia i zasady projektowania {#philosophy--design-principles}

Sklep akceptuje darmowe próbki, ale odrzuca ułamkowe grosze. Gdzie powinna znajdować się taka reguła? Umieść ją w teście katalogu. Nadaj testowi stabilną nazwę za pomocą zadania Xec. Programiści oraz CI mogą teraz uruchamiać `xec run check` bez ponownego implementowania tej reguły.

## Główna filozofia {#core-philosophy}

### Napisz raz, wykonaj wszędzie {#write-once-execute-anywhere}

Xec zapewnia wspólne API wykonywania dla poleceń lokalnych, SSH, Dockera oraz Kubernetesa. To jednak cel wykonania decyduje, jakie programy, pliki i uprawnienia są dostępne. Aby odtworzyć wynik, dostarcz te same dane wejściowe i narzędzia do każdego środowiska docelowego.

## Zasady projektowania {#design-principles}

### 1. Zacznij od małych kroków {#1-simplicity-without-sacrifice}

Nazwane zadanie z pojedynczym `command` wystarczy, aby uruchomić test. Wprowadź TypeScript wtedy, gdy kolejna akcja zależy od wyniku.

### 2. Oddziel dane od poleceń {#2-safety-by-default}

Używaj tablicy argumentów dla wartości takich jak nazwy plików. Sprawdzaj, które pliki wywołujący może wybrać, zanim przekażesz je do programu.

### 3. Łącz istniejące narzędzia {#3-composability}

Pozwól runnerowi testów raportować asercje, a narzędziu budowania ustalać kolejność pakietów. Xec koordynuje operacje przekraczające te granice.

### 4. Zapewnij powtarzalność uruchomień {#4-predictable-behavior}

Zatwierdzaj w repozytorium zadanie, test i plik blokady (`lockfile`) razem. Dokumentuj katalog roboczy oraz wymagane środowisko uruchomieniowe.

### 5. Wyraźnie wskazuj kolejny krok {#5-developer-ergonomics}

Wskaż nazwę niespełnionej reguły oraz element, którego dotyczy. Komunikat „Invalid price for mug” od razu mówi osobie edytującej katalog, gdzie szukać problemu.

### 6. Dodawaj możliwości w miarę potrzeb {#6-progressive-enhancement}

Dodaj parametr zadania, gdy sklep zyska drugi katalog. Dodaj [własne polecenie](../commands/custom/creating-commands.md), gdy wywołujący potrzebują własnych flag oraz dokumentacji pomocy.

### 7. Zatrzymuj wykonanie przy wymaganych błędach {#7-fail-fast-fail-clearly}

Nieudana weryfikacja katalogu musi zablokować publikację. Opcjonalny raport może mieć inną politykę. Uczyń ten wybór widocznym w miejscu wywołania.

### 8. Sprzątaj własne zasoby {#8-resource-management}

Rejestruj sprzątanie w chwili pozyskania zasobu. Zamknij silnik, którego jesteś właścicielem, po rozstrzygnięciu wszystkich jego poleceń. Współdzielony silnik pozostaw jego właścicielowi.

### 9. Wykorzystuj publiczny interfejs {#9-extensibility}

Użyj [Kit](../kit/index.md) do selektora terminalowego oraz [Ops](../ops/pipeline.md) do kroków zależnych. Wybory specyficzne dla projektu utrzymuj w samym projekcie.

### 10. Mierz przed dodaniem współbieżności {#10-performance-consciousness}

Zmierz czas trwania poszczególnych testów. Uruchamiaj niezależne sprawdzenia równolegle tylko wtedy, gdy dysponują wystarczającą pamięcią i oddzielnymi ścieżkami wyjściowymi.

## Sposób działania Xec {#the-xec-way}

### Wybierz plik wykonywalny {#think-in-commands-not-apis}

[Pierwsza automatyzacja](../guides/automation/first-automation.md) wykorzystuje zadanie. Gdy istniejąca aplikacja Node potrzebuje uruchomić ten sam test, może wywołać Core bezpośrednio. Ten samodzielny przykład uruchamia się z katalogu głównego projektu z zainstalowanym pakietem `@xec-sh/core`.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Składaj operacje krok po kroku {#compose-dont-complicate}

Przykład wykorzystuje bieżący plik wykonywalny Node oraz ten sam plik testowy. Reguła biznesowa ma jedną implementację.

### Poznaj ustawienia domyślne {#trust-the-defaults}

Niezerowy kod wyjścia domyślnie odrzuca polecenie. Pozwól temu odrzuceniu propagować dalej wszędzie tam, gdzie wywołujący wymaga sukcesu.

### Jawnie obsługuj oczekiwane kody wyjścia {#handle-errors-explicitly}

Jeśli narzędzie dokumentuje niezerowy status jako oczekiwany rezultat, użyj `.nothrow()` i zbadaj wynik. Pozostałe awarie obsługuj osobno. Zobacz [obsługę błędów](../core/execution-engine/features/error-handling.md).

### Weryfikuj typy i zachowanie {#leverage-type-safety}

TypeScript potrafi zweryfikować opcje przekazywane do Core. Uruchom polecenie przeciwko znanemu błędowi, aby przetestować zbudowaną wokół niego politykę obsługi.

## Częste błędy {#anti-patterns-to-avoid}

### Przypisywanie tego samego zadania dwóm narzędziom {#dont-fight-the-abstraction}

Jeśli CI powiela polecenia z zadania, lokalna poprawka może zostawić CI w tyle. Niech CI wywołuje bezpośrednio to zadanie.

### Gubienie informacji o błędzie {#dont-ignore-errors}

Blok `catch`, który jedynie loguje błąd i kończy funkcję, może dopuścić do kontynuacji wydania po nieudanym sprawdzeniu. Zachowuj błąd podczas dodawania kontekstu.

### Zbyt wczesne sprzątanie {#dont-assume-synchronous-behavior}

Odrzucona obietnica może pozostawić inne zadania wciąż działające w tle. Zaczekaj na rozstrzygnięcie wszystkich procesów zapisujących przed usunięciem ich przestrzeni roboczej.

### Zaufanie dowolnym danym wejściowym {#dont-bypass-security-features}

Program może potraktować nazwę pliku zaczynającą się od `-` jako opcję, nawet gdy nie jest uruchamiana powłoka. Waliduj dane wejściowe i używaj znacznika końca opcji tam, gdzie plik wykonywalny go obsługuje.

## Podsumowanie {#conclusion}

Zacznij od [działającego sprawdzenia](../guides/automation/first-automation.md). Skorzystaj z [przewodnika projektowania przepływów pracy](../guides/automation/workflow-design.md), aby zdecydować, kiedy dodać nowy cel, graf budowania lub krok wdrożenia.
