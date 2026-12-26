---
title: "Bezpieczeństwo i prywatność"
description: "Odpowiedzialność Xec za wykonywanie poleceń, dane, zależności oraz obsługę awarii."
slug: "/pl/docs/introduction/security-and-privacy"
locale: "pl"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Bezpieczeństwo i prywatność {#security-and-privacy}

Xec został zaprojektowany dla inżynierów i agentów obsługujących systemy, w których błędny cel, wyciek danych uwierzytelniających lub niejednoznaczne ponowienie próby mogą mieć realne konsekwencje. Bezpieczeństwo i prywatność stanowią część jego kontraktu wykonania, architektury pakietów oraz procesu wydawniczego.

Xec odpowiada za własny kod, dystrybuowane artefakty i zachowanie. Obejmuje to wybierane przez niego docelowe adresy sieciowe, ładowany kod, zapisywane lub emitowane dane, wykonywane uprawnienia oraz zgłaszane rezultaty. Wywołanie zewnętrznego programu nie usprawiedliwia utraty jego wyniku ani zniekształcenia jego skutków.

## Kontrola nad wykonaniem i danymi {#control-over-execution-and-data}

| Granica | Odpowiedzialność Xec |
| --- | --- |
| Cele | Wykonywanie na wybranym adapterze i celu; nigdy nie zastępuj zdalnej awarii wykonaniem lokalnym. |
| Tożsamość hosta | Domyślna weryfikacja hostów SSH oraz sygnalizowanie zmienionych lub nieznanych tożsamości. |
| Ładowanie modułów | Utrzymywanie lokalnego rozwiązywania lokalnie. Xec 0.13.0 weryfikuje zdalne grafy zależności przed wykonaniem i zachowuje niezmienne przypięcia zaufania przy współbieżnym zapisie. |
| Operacje sieciowe | Jawne określanie zdalnych celów, źródeł modułów, rejestrów i miejsc docelowych wydań w wywoływanej operacji. |
| Dane uwierzytelniające | Oddzielenie redakcji diagnostycznej od ładunków aplikacji; zachowanie dokładnego ładunku tam, gdzie obiecuje to API. |
| Wyniki | Rozróżnianie ukończonych wyników od utraconych potwierdzeń, nieudanego czyszczenia oraz nieznanych skutków zdalnych. |
| Wydania | Publikowanie zaakceptowanych bajtów archiwum; wznowienie publikacji nie może ich ponownie budować. |

Kod źródłowy nie zawiera obsługiwanego przez Xec kolektora telemetrii ani automatycznej usługi raportowania użycia. Zdarzenia silnika są punktami podpięcia dostępnymi dla aplikacji: subskrybenci, skrypty, wtyczki oraz wywoływane narzędzia mogą przesyłać dane i działają z uprawnieniami wywołującego. Strona dokumentacji oraz własne polecenia użytkownika mają odrębne granice wdrożenia i danych.

## Zależności są częścią produktu {#dependencies-are-part-of-the-product}

Docelową architekturą jest **brak zewnętrznych zależności uruchomieniowych npm w dystrybuowanych pakietach Xec**. Przeniesienie zależności do paczki (bundle) nie spełnia tego celu. Narzędzia deweloperskie i kwalifikacyjne są śledzone osobno; nie wolno pomijać ich w przeglądzie łańcucha dostaw wydania.

Ten cel nie jest jeszcze w pełni zrealizowany. Rozwijany kod źródłowy nadal deklaruje zewnętrzne pakiety uruchomieniowe:

| Właściciel | Pozostałe zewnętrzne pakiety uruchomieniowe |
| --- | --- |
| Loader | Transformacja TypeScript/JavaScript |
| Ops | Parsowanie środowiska, narzędzia systemu plików, globbing, YAML, wersje semantyczne i walidacja schematów |
| CLI | Parsowanie poleceń, narzędzia systemu plików, globbing, YAML i walidacja schematów |

Kit oraz SSH nie mają już żadnych zewnętrznych zależności uruchomieniowych. Kit posiada własne kontrolki terminalowe; SSH używa natywnej kryptografii i własnego ograniczonego dekodowania kluczy OpenSSH. Core zależy od własnego pakietu SSH. Testing również deklaruje zależność rówieśniczą (peer) dla swojego uruchamiacza testów; nie jest to komponent produkcyjny. Wykazy pakietów oraz graf zależności przygotowanego archiwum są rozstrzygające. Powyższa tabela opisuje obszary prac, a nie wyjątek ani twierdzenie, że usuwanie zależności zostało już zakończone.

Tam, gdzie zapewniają one wymagany kontrakt, należy korzystać z prymitywów środowiska uruchomieniowego. Tam, gdzie konieczna jest własna implementacja, należy zachować pochodzenie kodu źródłowego i licencje, zawęzić jej zakres oraz zakwalifikować jej granice awarii. Samo skopiowanie lub zmiana nazwy biblioteki nie buduje jakości własnościowej. Formaty kryptograficzne muszą pozostać interoperacyjne i nie mogą uzyskiwać słabszych algorytmów rezerwowych.

## Gwarancje dla agenta i operatora {#agent-and-operator-guarantees}

Polecenie wygenerowane przez agenta jest niezaufanymi danymi wejściowymi, dopóki aplikacja nie autoryzuje operacji. Typowana wartość, udane logowanie SSH czy instrukcja z repozytorium nie nadają dodatkowych uprawnień. Ograniczaj cel, argumenty, artefakty oraz dane uwierzytelniające przed wysłaniem operacji.

Upływ limitu czasu lub rozłączone gniazdo nie dowodzi, że zdalny zapis został cofnięty. Xec musi zachować tę niepewność. W wydaniu 0.13.0 metoda `.nothrow()` pozwala na inspekcję rzeczywistego wyniku ukończonego polecenia; nie fabrykuje kodu wyjścia dla błędów transportu ani własności. Uzgodnij niepewne skutki przed podjęciem decyzji, czy ponowienie próby jest bezpieczne.

Skrypty i wtyczki Xec wykonują się z uprawnieniami procesu hosta. Nie stanowią one granicy izolacji dla wrogiego kodu. Wdrożenia wymagające odseparowania muszą zapewnić konto, kontener lub politykę systemu operacyjnego o zamierzonym zakresie uprawnień.

## Dowody i ograniczenia {#evidence-and-limits}

Egzekwowalna gwarancja określa swój zakres, ustawienie domyślne, zachowanie w razie błędu oraz test. Dla SSH obejmuje to testy wrogiego węzła (hostile-peer), zmiany zaufania, ograniczone parsowanie, anulowanie oraz kontrole dokładnie zainstalowanej pary archiwów Core/SSH. Publikowane twierdzenia muszą opisywać zakwalifikowane wydanie, a nie niedokończoną zmianę w kodzie źródłowym.

Środowisko uruchomieniowe, system operacyjny oraz programy wybrane przez operatora znajdują się poza implementacją Xec. Ich wymagane możliwości stanowią jawne warunki wstępne. W ramach własnych granic Xec pozostaje odpowiedzialny za walidację tych możliwości oraz raportowanie błędów bez ich ukrywania.

## Zobacz także {#see-also}

- [Praktyki bezpieczeństwa i obsługa danych uwierzytelniających](../guides/advanced/security.md)
- [Zaufanie i kryptografia SSH](../ssh/security.md)
- [Porównanie SSH z ssh2](../ssh/comparison.md)
- [Integralność modułów zdalnych](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Zweryfikowane wydania](../ops/release.md)
