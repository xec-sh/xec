---
title: "Porównanie z ssh2"
description: "Oparte na dowodach porównanie @xec-sh/ssh i ssh2 1.17.0, obejmujące poprawki bezpieczeństwa, zmiany API i zamierzone ograniczenia."
slug: "/pl/docs/ssh/comparison"
locale: "pl"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Porównanie z ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` wywodzi swoją prywatną implementację warstwy transmisji z biblioteki [ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0). Łączy to dziedzictwo protokołu z mechanizmami połączeń, zaufania, strumieniowania i własności utrzymywanymi wcześniej wewnątrz Xec Core. Klient wysokopoziomowy zachowuje również przypisanie licencji MIT za swoje [pochodzenie z node-ssh](https://github.com/steelbrain/node-ssh).

Poniższe porównanie dotyczy tego przypiętego wydania źródłowego oraz rozwijanego kodu źródłowego Xec 0.13.0. Nie twierdzi ono, że projekt źródłowy jest porzucony, że każdy późniejszy commit w projekcie źródłowym ma te same błędy ani że Xec jest zamiennikiem typu drop-in. Plik [PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json) rejestruje źródło i przejrzaną historię łatek; noty projektu źródłowego pozostają w pakiecie.

## Różnice architektoniczne {#architectural-differences}

| Obszar | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Zakres | Klient, serwer i agenci pomocniczy | Połączenia klienta, kanały, SFTP, pulowanie i przekierowania |
| Publiczne API | API transportu oparte na zdarzeniach/wywołaniach zwrotnych; zewnętrzne deklaracje TypeScript | ESM, własne kontrakty TypeScript, operacje na Promise i typowane strumienie |
| Zaufanie do hosta | Wywołujący dostarcza politykę weryfikacji | Domyślnie ścisłe `known_hosts`; jawny pin lub własny weryfikator |
| Połączenia | Wywołujący zarządza ponownym użyciem i wycofaniem | Dzierżawy (leases), rezerwacje pojemności, aktualne zaufanie i tożsamość klucza |
| Efekty zdalne | Aplikacja interpretuje zdarzenia transportu | Jawne nieznane wyniki; brak automatycznego ponawiania poleceń |
| Dystrybucja kryptografii | Opcjonalne powiązania natywne i ścieżki JavaScript | Kryptografia środowiska uruchomieniowego; własna derywacja kluczy OpenSSH; brak addonu ani kompilacji przy instalacji |
| Algorytmy | Zawiera algorytmy zgodności i kompresję | Wąska polityka sprawdzana pod kątem możliwości; zobacz [negocjację](./security.md#negotiation) |
| Integracja | Konsumenci budują własną warstwę własności | Core deleguje mechanikę SSH do tego samego samodzielnego pakietu |

Projekt źródłowy już zapewnia prawdziwe multipleksowanie SSH, PTY, SFTP, przekierowania oraz kontrolę przepływu (backpressure). Możliwości te są odziedziczone i zaadaptowane, a nie wymyślone w tym forku. Zmiana dotyczy ich własności, wspieranej polityki, publicznego kontraktu oraz kwalifikacji. Zobacz dokumentację źródłową [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) oraz [implementację kryptograficzną](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Konkretne poprawki i testy {#concrete-fixes-and-checks}

Następujące przypadki mają konkretne wyrocznie regresyjne. Zgłoszenie w projekcie źródłowym stanowi kontekst; zaliczony test musi faktycznie sprawdzić implementację kandydata.

| Granica | Rozwiązywana awaria | Wymagane zachowanie |
| --- | --- | --- |
| Otwieranie kanału | Zerowy rozmiar pakietu może blokować postęp wysyłania ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Odrzucaj nieprawidłowe parametry kanału partnera |
| Kredyt odbioru | Nadmiarowe dane mogą sprowadzić okno poniżej zera ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Odrzucaj nadmiarowe bajty przed dostarczeniem; zachowuj prawidłowy kredyt |
| Kredyt wysyłania | Korekta okna może przepełnić zakres protokołu | Odrzucaj przepełnienie; nie zawyżaj dostępnego kredytu |
| Zaparkowane zapisy | Zamknięcie kanału może pozostawić zakolejkowany zapis nierozwiązany ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Rozliczaj własne zapisy przy końcowym zamknięciu |
| Szyfrowanie pakietów | Zagnieżdżone zapisy mogą ponownie użyć mutowalnego stanu nonce ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Rezerwuj stan nonce/licznika przed wywołaniami zwrotnymi |
| Zamknięcie SFTP | Zamknięcie zainicjowane przez serwer może nie otrzymać potwierdzenia ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Odpowiadaj raz i rozliczaj oczekujące operacje |
| Strumienie SFTP | Oczekujące OPEN/CLOSE i anulowanie mogą pozostawiać uchwyty nierozwiązane | Zachowuj potwierdzenie i własność czyszczenia |
| Zaufanie do hosta | Buforowane decyzje, unieważnione wpisy i wyścigi przy pierwszym użyciu | Respektuj bieżące unieważnienia; serializuj i potwierdzaj zapisy przy pierwszym użyciu |
| Wzorce hostów | Nawracające wyrażenia regularne mogą zmonopolizować CPU | Ograniczone dopasowywanie symboli wieloznacznych |
| Dekodowanie kluczy | Tekst w formacie przypominającym PEM może zostać wzięty za prawidłowy klucz | Dekoduj i waliduj faktyczny materiał klucza |
| Podpisywanie przez agenta | Zbyt duże ramki lub niezgodne zwrócone algorytmy | Ograniczaj dane wejściowe i waliduj kontrakt podpisu |
| Wysyłanie poleceń | Utracone potwierdzenie zakończenia może zostać uznane za bezpieczną porażkę | Zgłaszaj nieznany wynik i zabraniaj ślepego ponawiania |

Nie wszystkie wiersze to błędy projektu źródłowego. Zaufanie do hosta, dzierżawy połączeń, dostęp do plików kluczy oraz klasyfikacja wyników poprawiają lub konsolidują również dawny wrapper Xec. Rozróżnienie to ma znaczenie przy ocenie zarówno pochodzenia, jak i wpływu zmian.

## Zamierzone zmiany kompatybilności {#intentional-compatibility-changes}

Pakiet nie udostępnia publicznych klas `Server`, `HTTPAgent`, `HTTPSAgent`, mostka Pageant ani mostka Cygwin. Nie zachowuje starych gałęzi zgodności ze starszym Node, formatu PuTTY PPK, podpisów SHA1, DSA, CBC/RC4 ani kompresji. Nie istnieje publiczna ścieżka importu do silnika transmisji.

Część prywatnych plików protokołu z projektu źródłowego pozostaje napisana w JavaScript; publiczne deklaracje API są utrzymywane w TypeScript. Pakiet nie jest opisywany jako pełne przepisanie na TypeScript. Nie ma żadnych zewnętrznych zależności uruchomieniowych npm. Natywne podpisy IEEE-P1363 eliminują zależność ASN.1; wąska, przypisana implementacja bcrypt OpenSSH wykorzystuje natywne SHA512 zamiast TweetNaCl. Odziedziczony kod źródłowy pozostaje udokumentowany w plikach licencji i pochodzenia.

Serwer wymagający usuniętego algorytmu nie przejdzie negocjacji. Napraw politykę tego serwera lub wybierz innego jawnie zatwierdzonego klienta; nie ma cichego przełączania wstecz dla zgodności.

## Migracja aplikacji {#migrating-an-application}

| Dotychczasowe użycie | Aktualne API |
| --- | --- |
| `new ssh2.Client()` i wywołanie zwrotne `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` z `@xec-sh/core/ssh` | `SSHClient` z `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| Niskopoziomowe łączenie `cwd` lub argv | `$.ssh(target).cd(path)` z Core oraz tagowane szablony |
| Surowy uchwyt transportu | Typowane metody kanałów/podsystemów/przekierowań |
| Mapa połączeń na poziomie aplikacji | `SSHConnectionPool` oraz jawne dzierżawy |
| Łatka pnpm tylko w katalogu głównym | Własny kod źródłowy i zwykłe publikowane archiwum SSH |
| Wywnioskowany sukces po rozłączeniu | Sprawdź wynik, uzgodnij stan zdalny, a następnie zdecyduj |

Własne weryfikatory hostów otrzymują surowe bajty klucza i zwracają wartość logiczną lub `Promise`. Wybór funkcji skrótu oraz przeciążenia z wywołaniami zwrotnymi transportu zostały usunięte. Nie przenoś `hostVerifier: () => true` dla wygody: skonfiguruj znane hosty lub niezależnie zweryfikowany pin.

Bez porównywalnych pomiarów nie twierdzi się o wyższej przepustowości ani szybszym uruchamianiu. Mniejsza liczba warstw własności i brak kompilacji natywnej podczas instalacji to zmiany strukturalne; faktyczne opóźnienie zależy od środowiska uruchomieniowego, serwera i obciążenia.

## Granice weryfikacji {#verification-boundaries}

Kod źródłowy zawiera natywne testy kryptografii/kluczy/agenta/protokołu, niezależną fiksturę serwera ssh2, testy regresyjne połączeń i anulowania oraz bramkę pakowanego konsumenta (`packed-consumer`). Ta ostatnia musi zainstalować dokładnie te archiwa Core i SSH, które są wydawane, zamiast przepakowywać niezweryfikowany wariant.

Testy interoperacyjności środowisk uruchomieniowych oraz testy na źródłach nie zastępują CI dla systemów Linux/Windows ani akceptacji zainstalowanego artefaktu. Pomyślna bramka wydania kwalifikuje dokładnie te bajty i scenariusze, a nie każdego możliwego partnera czy flotę produkcyjną.

## Zobacz także {#see-also}

- [Biblioteka SSH](./overview.md)
- [Zaufanie i kryptografia](./security.md)
- [Kanały i pliki](./channels-and-files.md)
- [Zweryfikowane wydania](../ops/release.md)
