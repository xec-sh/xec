---
sidebar_position: 8
title: "Niezawodność i własność w SSH"
description: "Xec zarządza polityką połączeń, ograniczonymi operacjami i jednoznacznym raportowaniem błędów."
slug: "/pl/docs/targets/ssh/reliability"
locale: "pl"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Niezawodność i własność w SSH {#ssh-reliability-and-ownership}

Używaj `@xec-sh/core` do operacji zorientowanych na cele oraz `@xec-sh/ssh`, gdy aplikacja potrzebuje kanałów interaktywnych lub pełnego klienta SFTP. Publiczne typy, adaptery uwierzytelniania i cykle życia operacji należą do Xec. Aplikacje importują własnościowy pakiet SSH i jego kontrakty; jego prywatny protokół wywodzi się z ssh2. Nie jest wymagana systemowa binarka SSH ani osobne typy transportowe. Ta strona opisuje opublikowane API w wersji 0.13.0.

## Polecenia i niepewne wyniki {#commands-and-uncertain-outcomes}

Pomyślne polecenie wymaga kodu wyjścia lub sygnału oraz ukończonego dostarczenia kanału. Kanał, który zamyka się bez żadnego z tych elementów, kończy się błędem `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` i `recoverable: false`. To samo dotyczy utraty połączenia lub potwierdzenia po wysłaniu polecenia. Ani adapter, ani `.retry()` nie powtarza takiej operacji. Zapobiega to dwukrotnemu wykonaniu wdrożenia lub zmiany w bazie danych tylko dlatego, że zaginęła odpowiedź.

Nawiązanie połączenia może być ponawiane przed wysłaniem polecenia. Wyraźna odmowa otwarcia kanału może zostać ponowiona w ramach ograniczonego budżetu, ponieważ polecenie nie zostało uruchomione. Gdy wykonanie mogło już się rozpocząć, odzyskiwanie wymaga sprawdzenia jego efektów lub użycia identyfikatora operacji na poziomie aplikacji oraz trwałego potwierdzenia odbioru.

`SSHClient.exec` domyślnie ogranicza zatrzymywane wyjście do 10 MiB na strumień. Skonfiguruj `maxBuffer` albo użyj `collectStdout: false` / `collectStderr: false` z konsumentami strumieniowymi. Wyjście UTF-8 jest dekodowane po złożeniu pakietów; wejście `Buffer` zachowuje swoje bajty. `AbortSignal` anuluje zarówno pracę w kolejce, jak i już uruchomioną. Nie gwarantuje to jednak, że zdalny proces lub jego procesy potomne zostały zakończone.

## Zarządzane transfery plików {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Te same opcje żądania dotyczą `uploadFile`, `downloadFile` oraz `uploadDirectory`. `timeoutMs` ogranicza czas otwarcia podsystemu; `operationTimeoutMs` mierzy brak aktywności żądania. Postęp transferu odnawia termin bezczynności. Anulowanie lub zawieszone żądanie zamyka ten podsystem SFTP i rozstrzyga wszystkie jego oczekujące operacje bez zamykania niepowiązanych kanałów SSH. Strumienie respektują przeciwciśnienie (backpressure) konsumenta; otwarty bezczynny pisarz nie przekracza limitu czasu tylko dlatego, że wywołujący nie dostarczył jeszcze więcej danych.

Wartości domyślne to 15 sekund na otwarcie podsystemu, 30 sekund bez postępu żądania oraz 256 oczekujących żądań/strumieni na podsystem. Operacja plikowa utrzymuje wypożyczone połączenie z puli aż do posprzątania; eksmisja z puli bezczynnych połączeń nie może jej przerwać. Nieudana partia przestaje wysyłać nowe zadania i opróżnia zadania już wysłane przed zwolnieniem swojego podsystemu. Wysokopoziomowe transfery katalogów odrzucają przy niekompletnych transferach zamiast po cichu traktować częściową kopię jako sukces.

Przerwane zapisy zgłaszają nieznany wynik: bajty mogą już istnieć w miejscu docelowym. Transfery nie są atomowymi zastąpieniami, migawkami, wznawialnymi transakcjami ani automatyczną replikacją między serwerami. Zweryfikuj lub usuń częściowe pliki docelowe zgodnie z polityką aplikacji przed ponowieniem próby. Ukryte pliki i puste katalogi są uwzględniane; dowiązania symboliczne i pliki specjalne nie są kopiowane. Pobierane nazwy katalogów zawierające separatory ścieżek są odrzucane. Wywołujący nadal musi wybrać zaufaną lokalną ścieżkę docelową: te funkcje pomocnicze nie są piaskownicą systemu plików i nie chronią współbieżnie modyfikowanego katalogu lokalnego przed podmianą dowiązania symbolicznego.

## Połączenia i nasłuchiwacze zwrotni {#connections-and-reverse-listeners}

`connectionPool.maxConnections` ogranicza gotowe połączenia **oraz trwające uzgodnienia (handshakes)** (domyślnie 10). Polecenia, transfery i tunele lokalne uzyskują dzierżawę, zanim połączenie może zostać eksmitowane. Przy pełnym obłożeniu Xec może zastąpić bezczynne połączenie; jeśli wszystkie miejsca są zajęte, nowa operacja kończy się błędem `ENOBUFS`. Anuluj lub zakończ bieżące prace albo jawnie zwiększ limit. Wyłączenie ponownego użycia nadal śledzi połączenia, stosuje budżet i zamyka je po ostatniej operacji. `dispose()` jest operacją ostateczną i anuluje oczekujące uzgodnienia; utwórz nowy adapter dla nowego cyklu życia.

Diagnostyka puli zlicza połączenia z aktywnymi dzierżawami jako aktywne, a połączenia bez dzierżaw jako bezczynne. Pakiety podtrzymujące protokołu SSH sprawdzają żywotność bez uruchamiania poleceń na celu. Wygasłe bezczynne połączenia oraz ich stan blokowania dla danego celu są odzyskiwane; czyszczenie nie może odłączyć aktywnej kolejki blokad.

Tunel zwrotny (reverse tunnel) posiada **dedykowane połączenie**, używając tego samego celu, poświadczeń, weryfikacji hosta i budżetu połączeń co inne operacje. Izoluje to niepewne globalne żądania SSH od poleceń i transferów. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` oczekuje na port potwierdzony przez serwer. `timeoutMs` ogranicza czas oczekiwania na potwierdzenie alokacji po uwierzytelnieniu; `readyTimeout` połączenia ogranicza uwierzytelnianie. Anulowanie dotyczy nawiązania połączenia i alokacji, a nie już zwróconego tunelu; taki tunel zamknij jawnie.

`SSHClient.forwardIn(address, port, onConnection, request)` oraz `forwardInStreamLocal(path, onConnection, request)` używają tego samego domyślnego 15-sekundowego terminu potwierdzenia. Wyraźna odmowa serwera pozostawia niskopoziomowe połączenie zdatnym do ponownego użycia. Przekroczenie limitu czasu, rozłączenie lub anulowanie po wysłaniu zgłasza `SSH_OUTCOME_UNKNOWN` (mapowane przez Core na `EXECUTION_OUTCOME_UNKNOWN`) i unieważnia to połączenie, ponieważ nasłuchiwacz może już istnieć zdalnie, a globalne odpowiedzi SSH nie mają identyfikatorów żądań. Spóźniona odpowiedź nie może przywrócić nasłuchiwacza. Niskopoziomowi wywołujący współdzielący klienta muszą uwzględnić ten błąd całego połączenia; dla nasłuchiwaczy zwrotnych używaj dedykowanego klienta.

Pomyślne `close()` oczekuje na potwierdzenie odwiązania. Jeśli odwiązanie zostanie odrzucone lub przekroczy limit czasu, uchwyt pozostaje w posiadaniu i zamknięcie można ponowić. `closed` rozstrzyga się również wtedy, gdy transport zniknie; zwalnia to **własność lokalną**, nie stanowiąc dowodu natychmiastowego zdalnego posprzątania podczas partycji sieciowej. Nie powtarzaj bezkrytycznie alokacji o nieznanym wyniku.

## Klienci interaktywni i zaawansowani {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

Klient zapewnia powłokę, exec, podsystem, przekierowania TCP i gniazd Uniksa, przekierowanie zwrotne, strumienie/uchwyty/metadane/rozszerzenia SFTP, uwierzytelnianie keyboard-interactive, przypięcia kluczy hostów oraz własnych agentów. Zaimportuj `SSHAgent`, aby zaimplementować podpisującego wspieranego sprzętowo lub kontrolowanego przez aplikację; Xec dostosuje go do swojego transportu. `connection` udostępnia wyłącznie zdarzenia cyklu życia. Zastąp bezpośrednie wywołania transportu metodami `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, metodami przekierowań lub poleceń. Zwolnij istniejącego klienta przed połączeniem go z innym hostem. Bezpośrednie wywołania `SSHAdapter.tunnel` oraz `reverseTunnel` wymagają jawnego argumentu celu; użyj `$.ssh(target).tunnel(...)` dla automatycznego powiązania celu. Wcześniejsze wykonanie polecenia nie wybiera już miejsca docelowego przekierowania.

Użyj `stat`, aby odróżnić brakujący plik od błędu połączenia. Zgodnościowe wywołanie zwrotne `exists` dostarcza również opcjonalny błąd jako drugi argument. Sama ujemna wartość logiczna nie dowodzi, że plik nie istnieje.

## Jeden kontrakt połączenia {#one-connection-contract}

`$.ssh(...)`, cele `SSHAdapter` oraz `SSHClient.connect(...)` współdzielą strukturę `SSHConnectionConfig` z Xec. Gniazda agenta i zwykłe obiekty `SSHAgent`, procedury obsługi keyboard-interactive, jawne odciski palców hostów, algorytmy oraz anulowanie uzgadniania nie wymagają importów biblioteki transportowej. Ustawienia domyślne adaptera zapewniają wspólną politykę; zdefiniowane opcje celu ją nadpisują.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Tożsamości w puli obejmują efektywną politykę połączenia, w tym tożsamość agenta/wywołania zwrotnego oraz ograniczenia algorytmów. Pliki kluczy są odczytywane przed pozyskaniem połączenia, więc zrotowane bajty klucza nie mogą wypożyczyć poprzedniego połączenia. Dostarczone gniazda pozostają wyłączne. Anulowane wypożyczenie nie może przejąć istniejącego uwierzytelnionego gniazda. Przekroczenia limitu czasu poleceń anulują swój kanał; powtarzające się błędy wycofują połączenie po zakończeniu pracy pozostałych użytkowników. Bieżące zaufanie do hosta jest ponownie weryfikowane przed każdym ponownym użyciem; unieważnienie agenta lub organu certyfikacji nie zatrzymuje wstecznie aktywnych operacji. Zamykaj takie sesje zgodnie z polityką aplikacji.

## Własnościowy transport i artefakty wydania {#transport-patches-and-release-artifacts}

Protokół oraz niskopoziomowy cykl życia należą do @xec-sh/ssh. Core deleguje do tego pakietu; łaty zależności wyłącznie w katalogu głównym, pakowanie transportu w paczkę i specjalne kopie przed spakowaniem zostały usunięte. Zobacz [porównanie](../../ssh/comparison.md), aby poznać pochodzenie kodu źródłowego, konkretne poprawki oraz celowe zmiany zgodności.

Bramka wydania SSH instaluje dokładnie te archiwa Core i SSH, które zostały zaakceptowane do publikacji, i sprawdza ich publiczne API, ścisłe deklaracje oraz zachowanie wrogo nastawionego partnera. W roboczej kopii deweloperskiej to samo polecenie może jednokrotnie spakować istniejące kompilacje. Przygotowanie wydania dostarcza już spakowane pliki; akceptacja ich nie przebudowuje ani nie pakuje ponownie. Syntetyczne testy sieciowe korzystają z pętli zwrotnej oraz zewnętrznych terminów, bez Dockera ani działających poświadczeń aplikacyjnych.

## Weryfikacja i ograniczenia {#verification-and-limits}

Natywne testy protokołu sprawdzają kryptografię, klucze, ramkowanie agenta, zmianę kluczy sesji (rekeying), limity kredytów kanałów oraz potwierdzenia SFTP. Testy cyklu życia obejmują brakujące wywołania zwrotne, anulowanie, utracone odpowiedzi, ograniczone kolejki oraz ścieżki systemu plików. Zestawy testów interoperacyjności z OpenSSH stanowią osobny pakiet; niedostępność wymaganego elementu testowego jest błędem konfiguracji, a nie zaliczonym testem.

Są to testy ukierunkowane na konkretne scenariusze, a nie twierdzenie, że wyeliminowano wszystkie możliwe błędy protokołu. Publikacja oraz aktywacja we flocie mają odrębne granice dowodów i autoryzacji.

## Zobacz także {#see-also}

- [Biblioteka SSH](../../ssh/overview.md)
- [Zaufanie i kryptografia](../../ssh/security.md)
- [Porównanie z ssh2](../../ssh/comparison.md)
