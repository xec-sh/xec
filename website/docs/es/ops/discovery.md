---
sidebar_position: 6
sidebar_label: "Descubrimiento"
title: "Descubrimiento de infraestructura"
description: "Descubrimiento asíncrono acotado de contenedores Docker, pods de Kubernetes y objetivos TCP"
slug: "/es/docs/ops/discovery"
locale: "es"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Descubrimiento de infraestructura {#infrastructure-discovery}

`Discovery` lee los orígenes configurados y devuelve descripciones de objetivos tipadas. Ejecuta comandos locales de Docker y kubectl a través del motor de ejecución común de Xec, usando vectores literales de argumentos. No despliega recursos ni selecciona objetivos automáticamente para comandos posteriores.

## Uso {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Orígenes {#sources}

### Docker {#docker}

Las opciones son `label`, `name`, `status` (`running`, `exited` o `all`) y `network`. Se convierten en argumentos individuales de filtro de Docker. Solicitar contenedores salidos (`exited`) o todos (`all`) incluye los contenedores detenidos en la consulta.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Las opciones son `namespace`, `label`, `fieldSelector` y `context`. `Discovery` analiza la respuesta de la lista de pods y conserva el espacio de nombres, la identidad del pod, las etiquetas, la fase, el nodo y los nombres de los contenedores. Una respuesta mal formada es un fallo, no un clúster vacío.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` sondea la conectividad TCP a cada host explícito. El puerto predeterminado es 22 y el tiempo de espera por host es de dos segundos. No expande rangos CIDR, no realiza un handshake SSH, no autentica ni verifica una clave de host. Por lo tanto, un descubrimiento exitoso no demuestra que un comando SSH vaya a estar autorizado.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Personalizado {#custom}

Un origen personalizado recibe la señal de cancelación de la operación y devuelve `DiscoveredTarget[]`. Debe finalizar su trabajo y su limpieza antes de retornar.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Resultados agrupados {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Cancelación y fallos {#cancellation-and-failures}

`scan` y `scanGrouped` aceptan `timeout` (predeterminado 30 segundos), `signal`, `env` y `cwd`. El entorno puede seleccionar una instalación concreta de herramientas; `context` de Kubernetes selecciona explícitamente el clúster. Los comandos y sockets concluyen antes de que la operación retorne.

Los orígenes se ejecutan de forma concurrente. Si algún origen falla, el descubrimiento espera a todos los orígenes iniciados y rechaza la operación; inspecciona las causas del error. Un resultado exitoso vacío significa que los orígenes consultados no devolvieron objetivos coincidentes. Ya no oculta binarios faltantes, errores de permiso, salidas de comando distintas de cero ni JSON mal formado. Los orígenes personalizados deben cooperar con la señal proporcionada.

## Estructura del objetivo {#target-structure}

Cada objetivo contiene `id` y `type` (`docker`, `kubernetes`, `ssh` o `custom`). Dependiendo del origen también puede contener `host`, `port`, `container`, `pod`, `namespace`, `labels` y `meta`. Los valores de protocolo se conservan exactamente, incluidas las etiquetas; los errores y los eventos de diagnóstico se sanean por separado.
