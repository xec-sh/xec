---
sidebar_position: 1
title: "Przegląd celu SSH"
description: "Zdalne wykonywanie poleceń przez SSH z pulą połączeń, sudo i tunelowaniem"
slug: "/pl/docs/targets/ssh/overview"
locale: "pl"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Przegląd celu SSH {#ssh-target-overview}

## Przegląd {#overview}

Cele SSH uruchamiają polecenia na zdalnych hostach poprzez pulę połączeń Xec, weryfikację hostów, cykl życia poleceń oraz interfejsy API dla SFTP i przekierowania portów. Opublikowany adapter 0.13.0 deleguje połączenia i czas życia protokołu do [biblioteki SSH](../../ssh/overview.md). Błąd połączenia przed wysłaniem polecenia można ponowić; utracona odpowiedź polecenia nie może być bezpiecznie odtworzona. Zobacz [niezawodność i własność SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Konfiguracja celu {#target-configuration}

Cele zdefiniowane w `.xec/config.yaml` są rozwiązywane przez CLI (`xec on`, `xec in`, `$target` w skryptach) dokładnie do tych pól — nic innego w pliku YAML celu nie jest przekazywane do połączenia:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Pula połączeń, sudo oraz współbieżność SFTP nie są ustawieniami YAML dla pojedynczego celu — to konfiguracja adaptera na poziomie całego procesu. Zobacz [Konfiguracja połączeń](./connection-config.md).

## Wykonywanie poleceń {#command-execution}

`$.ssh(target)` zwraca wywoływalny kontekst. Wywołanie go za pomocą literału szablonowego wykonuje polecenie przez SSH; łącz metody łańcuchowo przed wywołaniem, aby skonfigurować polecenie:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Każda z tych metod zwraca nowy kontekst, więc można je składać: `$.ssh(target).cd('/app').timeout('30s')`. Limit czasu przyjmuje milisekundy lub ciąg znaków określający czas trwania.

Konteksty celów współdzielą wykonywanie poleceń za pomocą tagowanych szablonów oraz płynną konfigurację poleceń. Akceptuj funkcję polecenia wtedy, gdy krok potrzebuje jedynie wykonać polecenie:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Ponadto kontekst SSH dodaje to, co potrafi wyłącznie SSH: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` oraz `.downloadDirectory()`. Przetrwają one wywołanie `.with()`, więc konfiguracja celu nie pozbawia Cię powodu, dla którego go wybrałeś.

### Strumieniowanie {#streaming}

Obiekt zwracany przez wywołanie kontekstu jest zwykłym obiektem `ProcessPromise`:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Transfer plików {#file-transfer}

Operacje SFTP są metodami na kontekście SSH, a nie osobnym klientem:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Transfery katalogów zachowują puste katalogi i uwzględniają pliki ukryte, chyba że wywołanie zwrotne `validate` je wykluczy. Dowiązania symboliczne oraz pliki specjalne nie są przechodzone ani kopiowane. SFTP można wyłączyć w całym adapterze (`sftp: { enabled: false }`); zobacz [Konfiguracja połączeń](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Ustawienie `sudo.enabled` otacza całe polecenie wywołaniem `sudo` (lub `sudo -u <user>`) — wpisywane przez Ciebie polecenie samo nie powinno zaczynać się od `sudo`. Zobacz [Bezpieczna obsługa hasła sudo](./sudo-security.md), aby poznać metody dostarczania hasła i ich rzeczywiste właściwości bezpieczeństwa.

## Przekierowanie portów {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Nie ma dynamicznego przekierowania (SOCKS) ani łańcuchowania przez hosty pośrednie (jump-host) — zobacz [Tunelowanie](./tunneling.md), aby dowiedzieć się, co rzeczywiście robią dwa obsługiwane typy tuneli.

## Obsługa błędów {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Każdy błąd rzucany przez adapter rozszerza `ExecutionError`, który zawiera stabilne pole `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) oraz getter `.recoverable` — rozgałęziaj logikę na podstawie `.kind`, a nie `.message`, które zmienia się między wersjami. `error.code` to stały ciąg znaków taki jak `'CONNECTION_FAILED'`, a nie kod errno systemu operacyjnego; kod errno (`ECONNREFUSED` itd.) znajduje się w `error.originalError` dla `ConnectionError`.

Polecenie, którego ukończenia nie można potwierdzić, kończy się błędem z `kind: 'outcome-unknown'` oraz `recoverable: false`. Xec nie odtwarza go ponownie, w tym również przez `.retry()`. Zweryfikuj efekt zdalny przed jawnym ponowieniem próby. Anulowanie i zamknięcie kanału nie dowodzą zakończenia odłączonych zdalnych procesów.

## Zdarzenia {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Inne rzeczywiste zdarzenia to: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, a także niezależne od adaptera `connection:open` / `connection:close`.

## Terminale interaktywne {#interactive-terminals}

Użyj istniejącej klasy `SSHClient` przez `@xec-sh/ssh` dla [interaktywnych powłok PTY](./interactive-shell.md), niezależnie weryfikowanych przypięć hostów, anulowalnej konfiguracji oraz ograniczonych czasowo żądań powłoki.

## Powiązana dokumentacja {#related-documentation}

- [Uwierzytelnianie](./authentication.md) - uwierzytelnianie hasłem i kluczem prywatnym, weryfikacja klucza hosta
- [Konfiguracja połączeń](./connection-config.md) - pula połączeń, limity czasu i ustawienia na poziomie adaptera
- [Tunelowanie](./tunneling.md) - lokalne i odwrotne przekierowanie portów
- [Operacje wsadowe](./batch-operations.md) - uruchamianie poleceń na wielu hostach
- [Bezpieczna obsługa hasła sudo](./sudo-security.md) - metody dostarczania hasła sudo
- [API adaptera SSH](../../core/execution-engine/adapters/ssh-adapter.md) - dokumentacja API
