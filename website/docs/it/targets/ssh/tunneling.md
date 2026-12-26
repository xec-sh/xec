---
sidebar_position: 4
title: "Tunneling SSH"
description: "Port forwarding SSH locale e inverso"
slug: "/it/docs/targets/ssh/tunneling"
locale: "it"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Tunneling SSH {#ssh-tunneling}

## Panoramica {#overview}

Il contesto SSH espone due tipi di tunnel: un inoltro locale (`ssh -L`) e un inoltro inverso (`ssh -R`), entrambi gestiti da `@xec-sh/ssh` ed esposti tramite l'adapter Core nell'imminente rilascio 0.13. Non esiste alcun inoltro dinamico/SOCKS e nessun concatenamento integrato di jump-host — nessuno dei due esiste nell'adapter.

Gli esempi richiedono un agente SSH in esecuzione con la chiave corretta e una voce verificata in `known_hosts`; un agente assente non equivale a un'autenticazione implicita. Entrambi i metodi stabiliscono la propria connessione quando necessario. Entrambi i tipi di inoltro si associano direttamente al target del contesto SSH, anche quando target diversi aprono tunnel contemporaneamente; non è richiesto alcun comando preparatorio.

## Inoltro locale {#local-forwarding}

Inoltra una porta locale verso una destinazione raggiungibile dall'host remoto:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` riflette lo stato corrente. Il tunnel è già in ascolto quando `tunnel()` si risolve. Il vecchio metodo no-op `open()` viene rimosso nella versione 0.13; apri un nuovo tunnel per creare un altro listener.

Più tunnel possono rimanere aperti contemporaneamente, inclusi diversi sullo stesso host:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Durata e ripristino {#lifetime-and-recovery}

Ogni tunnel locale o inverso mantiene un lease sulla propria connessione SSH in pool finché non viene chiuso. La pulizia per inattività e durata massima non può rimuovere quella connessione mentre il tunnel è aperto.
`connectionPool.maxLifetime` ha come valore predefinito un'ora; impostalo a `0` per disabilitare la rotazione per età. La rotazione si applica quando una connessione non è più in uso.

`await tunnel.close()` è idempotente. Interrompe l'accettazione di client, annulla le richieste di inoltro in sospeso e distrugge i socket inoltrati esistenti; non attende che un client semi-aperto invii il proprio FIN. Chiudi esplicitamente quando abbandoni un tunnel.
La promise `closed` si risolve anche se il trasporto SSH sottostante fallisce, e `isOpen` diventa false:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

L'apertura di ciascun canale inoltrato ha una scadenza di 15 secondi. L'API a basso livello `SSHClient.forwardOut` accetta un argomento opzionale `{ timeoutMs, signal }`; cancellazione, timeout o chiusura del trasporto rigettano la richiesta e rilasciano qualsiasi canale restituito dopo la cancellazione. Un tunnel chiuso non viene ricreato silenziosamente: il chiamante gestisce la propria politica di riconnessione/backoff e decide quali operazioni possono essere ripetute in sicurezza.

## Inoltro inverso {#reverse-forwarding}

Rende un servizio locale raggiungibile dall'host remoto:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` ha come valore predefinito `127.0.0.1`, non `0.0.0.0` — il listener remoto è limitato al loopback a meno che non venga associato esplicitamente a un indirizzo più ampio. Esporre un servizio locale a un'intera rete remota è una scelta esplicita, non il comportamento predefinito.

I tunnel inversi sono associati al target del rispettivo contesto SSH. Porte remote identiche su server diversi restano risorse separate, anche quando aperte contemporaneamente.
Non è necessario eseguire prima alcun comando. Un tunnel inverso possiede un lease esclusivo sulla connessione, così un'allocazione globale incerta non può invalidare il trasporto di un altro comando. Espone `closed`, esattamente come un inoltro locale.

Per l'inoltro inverso, `close()` si risolve dopo che il server ha confermato la rimozione del listener. Distrugge inoltre i socket di bridging locali. Una conferma fallita lascia `isOpen` a true e mantiene il lease della connessione; riprova sullo stesso handle. Una chiusura senza risposta rigetta dopo 15 secondi con `ETIMEDOUT`, perché l'esito non è confermato. Una conferma tardiva riuscita completa comunque `closed`. La perdita del trasporto SSH rilascia le risorse locali e risolve `closed`; questo dimostra che il tunnel locale è inutilizzabile, non quando un server disconnesso abbia rilevato la perdita. Xec non riconnette mai silenziosamente un listener inverso.

Gli inoltri remoti TCP e Unix a basso livello (`SSHClient.forwardIn` e `forwardInStreamLocal`) utilizzano lo stesso contratto `dispose()`/`closed`. La chiusura dell'inoltro locale è confermata chiudendo il relativo listener locale; analogamente, una chiusura fallita mantiene il lease fino a un nuovo tentativo riuscito o alla chiusura del trasporto.

## Documentazione correlata {#related-documentation}

- [Panoramica SSH](./overview.md) - concetti fondamentali ed esecuzione di comandi
- [Configurazione della connessione](./connection-config.md) - la connessione in pool su cui operano i tunnel
- [Autenticazione](./authentication.md) - connessione all'host attraverso cui passa il tunnel
