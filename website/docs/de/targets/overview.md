---
sidebar_position: 1
title: "Zielübersicht"
description: "Eine Ausführungs-API für lokale Shells, SSH-Hosts, Docker-Container und Kubernetes-Pods"
slug: "/de/docs/targets/overview"
locale: "de"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Zielübersicht {#targets-overview}

Ein Ziel (Target) ist der Ort, an dem ein Befehl ausgeführt wird. Xec liefert vier mit: die lokale Maschine, SSH-Hosts, Docker-Container und Kubernetes-Pods. Alle vier stehen hinter derselben Template-Literal-API, sodass sich der Code zum Ausführen eines Befehls nicht ändert, wenn sich der Ausführungsort ändert.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Jedes Ziel ist als Adapter in `@xec-sh/core` implementiert. Adapter werden verzögert (lazy) geladen – ein Skript, das Kubernetes nie anfasst, zahlt auch niemals die Kosten für den Kubernetes-Adapter.

## Die vier Ziele {#the-four-targets}

### [Lokal](./local/overview.md) {#local}

Der Standard. Befehle laufen auf der Maschine, die das Skript ausführt, über die gemeinsame `node:child_process`-API unter Node, Bun und Deno – ganz ohne Konfiguration. Dieser Abschnitt behandelt [Shell-Auswahl](./local/shell-config.md) und [Fehlerbehebung](./local/troubleshooting.md) bei der lokalen Ausführung.

### [SSH](./ssh/overview.md) {#ssh}

Befehle laufen auf entfernten Hosts über gepoolte Verbindungen, die von `@xec-sh/ssh` verwaltet werden. Dieser Abschnitt behandelt [Verbindungskonfiguration](./ssh/connection-config.md), [Authentifizierung](./ssh/authentication.md), [Sudo und Sicherheit](./ssh/sudo-security.md), [Tunneling](./ssh/tunneling.md) und [Batch-Operationen](./ssh/batch-operations.md) über viele Hosts hinweg.

### [Docker](./docker/overview.md) {#docker}

Befehle laufen in Containern, indem Ihre lokale `docker`-CLI aufgerufen wird – entweder per `exec` in einem laufenden Container oder als ephemeres `run` aus einem Image. Dieser Abschnitt behandelt die [Container-Lebenszyklus-API](./docker/container-lifecycle.md), [Compose-Integration](./docker/compose-integration.md), [Volumes](./docker/volume-management.md) und [Netzwerk](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Befehle laufen in Pods über `kubectl exec`, mit gezielter Auswahl von Namespace, Container und Kubeconfig-Kontext. Dieser Abschnitt behandelt [Pod-Ausführung](./kubernetes/pod-execution.md), [Multi-Container-Pods](./kubernetes/multi-container.md), [Port-Forwarding](./kubernetes/port-forwarding.md), [Log-Streaming](./kubernetes/log-streaming.md) und [Dateioperationen](./kubernetes/file-operations.md).

## Was über Ziele hinweg gleich bleibt {#what-stays-the-same-across-targets}

Jedes Ziel liefert dasselbe `ExecutionResult` zurück – `stdout`, `stderr`, `exitCode` und `ok` – und wirft im Fehlerfall auf dieselbe Weise eine Ausnahme, sofern Sie dies nicht abwählen:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Jeder Zielkontext akzeptiert dieselbe verkettbare Konfiguration, bevor der Befehl ausgeführt wird:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Werte, die in das Template interpoliert werden, werden bei jedem Adapter für die Shell des jeweiligen Ziels maskiert. `$.transfer.copy` verschiebt Dateien zwischen lokalen, SSH- und Docker-Zielen (Kubernetes hat eigene [Dateioperationen](./kubernetes/file-operations.md) auf Basis von `kubectl cp`). Da die Oberfläche einheitlich ist, läuft eine Funktion, die eine Engine entgegennimmt, unverändert gegen jedes der vier Ziele – [Umgebungsübergreifend arbeiten](../guides/infrastructure/multi-environment.md) baut genau darauf auf und behandelt Multi-Host-Rollouts, Wiederholungsversuche und zielübergreifende Pipelines.

## Ziele in der CLI {#targets-in-the-cli}

Skripte wählen ein Ziel im Code aus, wie oben gezeigt. Die CLI wählt eines aus `.xec/config.yaml`, wo benannte Ziele die Verbindungsdetails enthalten:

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

[Zielkonfiguration](../configuration/targets/overview.md) dokumentiert das vollständige YAML-Schema für jeden Zieltyp.
