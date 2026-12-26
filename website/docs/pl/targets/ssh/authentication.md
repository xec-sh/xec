---
sidebar_position: 2
title: "Uwierzytelnianie SSH"
description: "Konfiguruj klucze, agenty, hasła i ścisłe zaufanie hosta poprzez wspólny kontrakt połączenia SSH w Xec."
slug: "/pl/docs/targets/ssh/authentication"
locale: "pl"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Uwierzytelnianie SSH {#ssh-authentication}

## Przegląd {#overview}

Opublikowane API Xec 0.13.0 używa jednego obiektu `SSHConnectionConfig` z `@xec-sh/ssh`.
Core akceptuje tę politykę połączenia w `$.ssh(...)`. Uwierzytelnianie może korzystać
z zawartości klucza prywatnego lub jego ścieżki, hasła, agenta albo funkcji obsługi
keyboard-interactive. Uwierzytelnianie hosta jest osobnym wymaganiem i domyślnie używa ścisłej
weryfikacji known-host.

## Uwierzytelnianie kluczem prywatnym {#private-key-authentication}

`privateKey` zawiera sam klucz, natomiast `privateKeyPath` wskazuje plik. Podaj jedno
z tych pól, nie oba naraz. API systemu plików nie rozwijają `~`; zbuduj bezwzględną
ścieżkę względem katalogu domowego:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Kontenery OpenSSH oraz niezaszyfrowane klucze PEM używają tego samego dekodera do walidacji
i uwierzytelniania. Zaszyfrowane formaty PEM/PKCS8 są odrzucane przed natywnym parsowaniem; użyj
zamiast tego ograniczonego zaszyfrowanego klucza OpenSSH lub agenta SSH. Obsługiwane algorytmy oraz limity rozmiaru i pracy są udokumentowane w
[zaufaniu i kryptografii](../../ssh/security.md#keys-and-signing). Klucze PuTTY PPK oraz
starsze klucze DSA są odrzucane.

### Walidacja klucza przed użyciem {#validating-a-key-before-use}

Użyj pakietu SSH, gdy formularz ustawień lub narzędzie provisioningu potrzebuje sprawdzenia
przed nawiązaniem połączenia. Walidacja nie uwierzytelnia hosta ani nie autoryzuje użycia
klucza.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` i `validatePublicKey` są asynchroniczne i dekodują rzeczywisty
materiał klucza. `validateSSHOptions` sprawdza dane wejściowe połączenia oraz obecność
jawnej metody uwierzytelniania. Uwierzytelnianie parsuje klucz raz; pula
nie parsuje go ponownie osobno przed przekazaniem do warstwy transportu.

Sprawdzanie uprawnień jest niezależne od walidacji kryptograficznej. Sprawdzenia POSIX
odrzucają dostęp grupy i innych użytkowników oraz wymagają zwykłego pliku czytelnego dla właściciela. Ochrona
ACL w systemie Windows wymaga sprawdzenia odpowiedniego dla platformy i jest zgłaszana jako nieobsługiwana
przez pomocnika POSIX.

## Uwierzytelnianie hasłem {#password-authentication}

Wymagaj poświadczenia przed skonstruowaniem celu i trzymaj je poza
argumentami poleceń oraz diagnostyką:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Dla agenta podaj ścieżkę jego gniazda lub typowaną implementację `SSHAgent`.
Przekazywanie agenta daje stronie zdalnej dostęp do jego możliwości podpisywania;
włączaj `agentForward` tylko dla zamierzonego celu. `authHandler` steruje
jawną sekwencją uwierzytelniania; `tryKeyboard` i `onKeyboardInteractive`
obsługują interaktywne wyzwania.

## Weryfikacja klucza hosta {#host-key-verification}

| Konfiguracja | Działanie |
| --- | --- |
| `hostKeyChecking: 'strict'` | Domyślnie: odrzucaj nieznany, zmieniony lub unieważniony klucz |
| `hostKeyChecking: 'accept-new'` | Jawnie zapisz nieznany klucz; odrzucaj zmiany i unieważnienia |
| `hostKeyChecking: 'off'` | Jawnie wyłącz uwierzytelnianie hosta |
| `expectedHostFingerprint` | Wymagaj niezależnie zweryfikowanego odcisku SHA256 |
| `hostVerifier` | Zastosuj dostarczoną przez aplikację funkcję weryfikującą surowy klucz (boolean/Promise) |

Ustaw `knownHostsPath` dla jawnego pliku zaufania; w przeciwnym razie klient używa
`~/.ssh/known_hosts`. Nie łącz przypięcia odcisku z własnym weryfikatorem. Przestarzała
opcja `hostHash` jest odrzucana. Ograniczenia algorytmów są obsługiwane, ale nie mogą
włączyć algorytmów, których nie obsługuje środowisko uruchomieniowe lub polityka pakietu.

Odrzucenie uwierzytelniania lub klucza hosta nie jest ponawiane automatycznie. Świeży
klucz zaobserwowany przez `probeHostKey` pozostaje niezaufany aż do niezależnej
weryfikacji. Zachowanie zapisu przy pierwszym użyciu i unieważniania opisano w
[zaufaniu hostów](../../ssh/security.md#host-trust).

## Dobre praktyki bezpieczeństwa {#security-best-practices}

Zapewnij zaufanie hostów przed połączeniami produkcyjnymi. Przechowuj klucze prywatne i
hasła w odpowiednim dostawcy poświadczeń. Preferuj agenta lub klucz o
minimalnych wymaganych uprawnieniach. Unikaj przekazywania agenta, gdy operacja
zdalna może użyć dedykowanego poświadczenia.

Rotacja kluczy zmienia tożsamość uwierzytelniania puli. Zaufanie hosta jest sprawdzane ponownie
zanim buforowane połączenie zostanie ponownie wypożyczone, ale aktywne sesje nie są zdalnie
unieważniane przez edycję pliku. Wycofuj te sesje zgodnie z polityką
autoryzacji aplikacji.

Logowanie SSH i sudo to osobne granice: dostarczanie poświadczeń sudo opisano
w [bezpieczeństwie sudo](./sudo-security.md).

## Powiązana dokumentacja {#related-documentation}

- [Biblioteka SSH](../../ssh/overview.md)
- [Konfiguracja połączenia](./connection-config.md)
- [Interaktywne powłoki i przypięcia hostów](./interactive-shell.md)
- [Zaufanie i kryptografia](../../ssh/security.md)
