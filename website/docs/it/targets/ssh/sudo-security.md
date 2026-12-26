---
sidebar_position: 6
title: "Gestione sicura delle password sudo"
description: "Come l'adapter SSH recapita le password sudo e le reali proprietà di sicurezza di ciascun metodo"
slug: "/it/docs/targets/ssh/sudo-security"
locale: "it"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Gestione sicura delle password sudo {#secure-sudo-password-handling}

## Panoramica {#overview}

L'impostazione di `sudo` su un comando SSH racchiude l'*intero* comando in `sudo` (o `sudo -u <user>`) — non scrivere `sudo` manualmente nella stringa del comando e non passare il comando come argomento separato a `$.ssh()`: il target è l'unico argomento accettato da `$.ssh()` e il comando proviene dal tagged template.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` può essere impostato solo nella chiamata iniziale `$.ssh({...})` (la forma ad oggetto) — non esiste alcun metodo concatenabile `.sudo(...)` per aggiungerlo successivamente come avviene per `.env()` o `.timeout()`, e la forma abbreviata con stringa (`$.ssh('user@host')`) non ha dove inserirlo.

## Metodi per la password {#password-methods}

`sudo.passwordMethod` seleziona il modo in cui la password raggiunge `sudo` sull'host remoto. Comportamento effettivo, verificato in `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (consigliato) {#secure-recommended}

Scrive uno script askpass monouso in `/tmp/.xec-askpass-<random>` sull'host **remoto** tramite un heredoc, applica `chmod 700`, esegue il comando attraverso `SUDO_ASKPASS=<path> sudo -A`, quindi rimuove lo script e preserva il codice di uscita reale del comando — tutto in un unico round trip. La password non compare mai nell'output di `ps` o nella tabella dei processi sull'host remoto.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (predefinito quando è impostata una password) {#stdin-default-when-a-password-is-set}

Invia la password tramite pipe a `sudo -S` con `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. L'adapter registra un `console.warn` che consiglia invece `'secure'`. La password è incorporata nel comando shell remoto. Preferisci `secure` per il recapito della password.

### `'echo'` {#echo}

Nell'implementazione attuale esegue esattamente lo stesso percorso `printf ... | sudo -S` di `'stdin'` — non vi è alcuna differenza di comportamento tra i due. Esiste solo come valore accettato per retrocompatibilità; preferisci `'stdin'` o, meglio ancora, `'secure'`.

### `'askpass'` {#askpass}

Utilizza lo stesso script askpass privato, randomizzato e con pulizia automatica di `'secure'`.

### Nessuna `password` impostata {#no-password-set}

Se `sudo.enabled` è `true` ma non viene fornita alcuna `password`, il comando viene eseguito come semplice `sudo sh -c '<command>'` senza alcun invio di password. Questo riesce solo se l'account dispone dei diritti sudo `NOPASSWD` sul target, poiché non è presente alcun terminale interattivo su un canale exec SSH su cui `sudo` possa richiedere la password.

## Esecuzione come utente specifico {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

produce `sudo -u postgres sh -c '<command>'`. Il nome utente viene validato rispetto a `[A-Za-z0-9._][A-Za-z0-9._-]*` (massimo 32 caratteri) prima che raggiunga la riga di comando remota — un valore come `root; rm -rf /` viene rifiutato immediatamente invece di essere sottoposto a quoting e fallire silenziosamente.

## Impostare un valore predefinito per ogni comando {#setting-a-default-for-every-command}

Per evitare di ripetere `sudo` a ogni chiamata, configuralo una sola volta sull'adapter anziché per singolo comando:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

A questo livello di configurazione dell'adapter il campo è `method` (non `passwordMethod`), e accetta inoltre `'secure-askpass'` come alias di `'secure'` — entrambi seguono lo stesso percorso di codice descritto sopra. Il tipo per singolo comando `sudo.passwordMethod` espone solo `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) è un contenitore di credenziali in memoria per uso generico: cifra i valori forniti con AES-256-GCM, può scrivere uno script askpass *locale* e azzera i propri buffer alla chiamata di `dispose()`. **Non** è ciò che costruisce lo script askpass remoto per il metodo SSH sudo `'secure'` descritto sopra — quel metodo costruisce il proprio script direttamente sull'host remoto tramite heredoc della shell. `sudo.secureHandler` accetta un'istanza di `SecurePasswordHandler` per compatibilità futura, ma fornirla attualmente non ha alcun effetto sul comportamento di sudo su SSH.

La sua API reale e funzionante:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Sono inoltre disponibili: il metodo statico `SecurePasswordHandler.maskPassword(command, password)` per rimuovere una password da una stringa prima di registrarla nei log, e gli helper statici `generatePassword(length?)` / `validatePassword(password)`. Non esistono `getPassword(service)`, `promptPassword()` né l'integrazione con il portachiavi — non legge né richiede input da una sessione interattiva.

## Considerazioni sulla sicurezza {#security-considerations}

1. Esposizione nella lista dei processi: `'stdin'`/`'echo'` espongono brevemente la password a chiunque possa leggere la tabella dei processi remoti durante la pipe; `'secure'` no.
2. Cronologia della shell: nessuno di questi metodi scrive la password nel file di cronologia della shell remota, poiché viene passata tramite pipe o letta da uno script anziché digitata come argomento del comando.
3. Pulizia: `'secure'` rimuove il proprio script temporaneo incondizionatamente, anche quando il comando racchiuso fallisce.
4. Per scenari completamente automatizzati, preferisci le chiavi SSH abbinate a voci `NOPASSWD` in sudoers rispetto al passaggio di una password sudo.

## Risoluzione dei problemi {#troubleshooting}

- **"sudo: no askpass program specified"** — verifica che l'account remoto possa creare ed eseguire il proprio script askpass temporaneo privato.
- **Il comando sembra riuscire ma non ha fatto nulla** — verifica che il comando non inizi esso stesso con `sudo`; racchiudere un comando già preceduto da `sudo` esegue `sudo sh -c 'sudo …'`, che in genere funziona comunque ma non è ciò che si intendeva e raddoppia il percorso di richiesta della password.
- **Funziona interattivamente tramite `ssh` ma fallisce tramite Xec** — qui i comandi sudo vengono eseguiti su un canale exec non interattivo; qualsiasi operazione che si affidi a un TTY (un prompt interattivo della password o policy `sudo` che lo richiedono) necessita di `passwordMethod: 'secure'` oppure di una voce `NOPASSWD`, non di una semplice password.

## Vedi anche {#see-also}

- [Panoramica SSH](./overview.md) - il campo `sudo` nel contesto
- [Autenticazione](./authentication.md) - credenziali a livello di connessione (un aspetto diverso rispetto alla password sudo)
- [Configurazione della connessione](./connection-config.md) - configurazione a livello di adapter tramite `configure()`
