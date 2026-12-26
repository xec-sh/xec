---
title: "Zaufanie i kryptografia SSH"
description: "Poznaj uwierzytelnianie hosta, natywne algorytmy, ograniczone dekodowanie kluczy oraz granice lokalnego czyszczenia."
slug: "/pl/docs/ssh/security"
locale: "pl"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Zaufanie i kryptografia SSH {#ssh-trust-and-cryptography}

Szyfrowanie SSH uwierzytelnia serwer tylko wtedy, gdy jego klucz jest sprawdzany względem
zaufanego źródła. Klient domyślnie stosuje ścisłą weryfikację hosta; połączenie z
nieznanym serwerem kończy się błędem.

Ta strona opisuje opublikowaną implementację 0.13.0. Stanowi ona kontrakt techniczny
oraz przewodnik do przeglądu, a nie deklarację niezależnej certyfikacji bezpieczeństwa.

## Zaufanie hosta {#host-trust}

| Polityka | Zachowanie |
| --- | --- |
| `strict`, domyślna | Wymaga istniejącego pasującego zaufanego klucza |
| `accept-new` | Zapisuje wcześniej nieznany klucz; odrzuca klucz zmieniony lub unieważniony |
| `off` | Jawnie wyłącza uwierzytelnianie hosta |
| `expectedHostFingerprint` | Wymaga niezależnie zweryfikowanego przypięcia (pin) SHA256 |
| `hostVerifier` | Deleguje decyzję do jawnego weryfikatora zwracającego boolean/Promise |

Przypięcia i niestandardowego weryfikatora nie można łączyć. Każdy z nich zastępuje
decyzję `known_hosts` dla tego połączenia; nie sprawdza dodatkowo tego pliku
pod kątem unieważnienia. Niestandardowy weryfikator musi zwrócić dokładnie `true`, aby zaakceptować klucz. Traktuj `accept-new` jako zaufanie
przy pierwszym użyciu, a nie niezależną weryfikację. Ani pomyślne połączenie, ani
`SSHClient.probeHostKey` nie dowodzi autentyczności zaobserwowanego odcisku palca.
Polityka `off` jest odpowiednia wyłącznie dla celowo nieuwierzytelnianego, jednorazowego środowiska testowego.

Domyślnym plikiem zaufania jest `~/.ssh/known_hosts`; ustaw `knownHostsPath`, aby użyć pliku
należącego do aplikacji. Rozpoznawane są zwykłe i haszowane wpisy hostów OpenSSH, wzorce nazw hostów,
negacja oraz wpisy `@revoked`. Unieważnienie ma pierwszeństwo przed pasującym
wpisem zezwalającym. Nazwy hostów DNS są porównywane bez rozróżniania wielkości liter.
Certyfikaty hostów oraz `@cert-authority` nie są domyślnie uznawane za zaufane.

Każda weryfikacja odczytuje bieżący plik. Pula ponownie waliduje połączenie
przed wydaniem nowej dzierżawy. Zmiana zaufania nie kończy zdalnie istniejących
operacji; aplikacja musi zdecydować, jak wycofać już aktywne sesje.

### Zapisy przy pierwszym użyciu {#first-use-writes}

Proces zapisujący w trybie `accept-new` przejmuje blokadę `<knownHostsPath>.xec-lock`, ponownie odczytuje plik zaufania,
dopisuje swoją decyzję i synchronizuje plik. Inni weryfikatorzy odrzucają zaufanie,
dopóki ta aktualizacja jest aktywna lub nierozstrzygnięta. Utracony wynik zapisu, synchronizacji lub zamknięcia
utrzymuje blokadę i zgłasza `EHOSTKEYSTORE`; żadna heurystyka TTL ani PID jej nie przejmuje.

Zachowaj nierozstrzygnięty plik i blokadę jako materiał dowodowy. Bezpieczną ścieżką odzyskiwania jest
przygotowanie osobnego pliku zaufania z niezależnie zweryfikowanymi kluczami, a następnie jawne
wskazanie go przez `knownHostsPath`. Ponowne użycie oryginalnego pliku wymaga ustalenia,
że proces zapisujący zakończył pracę, oraz uzgodnienia niepewnego wpisu przed zwolnieniem
tej konkretnej blokady. Biblioteka nie udostępnia API do automatycznego odblokowania ani uzgadniania. Inne oprogramowanie zapisujące
do tego samego pliku musi być koordynowane osobno; blokada Xec nie stanowi transakcji
obejmującej cały system plików.

## Klucze i podpisywanie {#keys-and-signing}

Klucze prywatne są dekodowane, a nie akceptowane dlatego, że ich tekst przypomina PEM.
Parsowanie asymetrycznych kluczy PEM, podpisywanie i weryfikacja wykorzystują natywną kryptografię `KeyObject`.
Dane wejściowe kluczy publicznych akceptują niezaszyfrowany format PEM, kontenery kluczy prywatnych OpenSSH,
wiersze kluczy publicznych OpenSSH oraz binarne bloby kluczy publicznych SSH; dowolne dane DER nie są
obsługiwanym formatem klucza. Kontenery OpenSSH mają ograniczone długości pól oraz jeden klucz prywatny;
ich części publiczna i prywatna muszą być zgodne.

Zaszyfrowany format PKCS8 oraz przestarzały zaszyfrowany PEM są odrzucane przed natywnym parsowaniem klucza:
ich osadzona praca KDF nie jest ograniczana przez API środowiska uruchomieniowego. Użyj zaszyfrowanego
kontenera OpenSSH mieszczącego się w poniższych limitach albo agenta SSH odpowiadającego za odblokowanie kluczy.
PEM akceptuje jedną pasującą kopertę klucza publicznego/prywatnego i nigdy nie przekazuje
hasła do natywnego parsowania. Zmiana etykiety zaszyfrowanych danych nie
włącza natywnego deszyfrowania. Ta sama polityka dotyczy walidacji, plików kluczy oraz
uwierzytelniania, w tym niestandardowych procedur obsługi uwierzytelniania.

Obsługiwane klucze to Ed25519, RSA o długości 2048–8192 bitów oraz ECDSA P-256/P-384/P-521.
Dane wejściowe klucza są ograniczone do 1 MiB. Zaszyfrowane kontenery OpenSSH dodatkowo ograniczają
hasła, sól oraz rundy bcrypt: odpowiednio 1024 bajty, 16–64 bajty oraz maksymalnie 64 rundy.
Klucze wykraczające poza te limity kończą się jawnym błędem. Wyprowadzanie klucza bcrypt OpenSSH
korzysta z własnej, przypisanej implementacji z natywnym SHA512 oraz
opublikowanymi wektorami testowymi: natywna kryptografia środowiska uruchomieniowego nie udostępnia tego prymitywu kontenera.
Nie jest ładowany żaden zewnętrzny pakiet kryptograficzny ani implementacja SHA w JavaScript.

Podpisywanie i weryfikacja ECDSA wykorzystują natywne podpisy IEEE-P1363. Metody
`sign`/`verify` sparsowanego klucza używają stałej szerokości `r || s`: 64, 96 lub 132 bajtów dla
P-256, P-384 lub P-521. Protokół jednokrotnie konwertuje to do/z kanonicznych liczb całkowitych SSH.
Odpowiedzi agenta używają zadeklarowanego formatu sieciowego SSH; klient nie
zgaduje formatu na podstawie pierwszego bajtu podpisu.

Gniazda agenta oraz typowany kontrakt `SSHAgent` obsługują zewnętrzne podpisywanie.
Wbudowany klient gniazda ogranicza ramki do 1 MiB, liczbę tożsamości do 256, a każde żądanie
gniazda do dziesięciu sekund; zwrócony algorytm podpisu musi odpowiadać żądaniu.
`SSHAgent` jest interfejsem wywołań zwrotnych implementowanym przez aplikację, a nie publicznym
konstruktorem. Niestandardowe podmioty podpisujące same zarządzają swoimi wywołaniami zwrotnymi i żądaną polityką skrótów;
przekierowanie agenta wymaga dodatkowo ich opcjonalnej implementacji `getStream`. Mostki Pageant/Cygwin oraz parsowanie PuTTY PPK nie stanowią
części tego klienta. Sprawdzenie trybu POSIX w systemie Windows nie może dowieść bezpieczeństwa ACL;
`checkKeyFilePermissions` raportuje to ograniczenie.

## Negocjacja {#negotiation}

| Warstwa | Polityka |
| --- | --- |
| Wymiana kluczy | Curve25519-SHA256; ECDH P-256/P-384/P-521; stałe grupy DH group14-SHA256/group16-SHA512, gdy są dostępne |
| Podpisy hosta | Ed25519, ECDSA oraz RSA-SHA256/SHA512 |
| Szyfrowanie pakietów | AES-128-GCM oraz AES-256-GCM |
| Opcjonalne szyfrowanie pakietów | OpenSSH ChaCha20-Poly1305 wyłącznie po natywnym sprawdzeniu możliwości i teście znanej odpowiedzi |
| Kompresja | `none` |

Klient nie oferuje podpisów SHA1, DSA, CBC, RC4, negocjowanego AES-CTR ani
kompresji zlib. AES-CTR może być nadal używany do dekodowania zaszyfrowanego kontenera klucza;
nie jest oferowany jako szyfr transportowy. Haszowane wpisy OpenSSH `known_hosts` używają
określonego formatu HMAC-SHA1 do lokalnego wyszukiwania nazwy hosta, a nie jako podpisu sieciowego.

OpenSSH ChaCha20-Poly1305 ma inne reguły ramkowania i wartości nonce niż IETF
ChaCha20-Poly1305. Implementacja wymaga natywnego surowego ChaCha20 oraz Poly1305;
nie zastępuje ich interfejsem IETF AEAD API ani kryptografią zapasową w JavaScript.
Dostępność zależy zatem od środowiska uruchomieniowego. Powszechną ścieżką pozostaje AES-GCM.

Pakiety są uwierzytelniane przed dostarczeniem. Liczniki są rezerwowane, zanim wywołania zwrotne
mogą spowodować zagnieżdżone zapisy. Okna odbioru, rozmiary pakietów kanału i kolejki ponownego uzgadniania kluczy (rekey)
są ograniczone. Klient wykonuje ponowne uzgadnianie kluczy oparte na czasie życia i przerywa
niepotwierdzony rekey po upływie jego terminu.

## Zakres gwarancji {#scope-of-the-guarantees}

Szyfrowanie nie czyni zdalnego wyjścia godnym zaufania ani nie uprawnia do użycia go jako
polecenia, ścieżki lub decyzji wdrożeniowej. Egzekwuj autoryzację w aplikacji konsumującej.
Potwierdzenia SFTP nie zapewniają transakcji wieloplikowej.
Utrata transportu nie dowodzi, że polecenie lub zapis zostały wycofane.

Testy regresyjne natywnego protokołu oraz testy z niezależnymi partnerami sprawdzają obsługiwane
ścieżki. Nie dowodzą one bezpieczeństwa każdego partnera, dostawcy FIPS, systemu operacyjnego ani złośliwych
danych wejściowych. [Porównanie](./comparison.md) oddziela odziedziczoną funkcjonalność,
nowe polityki, usuniętą kompatybilność oraz konkretne testy regresyjne.

## Zobacz także {#see-also}

- [Połączenia i błędy](./connections.md)
- [Porównanie z ssh2](./comparison.md)
- [Kryptografia Node.js](https://nodejs.org/api/crypto.html)
- [Rozszerzenia protokołu OpenSSH](https://www.openssh.com/specs.html)
