---
sidebar_position: 6
title: "Bezpieczna obsługa haseł sudo"
description: "Jak adapter SSH dostarcza hasła sudo oraz rzeczywiste właściwości bezpieczeństwa każdej metody"
slug: "/pl/docs/targets/ssh/sudo-security"
locale: "pl"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Bezpieczna obsługa haseł sudo {#secure-sudo-password-handling}

## Przegląd {#overview}

Ustawienie `sudo` dla polecenia SSH opakowuje *całe* polecenie w `sudo` (lub `sudo -u <user>`) — nie wpisuj `sudo` samodzielnie w ciągu polecenia ani nie przekazuj polecenia jako osobnego argumentu do `$.ssh()`: cel jest jedynym argumentem przyjmowanym przez `$.ssh()`, a polecenie pochodzi z otagowanego szablonu.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` można ustawić wyłącznie przy początkowym wywołaniu `$.ssh({...})` (forma obiektowa) — nie ma metody łańcuchowej `.sudo(...)`, którą można by dodać później w sposób podobny do `.env()` czy `.timeout()`, a skrótowa forma tekstowa (`$.ssh('user@host')`) nie ma miejsca na jego przekazanie.

## Metody przekazywania hasła {#password-methods}

`sudo.passwordMethod` wybiera sposób, w jaki hasło dociera do `sudo` na zdalnym hoście. Rzeczywiste zachowanie, zweryfikowane w `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (zalecane) {#secure-recommended}

Zapisuje jednorazowy skrypt askpass do `/tmp/.xec-askpass-<random>` na **zdalnym** hoście przez heredoc, ustawia uprawnienia `chmod 700`, uruchamia polecenie przez `SUDO_ASKPASS=<path> sudo -A`, a następnie usuwa skrypt i zachowuje rzeczywisty kod wyjścia polecenia — wszystko w jednej rundzie komunikacji. Hasło nigdy nie pojawia się w wynikach `ps` ani na liście procesów zdalnego hosta.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (domyślne po podaniu hasła) {#stdin-default-when-a-password-is-set}

Przekazuje hasło potokiem do `sudo -S` za pomocą `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Adapter loguje ostrzeżenie `console.warn` zalecające zamiast tego użycie `'secure'`. Hasło jest osadzone w zdalnym poleceniu powłoki. Do dostarczania hasła preferuj `secure`.

### `'echo'` {#echo}

W obecnej implementacji wykonuje dokładnie tę samą ścieżkę `printf ... | sudo -S` co `'stdin'` — nie ma między nimi żadnej różnicy w zachowaniu. Istnieje wyłącznie jako akceptowana wartość dla zachowania wstecznej kompatybilności; preferuj `'stdin'` lub, jeszcze lepiej, `'secure'`.

### `'askpass'` {#askpass}

Wykorzystuje ten sam prywatny, losowy skrypt askpass i ścieżkę czyszczenia co `'secure'`.

### Brak ustawionego `password` {#no-password-set}

Jeśli `sudo.enabled` ma wartość `true`, ale nie podano `password`, polecenie uruchamia się jako zwykłe `sudo sh -c '<command>'` bez żadnego dostarczania hasła. Powiedzie się to tylko wtedy, gdy konto ma na docelowym hoście uprawnienia `NOPASSWD` dla sudo, ponieważ w kanale wykonania SSH nie ma interaktywnego terminala, na którym `sudo` mogłoby wyświetlić monit.

## Uruchamianie jako określony użytkownik {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

tworzy `sudo -u postgres sh -c '<command>'`. Nazwa użytkownika jest walidowana za pomocą wyrażenia `[A-Za-z0-9._][A-Za-z0-9._-]*` (maksymalnie 32 znaki), zanim trafi do zdalnego wiersza poleceń — wartość taka jak `root; rm -rf /` jest od razu odrzucana, zamiast zostać ujęta w cudzysłów i po cichu zawieść.

## Ustawianie wartości domyślnej dla każdego polecenia {#setting-a-default-for-every-command}

Aby uniknąć powtarzania `sudo` przy każdym wywołaniu, skonfiguruj je raz na adapterze zamiast dla pojedynczego polecenia:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Na tym poziomie konfiguracji adaptera pole nazywa się `method` (a nie `passwordMethod`) i dodatkowo akceptuje `'secure-askpass'` jako alias dla `'secure'` — oba korzystają z tej samej ścieżki kodu opisanej powyżej. Typ per polecenie `sudo.passwordMethod` udostępnia wyłącznie `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) jest ogólnym kontenerem poświadczeń działającym w pamięci: szyfruje podane wartości algorytmem AES-256-GCM, potrafi zapisać *lokalny* skrypt askpass oraz zeruje swoje bufory podczas wywołania `dispose()`. **Nie** jest to mechanizm budujący zdalny skrypt askpass dla opisanej powyżej metody `'secure'` SSH sudo — tamta metoda tworzy swój skrypt bezpośrednio na zdalnym hoście przez heredoc powłoki. Pole `sudo.secureHandler` przyjmuje instancję `SecurePasswordHandler` dla zgodności w przód, jednak przekazanie jej obecnie nie ma żadnego wpływu na zachowanie SSH sudo.

Jego rzeczywiste, działające API:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Dostępne są również: statyczna metoda `SecurePasswordHandler.maskPassword(command, password)` do oczyszczania ciągu znaków z hasła przed jego zalogowaniem oraz statyczne metody pomocnicze `generatePassword(length?)` i `validatePassword(password)`. Nie ma metod `getPassword(service)`, `promptPassword()` ani integracji z pękiem kluczy — klasa nie odczytuje danych z interaktywnej sesji ani nie wyświetla monitów.

## Kwestie bezpieczeństwa {#security-considerations}

1. Ekspozycja na liście procesów: `'stdin'`/`'echo'` na krótko ujawniają hasło każdemu, kto może odczytać zdalną tablicę procesów podczas działania potoku; `'secure'` tego nie robi.
2. Historia powłoki: żadna z tych metod nie zapisuje hasła w pliku historii zdalnej powłoki, ponieważ jest ono przekazywane potokiem lub odczytywane ze skryptu, a nie wpisywane jako argument polecenia.
3. Czyszczenie: `'secure'` usuwa swój tymczasowy skrypt bezwarunkowo, także wtedy, gdy opakowane polecenie zakończy się niepowodzeniem.
4. W w pełni zautomatyzowanych scenariuszach preferuj klucze SSH wraz z wpisami `NOPASSWD` w `sudoers` zamiast przekazywania hasła sudo.

## Rozwiązywanie problemów {#troubleshooting}

- **„sudo: no askpass program specified”** — sprawdź, czy zdalne konto może utworzyć i wykonać swój prywatny tymczasowy skrypt askpass.
- **Polecenie wydaje się kończyć sukcesem, ale nic nie robi** — upewnij się, że samo polecenie nie zaczyna się od `sudo`; opakowanie polecenia już poprzedzonego `sudo` uruchamia `sudo sh -c 'sudo …'`, co zazwyczaj nadal działa, lecz nie jest zamierzone i podwaja ścieżkę monitu o hasło.
- **Działa interaktywnie przez `ssh`, ale zawodzi przez Xec** — polecenia sudo działają tutaj w nieinteraktywnym kanale wykonania; wszystko, co polega na TTY (interaktywny monit o hasło, wymagające go polityki `sudo`), potrzebuje `passwordMethod: 'secure'` lub wpisu `NOPASSWD`, a nie zwykłego hasła.

## Zobacz także {#see-also}

- [Przegląd SSH](./overview.md) - pole `sudo` w kontekście
- [Uwierzytelnianie](./authentication.md) - poświadczenia na poziomie połączenia (oddzielna kwestia od hasła sudo)
- [Konfiguracja połączenia](./connection-config.md) - konfiguracja w skali adaptera poprzez `configure()`
