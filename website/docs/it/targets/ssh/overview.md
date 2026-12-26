---
sidebar_position: 1
title: "Panoramica target SSH"
description: "Esecuzione remota di comandi via SSH con connection pooling, sudo e tunneling"
slug: "/it/docs/targets/ssh/overview"
locale: "it"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Panoramica target SSH {#ssh-target-overview}

## Panoramica {#overview}

I target SSH eseguono comandi su host remoti tramite il pool di connessioni, la
verifica degli host, il ciclo di vita dei comandi, SFTP e le API di forwarding
di Xec. L'adattatore pubblicato 0.13.0 delega le connessioni e la durata del
protocollo alla [libreria SSH](../../ssh/overview.md). Un errore di connessione
prima dell'invio può essere ritentato; una risposta di comando persa non può
essere ripetuta in sicurezza. Vedi
[Affidabilità e proprietà SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Configurazione del target {#target-configuration}

I target definiti in `.xec/config.yaml` vengono risolti dalla CLI (`xec on`,
`xec in`, `$target` negli script) esattamente in questi campi; qualsiasi altra
proprietà nello YAML di un target non viene inoltrata alla connessione:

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

Connection pooling, sudo e concorrenza SFTP non sono impostazioni YAML per
singolo target, ma configurazioni dell'adattatore a livello di processo. Vedi
[Configurazione della connessione](./connection-config.md).

## Esecuzione dei comandi {#command-execution}

`$.ssh(target)` restituisce un contesto chiamabile. Invocarlo con un template
literal esegue il comando via SSH; concatena i metodi prima della chiamata per
configurare il comando:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Ciascuno di questi metodi restituisce un nuovo contesto, quindi si compongono:
`$.ssh(target).cd('/app').timeout('30s')`. Un timeout accetta millisecondi o una
stringa di durata.

I contesti target condividono l'esecuzione tramite template taggati e la
configurazione fluente dei comandi. Accetta la funzione di comando quando uno
step deve soltanto eseguire un comando:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Inoltre, un contesto SSH aggiunge ciò che solo SSH può offrire: `.tunnel()`,
`.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` e
`.downloadDirectory()`. Questi metodi sopravvivono a `.with()`, quindi
configurare un target non ti fa perdere il motivo per cui lo hai scelto.

### Streaming {#streaming}

L'oggetto restituito chiamando il contesto è una normale `ProcessPromise`:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Trasferimento file {#file-transfer}

Le operazioni SFTP sono metodi sul contesto SSH, non un client separato:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

I trasferimenti di directory mantengono le directory vuote e includono i file
nascosti, a meno che una callback `validate` non li escluda. I link simbolici e
i file speciali non vengono attraversati né copiati. SFTP può essere disabilitato
a livello di adattatore (`sftp: { enabled: false }`); vedi
[Configurazione della connessione](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Impostare `sudo.enabled` racchiude l'intero comando in `sudo` (o `sudo -u <user>`):
il comando che scrivi non dovrebbe a sua volta iniziare con `sudo`. Vedi
[Gestione sicura della password sudo](./sudo-security.md) per i metodi di
fornitura della password e le loro effettive proprietà di sicurezza.

## Port forwarding {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Non è presente il forwarding dinamico (SOCKS) né il concatenamento tramite jump
host: vedi [Tunneling](./tunneling.md) per ciò che i due tipi di tunnel
supportati fanno realmente.

## Gestione degli errori {#error-handling}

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

Ogni errore lanciato dall'adattatore estende `ExecutionError`, che espone una
proprietà stabile `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`)
e un getter `.recoverable`: dirama su `.kind`, non su `.message`, che cambia tra
una versione e l'altra. `error.code` è una stringa fissa come
`'CONNECTION_FAILED'`, non un errno del sistema operativo; per `ConnectionError`,
l'errno (`ECONNREFUSED`, ecc.) si trova su `error.originalError`.

Un comando il cui completamento non può essere confermato fallisce con
`kind: 'outcome-unknown'` e `recoverable: false`. Xec non lo ripete, neppure
tramite `.retry()`. Verifica l'effetto remoto prima di effettuare un retry
esplicito. La cancellazione e la chiusura del canale non dimostrano la
terminazione di processi remoti staccati.

## Eventi {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Altri eventi reali: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`,
`ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, oltre agli eventi
indipendenti dall'adattatore `connection:open` / `connection:close`.

## Terminali interattivi {#interactive-terminals}

Usa la classe esistente `SSHClient` tramite `@xec-sh/ssh` per
[shell PTY interattive](./interactive-shell.md), pin degli host verificati
indipendentemente, configurazione cancellabile e richieste shell limitate.

## Documentazione correlata {#related-documentation}

- [Autenticazione](./authentication.md) - autenticazione con password e chiave privata, verifica della chiave host
- [Configurazione della connessione](./connection-config.md) - pooling, timeout e impostazioni a livello di adattatore
- [Tunneling](./tunneling.md) - port forwarding locale e inverso
- [Operazioni batch](./batch-operations.md) - esecuzione di comandi su più host
- [Gestione sicura della password sudo](./sudo-security.md) - metodi di consegna della password sudo
- [API Adattatore SSH](../../core/execution-engine/adapters/ssh-adapter.md) - riferimento API
