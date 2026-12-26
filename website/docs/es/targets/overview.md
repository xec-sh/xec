---
sidebar_position: 1
title: "Resumen de destinos"
description: "Una única API de ejecución para shells locales, hosts SSH, contenedores Docker y pods de Kubernetes"
slug: "/es/docs/targets/overview"
locale: "es"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Resumen de destinos {#targets-overview}

Un destino es el lugar donde se ejecuta un comando. Xec incluye cuatro: la máquina local, hosts SSH, contenedores Docker y pods de Kubernetes. Los cuatro se encuentran detrás de la misma API de literales de plantilla, por lo que el código que ejecuta un comando no cambia cuando cambia el lugar donde se ejecuta.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Cada destino se implementa como un adaptador en `@xec-sh/core`. Los adaptadores se cargan de forma diferida — un script que nunca toca Kubernetes jamás paga el costo del adaptador de Kubernetes.

## Los cuatro destinos {#the-four-targets}

### [Local](./local/overview.md) {#local}

El predeterminado. Los comandos se ejecutan en la máquina que ejecuta el script mediante la API compartida `node:child_process` en Node, Bun y Deno — sin necesidad de configuración. La sección cubre la [selección de shell](./local/shell-config.md) y la [solución de problemas](./local/troubleshooting.md) de la ejecución local.

### [SSH](./ssh/overview.md) {#ssh}

Los comandos se ejecutan en hosts remotos sobre conexiones agrupadas administradas por `@xec-sh/ssh`. La sección cubre la [configuración de conexiones](./ssh/connection-config.md), [autenticación](./ssh/authentication.md), [sudo y seguridad](./ssh/sudo-security.md), [túneles](./ssh/tunneling.md) y [operaciones por lotes](./ssh/batch-operations.md) en múltiples hosts.

### [Docker](./docker/overview.md) {#docker}

Los comandos se ejecutan dentro de contenedores invocando su CLI local `docker` — ya sea `exec` en un contenedor en ejecución o un `run` efímero a partir de una imagen. La sección cubre la [API del ciclo de vida de contenedores](./docker/container-lifecycle.md), la [integración con Compose](./docker/compose-integration.md), los [volúmenes](./docker/volume-management.md) y las [redes](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Los comandos se ejecutan dentro de pods mediante `kubectl exec`, con segmentación por espacio de nombres, contenedor y contexto de kubeconfig. La sección cubre la [ejecución en pods](./kubernetes/pod-execution.md), [pods multicontenedor](./kubernetes/multi-container.md), [reenvío de puertos](./kubernetes/port-forwarding.md), [transmisión de registros](./kubernetes/log-streaming.md) y [operaciones con archivos](./kubernetes/file-operations.md).

## Qué se mantiene igual entre destinos {#what-stays-the-same-across-targets}

Cada destino devuelve el mismo `ExecutionResult` — `stdout`, `stderr`, `exitCode` y `ok` — y lanza un error de la misma manera cuando falla, a menos que usted decida lo contrario:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Cada contexto de destino acepta la misma configuración encadenable antes de que el comando se ejecute:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Los valores interpolados en la plantilla se escapan para el shell del destino en todos los adaptadores. `$.transfer.copy` mueve archivos entre destinos locales, SSH y Docker (Kubernetes tiene sus propias [operaciones con archivos](./kubernetes/file-operations.md) basadas en `kubectl cp`). Como la interfaz es uniforme, una función que recibe un motor se ejecuta sin cambios sobre cualquiera de los cuatro — [Trabajar entre entornos](../guides/infrastructure/multi-environment.md) parte exactamente de eso para cubrir despliegues en múltiples hosts, reintentos y pipelines entre destinos.

## Destinos en el CLI {#targets-in-the-cli}

Los scripts eligen un destino en código, como se vio arriba. El CLI elige uno desde `.xec/config.yaml`, donde los destinos con nombre contienen los detalles de conexión:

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

[Configuración de destinos](../configuration/targets/overview.md) documenta el esquema YAML completo para cada tipo de destino.
