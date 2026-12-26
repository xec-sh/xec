---
sidebar_position: 8
title: "Interaktywne powłoki SSH"
description: "Użyj istniejącego połączenia Xec SSHClient dla przypiętych interaktywnych PTY z anulowaniem i ograniczonymi żądaniami powłoki."
slug: "/pl/docs/targets/ssh/interactive-shell"
locale: "pl"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Interaktywne powłoki SSH {#interactive-ssh-shells}

Importuj istniejącą implementację SSH bezpośrednio podczas budowania interaktywnego terminala:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Ten opublikowany pakiet z wersji 0.13.0 jest właścicielem tego samego klienta i puli używanych przez adapter SSH w Core. Zobacz [przewodnik po bibliotece](../../ssh/overview.md), aby poznać jej publiczną granicę.

## Przypnij hosta przed wysłaniem poświadczeń {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` obserwuje odcisk palca hosta SHA256 bez uwierzytelniania. Zaobserwowana wartość jest niezaufana do czasu porównania z niezależnym źródłem. `sshHostFingerprint(rawPublicKey)` oblicza ten sam odcisk palca w formacie OpenSSH z binarnego klucza publicznego; linia tekstowa klucza autoryzowanego musi najpierw zostać zdekodowana z formatu base64.

Przekaż wcześniej zweryfikowany odcisk palca do `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Przed użyciem tego przykładu wymagaj obu wartości konfiguracyjnych. Bez przypięcia klient domyślnie stosuje ścisłą weryfikację znanych hostów (`known_hosts`). Nie przypisuj wyniku `probeHostKey()` bezpośrednio jako zaufanego odcisku bez niezależnej weryfikacji.

Niezgodny odcisk kończy się niepowodzeniem przed uwierzytelnieniem z błędem `EHOSTKEY`. `expectedHostFingerprint` nie może być łączone z niestandardowym `hostVerifier`; oblicza skrót surowego klucza. Przestarzała opcja `hostHash` jest odrzucana. Dotychczasowi użytkownicy adaptera mogą zachować `hostKeyChecking` oraz `knownHostsPath`: polityka zaufania uczestniczy w kluczu puli i jest zachowywana przy ponownym połączeniu.

## Cykl życia i obsługa bajtów {#lifecycle-and-byte-handling}

`connect` przyjmuje sygnał przerwania (`AbortSignal`) dla nawiązywania połączenia. `requestShell` przyjmuje własne `{ timeoutMs, signal }`; jego domyślny limit czasu wynosi 15 sekund. Timeout, przerwanie lub zamknięte połączenie odrzucają żądanie, usuwają jego nasłuchy i niszczą kanał, który dotrze z opóźnieniem. Opcje te ograniczają nawiązanie; wywołujący jest właścicielem czasu życia już ustanowionej powłoki.

`dispose()` żąda łagodnego rozłączenia i ma jednosekundowy mechanizm zapasowy. `dispose(true)` natychmiast niszczy połączenie. Zawsze wywołuj `dispose`, gdy właściciel opuszcza sesję lub traci autoryzację. Interaktywne polecenia nie mogą być automatycznie powtarzane po awarii połączenia.

Przechowuj wyjście terminala jako bajty, dopóki nie dotrze do dekodera strumieniowego lub emulatora terminala. Używaj mechanizmu backpressure kanału podczas przyjmowania wejścia. Aplikacje wystawiające to API zdalnie muszą również implementować autoryzację, przechowywanie zaufania hostów, limity sesji na właściciela, limity wyjścia, limity czasu rozłączenia oraz audyt. Jednym z takich konsumentów jest usługa terminalowa Omnitrona; te zagadnienia płaszczyzny sterowania nie należą do implementacji transportu w Xec.
