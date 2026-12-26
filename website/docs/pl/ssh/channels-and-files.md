---
title: "Kanały i pliki"
description: "Korzystaj z typowanych terminali PTY, strumieni SFTP i przekazywania portów z jawną własnością i ograniczonym czyszczeniem zasobów."
slug: "/pl/docs/ssh/channels-and-files"
locale: "pl"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Kanały i pliki {#channels-and-files}

Polecenia, interaktywne terminale, transfery plików oraz przekazywanie ruchu współdzielą jedną implementację
połączenia SSH. Utrzymuj czas życia zasobu wewnątrz wywołania zwrotnego, które jest jego
właścicielem, albo jawnie zwalniaj zwrócony uchwyt.

## Kanały interaktywne {#interactive-channels}

`withShell` jest właścicielem PTY przez czas życia wywołania zwrotnego. Poczekaj na zamknięcie
zdalnego kanału przed powrotem. Limit czasu żądania ogranicza samo otwarcie; aplikacja
osobno ogranicza korzystanie ze zwróconego kanału:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Użyj `requestShell`, gdy inny właściciel potrzebuje kanału poza pojedynczym wywołaniem zwrotnym.
Kanał to typowany strumień dupleksowy z operacjami stdout, stderr, resize oraz signal.
Wysłanie sygnału zgłasza żądanie zdalnej akcji; nie dowodzi jego dostarczenia ani
zakończenia procesu. Dołącz nasłuchiwacze błędów i zamknięcia przed zapisem. Sygnał żądania przerywa
otwieranie; po przekazaniu kanału jego właściciel musi obsłużyć dalszy cykl życia. W
przykładzie ten sam sygnał ogranicza czas oczekiwania na zamknięcie, a `withShell` niszczy
kanał po rozstrzygnięciu wywołania zwrotnego.

Kompletny przykład połączenia aplikacji terminalowej z przypiętym kluczem znajdziesz w sekcji
[interaktywne SSH](../targets/ssh/interactive-shell.md).

## Strumienie SFTP {#sftp-streams}

Używaj kompozycji strumieni Node, aby błędy odczytu, błędy zapisu oraz przeciwciśnienie (backpressure) trafiały
do tego samego właściciela:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

Ostateczny termin (deadline) ogranicza czas całkowity; limit bezczynności SFTP ogranicza zawieszone
żądania. Zwykłe przeciwciśnienie ze strony odbiorcy nie liczy się jako zawieszenie sieci.
Przerwane pobieranie może pozostawić niepełny plik lokalny. W przypadku publikacji zapisz
plik tymczasowy należący do aplikacji, zweryfikuj go, a następnie wykonaj
docelową operację zatwierdzenia przewidzianą przez aplikację.

`requestSFTP` udostępnia typowany interfejs oparty na wywołaniach zwrotnych i strumieniach, gdy własność w obrębie wywołania zwrotnego
jest niewygodna. Wywołujący musi zakończyć lub zniszczyć ten podsystem. Zamknięcie sesji
rozstrzyga oczekujące operacje; spóźnione wywołania zwrotne nie mogą wskrzesić własności.

Dla małych plików `sftp.readFile(path, options, callback)` zbiera domyślnie do 64 MiB.
Opcja `maxBytes` akceptuje liczby całkowite od 0 do 1 GiB i jest sprawdzana
przed otwarciem pliku; przekroczenie limitu przerywa odczyt błędem i zamyka posiadany
uchwyt. Limit dotyczy otrzymanych bajtów, a nie rozmiaru pliku deklarowanego przez serwer.
Dla większych plików używaj strumieni. Liczba workerów transferu i rozmiary porcji są ograniczone;
nieudana operacja na uchwycie nie jest po cichu ponawiana względem ścieżki.

## Transfery wygodne {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Zarówno `putFile`, jak i `getFile` przyjmują **ścieżkę lokalną jako pierwszą**. Aby kontrolować
termin wykonania pojedynczego transferu lub limity dopuszczania SFTP, wywołaj metodę wewnątrz
`withSFTP` i przekaż ten podsystem jako trzeci argument. Czwarty argument
zawiera opcje transferu, a nie opcje cyklu życia podsystemu. Transfery nie
zapewniają transakcji wdrożeniowych, weryfikacji zawartości ani wycofywania zmian. Pomyślne
potwierdzenie zapisu nie gwarantuje trwałości zapisu w zdalnym systemie plików.
Gdy serwer i aplikacja tego wymagają, użyj obsługiwanego rozszerzenia SFTP fsync
i sprawdź jego rzeczywisty wynik.

Metody transferu katalogów zachowują puste katalogi, nie podążają za dowiązaniami symbolicznymi
ani plikami specjalnymi i odrzucają niebezpieczne nazwy zdalnych wpisów przed łączeniem ścieżek.
Przechodzenie drzewa ma domyślny limit głębokości 64 oraz 10 000 wpisów, wliczając również wpisy
odfiltrowane; możesz zmienić te wartości w opcjach katalogu. Pobieranie przygotowuje każdy
plik prywatnie przed zastąpieniem, odrzuca istniejące dowiązania symboliczne w miejscu docelowym oraz
sprawdza obserwowane tożsamości katalogów. Miejsce docelowe musi pozostawać na wyłącznej własności
wywołującego podczas operacji. Przenośne API systemów plików nie chronią w pełni
przed dowolną współbieżną podmianą katalogu nadrzędnego przez inny lokalny proces zapisujący;
cały katalog nie stanowi transakcji atomowej.
`mkdir` korzysta z SFTP; nie konstruuje w razie problemu awaryjnego polecenia powłoki.

## Przekazywanie połączeń {#forwarding}

| API | Własność |
| --- | --- |
| `forwardOut` | Wychodzący kanał TCP, którego właścicielem jest wywołujący |
| `forwardOutStreamLocal` | Wychodzący kanał gniazda Unix |
| `forwardIn` / `forwardInStreamLocal` | Potwierdzony zdalny nasłuchiwacz z metodą `dispose()` oraz właściwością `closed` |
| `SSHConnectionPool.tunnel` | Lokalny nasłuchiwacz i dzierżawa jego połączenia |
| `SSHConnectionPool.reverseTunnel` | Dedykowane połączenie i własność zdalnego nasłuchiwacza |

Obie metody StreamLocal wymagają partnera zgodnego z OpenSSH. Przy domyślnym
sprawdzaniu dostawcy partner musi ogłaszać wersję OpenSSH 5 lub nowszą. Partner musi także
obsługiwać przekazywanie gniazd Unix i zezwalać na nie w konfiguracji serwera.

Do automatyzacji poleceń preferuj [powiązane z celem API tunelowania z pakietu Core](../targets/ssh/tunneling.md).
Bezpośrednie metody przekazywania na puli wymagają jawnej konfiguracji połączenia.

Żądania zdalnego nasłuchiwacza nie mają identyfikatora żądania aplikacji w kolejce FIFO odpowiedzi
SSH. Utrata potwierdzenia alokacji unieważnia to połączenie i
zgłasza nieznany wynik; nie wolno w takiej sytuacji po cichu wysyłać drugiej alokacji.
Zamykanie zdalnego nasłuchiwacza czeka na potwierdzenie odwiązania (unbind). Odrzucone lub przeterminowane
odwiązanie zachowuje własność na potrzeby uzgodnienia stanu lub celowej ponownej próby.

## Zobacz także {#see-also}

- [Połączenia i awarie](./connections.md)
- [Zaufanie i kryptografia](./security.md)
- [Operacje na plikach w Core](../core/execution-engine/features/file-operations.md)
