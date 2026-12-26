---
sidebar_position: 8
title: "Shell SSH interattive"
description: "Usa la connessione SSHClient esistente di Xec per PTY interattivi fissati con annullamento e richieste di shell limitate."
slug: "/it/docs/targets/ssh/interactive-shell"
locale: "it"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shell SSH interattive {#interactive-ssh-shells}

Importa direttamente l'implementazione SSH esistente quando realizzi un terminale interattivo:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Questo pacchetto pubblicato nella versione 0.13.0 gestisce lo stesso client e lo stesso pool usati dall'adapter SSH di Core. Consulta [la guida alla libreria](../../ssh/overview.md) per il suo confine pubblico.

## Fissare l'host prima di inviare le credenziali {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` osserva un'impronta host SHA256 senza autenticarsi. Il valore osservato non è attendibile finché non viene confrontato con una fonte indipendente. `sshHostFingerprint(rawPublicKey)` calcola la stessa impronta in formato OpenSSH da una chiave pubblica binaria; una riga di testo `authorized_keys` deve prima essere decodificata da base64.

Fornisci a `connect` un'impronta precedentemente verificata:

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

Richiedi entrambi i valori di configurazione prima di usare questo esempio. Senza un pin, il client adotta per impostazione predefinita la verifica rigorosa di `known_hosts`. Non assegnare direttamente il risultato di `probeHostKey()` a un pin attendibile senza una verifica indipendente.

Un pin non corrispondente fallisce prima dell'autenticazione con `EHOSTKEY`. `expectedHostFingerprint` non può essere combinato con un `hostVerifier` personalizzato; esegue l'hash della chiave grezza. L'opzione legacy `hostHash` viene rifiutata. Gli utenti esistenti dell'adapter possono mantenere `hostKeyChecking` e `knownHostsPath`: la policy di fiducia partecipa alla chiave del pool e viene preservata alla riconnessione.

## Ciclo di vita e gestione dei byte {#lifecycle-and-byte-handling}

`connect` accetta un segnale di interruzione per l'instaurazione della connessione. `requestShell` accetta il proprio `{ timeoutMs, signal }`; il suo timeout predefinito è 15 secondi. Un timeout, un'interruzione o una connessione chiusa rigettano la richiesta, rimuovono i relativi listener e distruggono un eventuale canale arrivato in ritardo. Queste opzioni delimitano la configurazione; il chiamante è responsabile della durata di una shell già stabilita.

`dispose()` richiede una disconnessione ordinata e dispone di un fallback di un secondo. `dispose(true)` distrugge immediatamente la connessione. Esegui sempre `dispose` quando il proprietario esce o perde l'autorizzazione. I comandi interattivi non devono essere ripetuti automaticamente dopo un errore di connessione.

Mantieni l'output del terminale come byte fino a quando non raggiunge un decoder in streaming o un emulatore di terminale. Usa la backpressure del canale quando accetti input. Le applicazioni che espongono questa API da remoto devono anche implementare autorizzazione, archiviazione della fiducia sugli host, limiti di sessione per proprietario, limiti di output, timeout di disconnessione e audit. Il servizio terminale di Omnitron è uno di questi consumatori; queste responsabilità del control plane non appartengono all'implementazione di trasporto di Xec.
