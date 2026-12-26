---
sidebar_position: 1
title: "Panoramica dei target"
description: "Una sola API di esecuzione per shell locali, host SSH, container Docker e pod Kubernetes"
slug: "/it/docs/targets/overview"
locale: "it"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Panoramica dei target {#targets-overview}

Un target è il luogo in cui viene eseguito un comando. Xec ne include quattro: la macchina locale, host SSH, container Docker e pod Kubernetes. Tutti e quattro si trovano dietro la stessa API basata su template literal, quindi il codice che esegue un comando non cambia quando cambia il luogo in cui viene eseguito.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Ogni target è implementato come adattatore in `@xec-sh/core`. Gli adattatori vengono caricati in modo lazy — uno script che non tocca mai Kubernetes non paga mai il costo dell'adattatore Kubernetes.

## I quattro target {#the-four-targets}

### [Locale](./local/overview.md) {#local}

L'impostazione predefinita. I comandi vengono eseguiti sulla macchina che esegue lo script tramite l'API condivisa `node:child_process` su Node, Bun e Deno — nessuna configurazione richiesta. La sezione tratta la [selezione della shell](./local/shell-config.md) e la [risoluzione dei problemi](./local/troubleshooting.md) dell'esecuzione locale.

### [SSH](./ssh/overview.md) {#ssh}

I comandi vengono eseguiti su host remoti attraverso connessioni in pool gestite da `@xec-sh/ssh`. La sezione tratta la [configurazione della connessione](./ssh/connection-config.md), l'[autenticazione](./ssh/authentication.md), [sudo e sicurezza](./ssh/sudo-security.md), il [tunnelling](./ssh/tunneling.md) e le [operazioni in batch](./ssh/batch-operations.md) su molti host.

### [Docker](./docker/overview.md) {#docker}

I comandi vengono eseguiti all'interno dei container invocando la CLI `docker` locale — tramite `exec` in un container in esecuzione oppure un `run` effimero a partire da un'immagine. La sezione tratta l'[API del ciclo di vita dei container](./docker/container-lifecycle.md), l'[integrazione con Compose](./docker/compose-integration.md), i [volumi](./docker/volume-management.md) e il [networking](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

I comandi vengono eseguiti all'interno dei pod tramite `kubectl exec`, con targeting per namespace, container e contesto kubeconfig. La sezione tratta l'[esecuzione nei pod](./kubernetes/pod-execution.md), i [pod multi-container](./kubernetes/multi-container.md), il [port forwarding](./kubernetes/port-forwarding.md), lo [streaming dei log](./kubernetes/log-streaming.md) e le [operazioni sui file](./kubernetes/file-operations.md).

## Cosa resta invariato tra i target {#what-stays-the-same-across-targets}

Ogni target restituisce lo stesso `ExecutionResult` — `stdout`, `stderr`, `exitCode` e `ok` — e lancia un'eccezione allo stesso modo in caso di errore, a meno che non si scelga diversamente:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Ogni contesto di target accetta la stessa configurazione concatenabile prima dell'esecuzione del comando:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

I valori interpolati nel template vengono sottoposti a escape per la shell del target su ogni adattatore. `$.transfer.copy` sposta i file tra target locali, SSH e Docker (Kubernetes ha le proprie [operazioni sui file](./kubernetes/file-operations.md) basate su `kubectl cp`). Poiché l'interfaccia è uniforme, una funzione che accetta un motore funziona invariata su qualsiasi dei quattro target — [Lavorare tra ambienti diversi](../guides/infrastructure/multi-environment.md) si basa proprio su questo per trattare rollout multi-host, tentativi ripetuti e pipeline cross-target.

## I target nella CLI {#targets-in-the-cli}

Gli script scelgono un target nel codice, come sopra. La CLI ne sceglie uno da `.xec/config.yaml`, dove i target con nome contengono i dettagli di connessione:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[Configurazione dei target](../configuration/targets/overview.md) documenta lo schema YAML completo per ogni tipo di target.
