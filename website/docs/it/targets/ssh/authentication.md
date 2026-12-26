---
sidebar_position: 2
title: "Autenticazione SSH"
description: "Configura chiavi, agenti, password e trust rigoroso degli host tramite il contratto condiviso di connessione SSH di Xec."
slug: "/it/docs/targets/ssh/authentication"
locale: "it"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Autenticazione SSH {#ssh-authentication}

## Panoramica {#overview}

L'API pubblicata 0.13.0 di Xec usa un unico `SSHConnectionConfig` da `@xec-sh/ssh`.
Core accetta questa politica di connessione in `$.ssh(...)`. L'autenticazione può usare
il contenuto o il percorso di una chiave privata, una password, un agente oppure un handler
keyboard-interactive. L'autenticazione dell'host è un requisito separato e per impostazione
predefinita usa la verifica rigorosa tramite `known_hosts`.

## Autenticazione con chiave privata {#private-key-authentication}

`privateKey` contiene la chiave, mentre `privateKeyPath` indica un file. Fornisci uno
solo di questi campi, non entrambi. Le API del filesystem non espandono `~`; costruisci un
percorso assoluto relativo alla home:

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

I contenitori OpenSSH e le chiavi PEM non cifrate usano lo stesso decoder per la validazione
e l'autenticazione. Il formato PEM/PKCS8 cifrato viene rifiutato prima del parsing nativo; usa
una chiave OpenSSH cifrata con limiti definiti oppure un agente SSH. Gli algoritmi supportati e i limiti di dimensione/lavoro sono documentati in
[trust e crittografia](../../ssh/security.md#keys-and-signing). Le chiavi PuTTY PPK e
le chiavi legacy DSA vengono rifiutate.

### Validazione di una chiave prima dell'uso {#validating-a-key-before-use}

Usa il pacchetto SSH quando un modulo delle impostazioni o uno strumento di provisioning richiede una verifica
prima della connessione. La validazione non autentica un host né autorizza l'uso di
una chiave.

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

`validatePrivateKey` e `validatePublicKey` sono asincrone e decodificano materiale
crittografico reale. `validateSSHOptions` verifica gli input della connessione e la presenza di
un metodo di autenticazione esplicito. L'autenticazione analizza la chiave una volta sola; il pool
non la rianalizza separatamente prima di consegnarla al trasporto.

Il controllo dei permessi è indipendente dalla validazione crittografica. I controlli POSIX
rifiutano l'accesso a gruppo/altri e richiedono un file regolare leggibile dal proprietario. La protezione
tramite ACL su Windows richiede un controllo appropriato alla piattaforma ed è segnalata come non supportata
dall'helper POSIX.

## Autenticazione con password {#password-authentication}

Richiedi la credenziale prima di costruire il target e tienila fuori dagli
argomenti dei comandi e dalla diagnostica:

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

Per un agente, fornisci il percorso del socket oppure un'implementazione tipizzata di `SSHAgent`.
L'inoltro di un agente concede al lato remoto accesso alla sua capacità di firma;
abilita `agentForward` solo per un target intenzionale. `authHandler` controlla una
sequenza di autenticazione esplicita; `tryKeyboard` e `onKeyboardInteractive`
gestiscono le sfide interattive.

## Verifica della chiave host {#host-key-verification}

| Configurazione | Effetto |
| --- | --- |
| `hostKeyChecking: 'strict'` | Predefinito: rifiuta una chiave sconosciuta, modificata o revocata |
| `hostKeyChecking: 'accept-new'` | Registra esplicitamente una chiave sconosciuta; rifiuta modifiche e revoche |
| `hostKeyChecking: 'off'` | Disabilita esplicitamente l'autenticazione dell'host |
| `expectedHostFingerprint` | Richiede un'impronta SHA256 verificata in modo indipendente |
| `hostVerifier` | Applica un verificatore booleano/Promise sulla chiave grezza fornito dall'applicazione |

Imposta `knownHostsPath` per un file di trust esplicito; altrimenti il client usa
`~/.ssh/known_hosts`. Non combinare un pin e un verificatore personalizzato. L'opzione legacy
`hostHash` viene rifiutata. I vincoli sugli algoritmi sono supportati ma non possono
abilitare algoritmi non supportati dal runtime o dalla politica del pacchetto.

Un rifiuto di autenticazione o della chiave host non viene ritentato automaticamente. Una chiave
nuova osservata tramite `probeHostKey` rimane non fidata finché non viene verificata in modo indipendente.
Per il comportamento di ripristino alla prima scrittura e di revoca, vedi
[trust dell'host](../../ssh/security.md#host-trust).

## Best practice di sicurezza {#security-best-practices}

Predisponi il trust dell'host prima delle connessioni di produzione. Conserva chiavi private e
password in un provider di credenziali appropriato. Preferisci un agente o una chiave con
l'autorità minima richiesta. Evita di inoltrare un agente quando l'operazione remota
può usare una credenziale dedicata.

La rotazione delle chiavi modifica l'identità di autenticazione del pool. Il trust dell'host viene ricontrollato
prima che una connessione in cache venga prestata di nuovo, ma le sessioni attive non vengono revocate da remoto
modificando un file. Ritira tali sessioni secondo la politica di autorizzazione
dell'applicazione.

Il login SSH e sudo sono confini distinti: la consegna delle credenziali sudo è descritta
in [sicurezza sudo](./sudo-security.md).

## Documentazione correlata {#related-documentation}

- [Libreria SSH](../../ssh/overview.md)
- [Configurazione della connessione](./connection-config.md)
- [Shell interattive e pin degli host](./interactive-shell.md)
- [Trust e crittografia](../../ssh/security.md)
