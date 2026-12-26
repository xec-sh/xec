---
sidebar_position: 4
sidebar_label: "Kiedy używać Xec"
title: "Kiedy używać Xec"
description: "Wybór między wykonywaniem poleceń, skryptami, zadaniami projektu i orkiestracją operacyjną"
slug: "/pl/docs/introduction/when-to-use"
locale: "pl"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Kiedy używać Xec {#when-to-use-xec}

Wybierz Xec, gdy polecenia operacyjne potrzebują wielokrotnego użytku i przejrzystego do inspekcji interfejsu: dla lokalnych narzędzi deweloperskich, diagnostyki zdalnej, kontroli kontenerów, dostarczania wydań lub połączenia tych zastosowań. Zacznij od najmniejszej warstwy, która odpowiada Twoim potrzebom.

## Wybierz punkt wejścia {#choose-your-entry-point}

| Potrzeba | Zacznij tutaj | Granica |
| --- | --- | --- |
| Jednorazowa obserwacja zdalna | [`xec on` / `xec in`](../commands/overview.md) | Cel i polecenie muszą już mieć sens w danym kontekście. |
| Parsowanie wyjścia i podejmowanie decyzji | [Skrypt TypeScript](./quick-start.md) | Waliduj dane wejściowe i jawnie zarządzaj sprzątaniem. |
| Wykonywanie poleceń wewnątrz usługi lub narzędzia | [`@xec-sh/core`](../core/execution-engine/overview.md) | Nie wymaga globalnych obiektów CLI ani konfiguracji zadań. |
| Nazywanie powtarzalnych akcji projektu | [Zadania YAML](../configuration/tasks/overview.md) | Proste wykonywanie, bez trwałego harmonogramowania ani automatycznego wycofywania. |
| Udostępnianie ludziom i agentom ustrukturyzowanych opcji/pomocy | [Dynamiczne polecenia](../commands/custom/creating-commands.md) | Kod polecenia odpowiada za politykę i walidację. |
| Koordynacja zależności lub uruchomień macierzowych | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Przejrzyj kontrakt wybranego API dotyczący pamięci podręcznej, anulowania i ponowień. |
| Publikacja już zaakceptowanych artefaktów npm | [Przepływ wydania](../ops/release.md) | Przygotowanie, akceptacja i publikacja pozostają rozdzielone. |
| Budowa interfejsu terminalowego | [Kit](../kit/index.md) | Interfejs użytkownika towarzyszy temu samemu bazowemu API operacji. |

## Lokalna automatyzacja projektu {#development-tooling}

Używaj przypiętego w projekcie CLI, aby zapewnić każdemu programiście i systemowi CI te same polecenia. Zadania mogą nazywać kompilację lub sprawdzenie; TypeScript może obsługiwać ścieżki, parsować JSON lub łączyć wyniki. Nie potrzebujesz zdalnej infrastruktury, aby z tego korzystać.

Jeśli Turbo już zarządza grafem pakietów i pamięcią podręczną, pozostaw to w jego gestii. Zadanie Xec może wywołać Turbo; dodanie alternatywnego harmonogramu zależności pakietów wprowadziłoby konkurencyjne źródła prawdy.

## Zdalna diagnostyka i utrzymanie {#system-administration}

Stosuj jawne cele, konta o najniższych niezbędnych uprawnieniach oraz ograniczoną współbieżność. Inspekcja tylko do odczytu jest użytecznym pierwszym przepływem pracy przed dodaniem operacji modyfikujących stan.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Powyższy kod zakłada obecność Node oraz narzędzia POSIX `df` na tym hoście. Wybór SSH zmienia lokalizację wykonania; nie udostępnia tam lokalnych ścieżek ani programów.

## Kontenery i środowiska testowe {#container-management}

Core jest przydatny, gdy test jest właścicielem efemerycznego kontenera lub musi wykonać polecenie w już istniejącym. Użyj przewodnika [Testowanie](../guides/automation/testing.md) dla jednorazowych środowisk testowych (fixtures), tam gdzie pasują jego funkcje pomocnicze. Rozróżniaj system plików kontenera od systemu plików hosta i nie myl poleceń aplikacji z zarządzaniem demonem Dockera.

Wdrożenie działającej aplikacji nadal wymaga właściciela cyklu życia, kryteriów gotowości oraz polityki odzyskiwania. Pomyślne `docker exec` to tylko jedna obserwacja.

## CI, wydania i przepływy pracy agentów {#cicd-pipelines}

Udostępniaj to samo polecenie projektu ludziom, CI oraz agentom. Utrzymuj walidację i weryfikację stanu w samej operacji, z ustrukturyzowanymi danymi wejściowymi oraz wynikami możliwymi do inspekcji. Agent nie powinien odtwarzać niepublikowanej sekwencji poleceń powłoki, aby przeprowadzić zwykłe wydanie.

Przepływ produkcyjny powinien odróżniać przygotowanie od aktywacji, identyfikować dokładne artefakty, zachowywać dane do wycofania (rollback) i uzgadniać niepewne efekty zdalne przed ponowieniem. Gwarancje te wynikają z implementacji przepływu pracy, a nie z opakowania dowolnych poleceń w zadanie o nazwie `deploy`.

## Kiedy potrzebny jest inny właściciel {#when-not-to-use-xec}

- **Docelowy stan infrastruktury:** użyj systemu aprowizacji/konfiguracji; w razie potrzeby orkiestruj jego publiczny interfejs z poziomu Xec.
- **Długotrwały nadzór nad aplikacją:** użyj Omnitron lub menedżera usług platformy w celu obsługi polityki restartów oraz trwałego zarządzania cyklem życia.
- **Trwałe zadania rozproszone:** użyj harmonogramu, który zapisuje i odzyskuje zadania po awarii procesu lub maszyny. Pole YAML `schedule:` nie zapewnia tego w wersji 0.12.0.
- **Obliczenia czasu rzeczywistego lub intensywne obliczenia w procesie:** utrzymuj zadania wrażliwe na opóźnienia lub przetwarzające duże ilości danych w odpowiednim dla nich środowisku uruchomieniowym. Xec może je koordynować na granicy procesów.
- **Trywialne jednorazowe polecenie powłoki:** może nie wymagać żadnych dodatkowych narzędzi.

Te granice nie wykluczają Xec z lokalnych skryptów ani z backendu aplikacji. Importowanie Core jest niezależne od wyboru frameworka UI czy nadzorcy procesów.

## Wydajność i bezpieczeństwo {#performance-considerations}

Mierz osobno czas uruchamiania, nawiązywania połączenia, wykonywania polecenia i sprzątania. Używaj ponownie połączeń w ramach ich właściciela, ograniczaj współbieżność i unikaj powtarzania kompilacji, których zaakceptowane dane wejściowe i wyjściowe nie uległy zmianie. Nie istnieje jedna uniwersalna wartość opóźnienia czy zużycia pamięci ważna dla każdego hosta i celu.

Zabezpieczanie znaków specjalnych w szablonach znakowych (tagged-template escaping) chroni konstrukcję argumentów, a nie autoryzację. Traktuj moduły poleceń projektu oraz tekst powłoki w YAML jak kod. Trzymaj poświadczenia z dala od argumentów i diagnostyki, weryfikuj klucze hostów SSH oraz ograniczaj konto docelowe. Nie używaj wykonywania skryptów ani opcji `--dry-run` jako piaskownicy bezpieczeństwa.

## Zobacz także {#see-also}

- [Projektowanie przepływu pracy projektu](../guides/automation/workflow-design.md).
- [Podstawowe pojęcia](./core-concepts.md).
- [Porównanie z innymi narzędziami](./comparison.md).
- [Możliwości zadań i opublikowane ograniczenia](../configuration/tasks/overview.md).
