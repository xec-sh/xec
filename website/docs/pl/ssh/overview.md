---
title: "Biblioteka SSH"
description: "Używaj @xec-sh/ssh do typowanych połączeń, kanałów, SFTP i przekierowań, niezależnie od wykonywania poleceń Xec."
slug: "/pl/docs/ssh/overview"
locale: "pl"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Biblioteka SSH {#ssh-library}

`@xec-sh/ssh` to warstwa połączeń i protokołu używana przez Xec Core. Używaj jej
podczas budowania terminala, menedżera plików, usługi transferu lub innej
aplikacji, która musi bezpośrednio zarządzać kanałami SSH. Do automatyzacji
poleceń używaj [celów SSH](../targets/ssh/overview.md): Core dodaje escapowanie
argumentów, katalogi robocze, zmienne środowiskowe, politykę `sudo` oraz
wspólne wyniki wykonania.

**Dostępność:** `@xec-sh/ssh` jest publikowany od wersji Xec 0.13.0. Przypnij tę
wersję lub nowszą podczas korzystania z tego przewodnika. Xec 0.12.0 nie zawiera
pakietu SSH.

## Zacznij od jednego połączenia {#start-with-one-connection}

Poniższy przykład używa agenta, którego gniazdo jest już skonfigurowane.
Najpierw zapisz niezależnie zweryfikowany klucz serwera w `~/.ssh/known_hosts`.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` przyjmuje pełny ciąg polecenia interpretowany przez zdalny serwer. Nie
escapuje dowolnego tekstu wstawionego do tego ciągu. Dla argumentów
dynamicznych preferuj tagowane szablony Core. Zwrócone wyjście zachowuje białe
znaki. Zdalne zakończenie niezerowe jest wynikiem; utrata potwierdzenia
zakończenia odrzuca obietnicę jawnym błędem nieznanego wyniku.

## Wybierz właściwe API {#choose-the-owning-api}

| Potrzeba | Publiczny punkt wejścia |
| --- | --- |
| Uruchamianie poleceń z cytowanymi argumentami i wspólnymi wynikami | `$` z `@xec-sh/core` |
| Zarządzanie połączeniem i jego kanałami | `SSHClient` z `@xec-sh/ssh` |
| Współdzielenie uwierzytelnionych połączeń z ograniczoną pojemnością | `SSHConnectionPool` |
| Sprawdzanie kluczy bez nawiązywania połączenia | `SSHKeyValidator` |
| Sprawdzanie lub utrzymywanie jawnego zaufania hosta | `KnownHostsVerifier` oraz `sshHostFingerprint` |
| Implementacja podpisywania kontrolowanego przez aplikację | `SSHAgent` |
| Orkiestracja wdrożeń i wznawialnych przepływów pracy | `@xec-sh/ops` |

Pakiet zarządza uwierzytelnianiem, zaufaniem hosta, multipleksowaniem, limitami
kanałów, SFTP, przekierowaniem oraz czyszczeniem transportu. Core korzysta z tej
implementacji zamiast utrzymywać drugą pulę czy opakowanie protokołu.
Wewnętrzne elementy protokołu nie mają publicznego eksportu z pakietu.

## Kontrakt środowiska uruchomieniowego {#runtime-contract}

Minimalna wersja Node.js to 20.19.0. Implementacja wykorzystuje ESM oraz
standardowe interfejsy `node:crypto`, `node:net`, `node:fs` i `node:stream`.
Nie zawiera dodatków C++, zależności NAN, kryptografii WASM ani kompilacji
podczas instalacji.

Bun i Deno korzystają ze swoich interfejsów zgodności z Node i wymagają
kwalifikacji interoperacyjności dla używanego wydania. Dostępność algorytmów
jest wykrywana na podstawie rzeczywistych możliwości środowiska uruchomieniowego,
a nie wnioskowana na podstawie numeru wersji. Brakująca funkcja usuwa dany
algorytm z negocjacji; nie wybiera słabszego zamiennika.

Jest to biblioteka kliencka. Nie udostępnia serwera SSH, nie odwzorowuje
interpretera plików konfiguracyjnych OpenSSH ani nie implementuje transportu SSH
w przeglądarce. Prywatne testy implementacji nie stanowią certyfikacji każdego
systemu operacyjnego ani serwera.

## Zobacz też {#see-also}

- [Połączenia i awarie](./connections.md)
- [Kanały i pliki](./channels-and-files.md)
- [Zaufanie i kryptografia](./security.md)
- [Porównanie i migracja z ssh2](./comparison.md)
