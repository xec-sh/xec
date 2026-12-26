---
title: "Libreria SSH"
description: "Usa @xec-sh/ssh per connessioni tipizzate, canali, SFTP e forwarding, indipendentemente dall'esecuzione comandi di Xec."
slug: "/it/docs/ssh/overview"
locale: "it"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Libreria SSH {#ssh-library}

`@xec-sh/ssh` è lo strato di connessione e protocollo utilizzato da Xec Core. Usalo quando
realizzi un terminale, un file manager, un servizio di trasferimento o un'altra applicazione che
necessita di gestire direttamente i canali SSH. Usa i [target SSH](../targets/ssh/overview.md)
per l'automazione dei comandi: Core aggiunge escaping degli argomenti, directory di lavoro,
variabili d'ambiente, policy sudo e risultati di esecuzione comuni.

**Disponibilità:** `@xec-sh/ssh` è pubblicato a partire da Xec 0.13.0. Fissa quella versione o
una successiva quando segui questa guida. Xec 0.12.0 non contiene il pacchetto SSH.

## Iniziare con una connessione {#start-with-one-connection}

L'esempio seguente utilizza un agente il cui socket è già configurato. Predisponi prima
una chiave del server verificata in modo indipendente in `~/.ssh/known_hosts`.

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

`exec` accetta una stringa di comando completa interpretata dal server remoto. Non
esegue l'escaping di testo arbitrario inserito in quella stringa. Preferisci i template
etichettati di Core per gli argomenti dinamici. L'output restituito preserva gli spazi bianchi. Un'uscita remota
diversa da zero è un risultato; la perdita della conferma di completamento rigetta con
un errore esplicito di esito sconosciuto.

## Scegliere l'API proprietaria {#choose-the-owning-api}

| Esigenza | Entry point pubblico |
| --- | --- |
| Eseguire comandi con argomenti quotati e risultati comuni | `$` da `@xec-sh/core` |
| Gestire direttamente una connessione e i suoi canali | `SSHClient` da `@xec-sh/ssh` |
| Condividere connessioni autenticate con capacità limitata | `SSHConnectionPool` |
| Verificare chiavi senza connettersi | `SSHKeyValidator` |
| Ispezionare o mantenere una fiducia esplicita sugli host | `KnownHostsVerifier` e `sshHostFingerprint` |
| Implementare la firma controllata dall'applicazione | `SSHAgent` |
| Orchestrare deployment e workflow recuperabili | `@xec-sh/ops` |

Il pacchetto gestisce autenticazione, fiducia sugli host, multiplexing, limiti dei canali, SFTP,
forwarding e pulizia del trasporto. Core consuma questa implementazione anziché
mantenere un secondo pool o wrapper di protocollo. I dettagli interni del protocollo non hanno alcun export
pubblico nel pacchetto.

## Contratto di runtime {#runtime-contract}

La versione minima di Node.js è 20.19.0. L'implementazione utilizza ESM e le API standard
`node:crypto`, `node:net`, `node:fs` e `node:stream`. Non contiene alcun addon C++,
dipendenza NAN, crittografia WASM o compilazione in fase di installazione.

Bun e Deno utilizzano le proprie API di compatibilità con Node e richiedono una qualificazione di interoperabilità
per la release utilizzata. La disponibilità degli algoritmi viene rilevata dalle effettive capacità del runtime, non dedotta
da un numero di versione. Una capacità mancante rimuove quell'algoritmo dalla
negoziazione; non seleziona un sostituto più debole.

Questa è una libreria client. Non espone un server SSH, non riproduce l'interprete
dei file di configurazione di OpenSSH né implementa un trasporto SSH per browser. I test privati
dell'implementazione non costituiscono una certificazione di ogni sistema operativo o server.

## Vedi anche {#see-also}

- [Connessioni e guasti](./connections.md)
- [Canali e file](./channels-and-files.md)
- [Fiducia e crittografia](./security.md)
- [Confronto e migrazione da ssh2](./comparison.md)
