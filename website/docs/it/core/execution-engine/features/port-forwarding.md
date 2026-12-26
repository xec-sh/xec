---
title: "Port Forwarding"
description: "Raggiungi servizi remoti tramite forward SSH e Kubernetes gestiti"
slug: "/it/docs/core/execution-engine/features/port-forwarding"
locale: "it"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Port Forwarding {#port-forwarding}

Un forward espone un servizio remoto attraverso un listener locale. Un reverse
forward SSH espone un servizio locale attraverso un listener sul server SSH. Conserva l'handle
per l'intera operazione e chiudilo nel blocco `finally`.

## Panoramica {#overview}

- I tunnel locali SSH inoltrano verso un host e una porta remoti.
- I reverse tunnel SSH inoltrano un listener remoto verso un host e una porta locali.
- I forward Kubernetes espongono una porta specifica di un pod tramite kubectl.

Usa porte assegnate dal sistema operativo quando il chiamante può utilizzare l'indirizzo restituito. L'applicazione
che utilizza il forward rimane comunque responsabile dell'autenticazione e della disponibilità del servizio.

## Port Forwarding SSH {#ssh-port-forwarding}

### Port Forwarding locale {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

L'handle restituito espone `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` e `closed`. `open()` riapre un tunnel locale chiuso.

### Reverse Port Forwarding {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Il servizio locale deve essere già in esecuzione. Il listener remoto utilizza
loopback per impostazione predefinita. Associa un altro indirizzo solo quando la policy di accesso del deployment
richiede tale esposizione.

## Port Forwarding Kubernetes {#kubernetes-port-forwarding}

L'API del pod attende che kubectl segnali lo stato di pronto prima di restituire l'handle.
Usa la porta restituita, anche quando si seleziona una porta dinamica.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Per una porta locale fissa, usa `pod.portForward(8080, 3000, options)`. Il forward
espone `localPort`, `remotePort`, `isOpen`, `open()` e `close()`.

## Forward multipli {#multiple-forwards}

Quando apri un batch, conserva gli handle riusciti anche se un'altra apertura fallisce.
Attendi tutti i risultati di apertura prima della pulizia, in modo che anche un successo tardivo venga chiuso.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

La stessa regola di titolarità si applica a più forward su pod.

## Considerazioni sulla sicurezza {#security-considerations}

Associa i listener a loopback, verifica le identità degli host SSH e fissa contesto
e namespace Kubernetes. Il forwarding concede accesso attraverso l'autorità dell'account
SSH o Kubernetes. Applica anche la policy di autenticazione e autorizzazione propria del servizio
di destinazione.

## Casi d'uso {#use-cases}

### Accesso al database {#database-access}

Usa il client del database attraverso il listener restituito. Questo esempio presuppone
che l'autenticazione PostgreSQL sia configurata per `psql` tramite un file di password approvato
o un ambiente di credenziali.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Debug di un pod remoto {#debugging-a-remote-pod}

Esponi l'inspector del pod su una porta locale dinamica e mantienilo aperto finché
l'operatore non termina. L'applicazione deve aver abilitato il proprio inspector in precedenza.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Cosa non è supportato {#what-isnt-supported}

Queste API descrivono singoli forward a destinazione fissa. Il proxy SOCKS,
la selezione di Service Kubernetes e la riconnessione automatica richiedono contratti
aggiuntivi. La riconnessione cambia il trasporto e può invalidare le sessioni client
attive, quindi le applicazioni devono verificare l'esito delle richieste in corso prima di
riprendere il lavoro.

## Gestione degli errori {#error-handling}

Un errore di configurazione rigetta la chiamata di apertura. Dopo la configurazione, i guasti possono emergere tramite
la richiesta client o un trasporto chiuso. Mantieni l'operazione sul servizio e la pulizia
in un unico ambito `await` e preserva i relativi errori nella diagnostica dell'applicazione.

### Selezione automatica della porta {#automatic-port-selection}

Ometti `localPort` in SSH oppure chiama `pod.portForwardDynamic(remotePort)` per lasciare che
il sistema operativo selezioni il listener. Leggi la porta effettivamente restituita dopo che la
promise di apertura si risolve. Una porta fissa richiesta può fallire se è occupata.

## Best practice {#best-practices}

### Da fare ✅ {#dos-}

- Conserva ogni handle e attendi `close()` in `finally`.
- Verifica il servizio di destinazione dopo l'apertura del listener.
- Usa le porte restituite nella configurazione del client.
- Limita configurazione e richieste client con scadenze esplicite.
- Traccia gli handle riusciti quando apri più forward contemporaneamente.

### Da evitare ❌ {#donts-}

- Un listener pronto non dimostra la salute del database o dell'applicazione.
- Un errore di trasporto non dimostra che una mutazione in corso sia stata rifiutata.
- Un'apertura batch fallita non chiude gli handle già riusciti.

## Dettagli di implementazione {#implementation-details}

Il contesto SSH utilizza l'adapter SSH condiviso. Kubernetes utilizza il ciclo di vita comune
dei processi locali per kubectl e conferma che il forwarding sia pronto dal suo output.
Ogni handle possiede il listener o il processo che crea.

## Vedi anche {#see-also}

- [Adapter SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Kubernetes](/it/docs/core/execution-engine/adapters/k8s-adapter)
- [Connection Pooling](/it/docs/core/execution-engine/features/connection-pooling)
