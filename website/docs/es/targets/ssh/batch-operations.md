---
sidebar_position: 5
title: "Operaciones SSH por lotes"
description: "Ejecución de comandos en múltiples hosts SSH"
slug: "/es/docs/targets/ssh/batch-operations"
locale: "es"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Operaciones SSH por lotes {#ssh-batch-operations}

## Descripción general {#overview}

No existe una API dedicada de tipo «ejecuta esto en N hosts». La ejecución en múltiples hosts es simplemente `Promise.all`/`Promise.allSettled` sobre una lista de contextos `$.ssh(host)`, o `xec on` de la CLI con un patrón de destino. (`$.batch()` existe pero no está relacionado: paraleliza un arreglo de cadenas de comandos u objetos `Command` contra un único destino, y devuelve una `Promise` directamente en lugar de poder invocarse como plantilla etiquetada — `$.batch(hosts)\`cmd\`` no funciona.)

## Ejecución en cada host {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` suele ser mejor opción que `Promise.allSettled` cuando solo quieres el resultado de cada host sin una promesa rechazada que desenvolver:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Limitación de concurrencia {#limiting-concurrency}

Ejecutar `Promise.all` sobre cientos de hosts abre esa misma cantidad de conexiones SSH a la vez. Divide el trabajo en bloques en su lugar:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Reintento en hosts fallidos {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` reintenta el comando de un solo host en caso de fallo (consulta [Descripción general de SSH](./overview.md)). Usa reintentos para operaciones cuyos efectos puedan repetirse de forma segura. Aquí `command` es un script de shell perteneciente a la aplicación. Para reintentar solo los hosts que fallaron en un lote, inspecciona cada resultado liquidado.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Ejecución secuencial / progresiva {#rolling--sequential-execution}

Para cambios que no deben aplicarse en todos los hosts a la vez, ejecuta en orden y detente ante el primer fallo:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Envuelve el cuerpo del bucle en `try`/`catch` si los hosts posteriores deben seguir ejecutándose después de que uno falle.

## Desde la CLI {#from-the-cli}

`xec on` ejecuta un comando contra uno o más hosts configurados. Un patrón de destino que contenga `*` o `{...}` se expande frente a `targets.hosts` de `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` se ejecuta entre los hosts coincidentes de forma concurrente (predeterminado máx. 10 concurrentes, configurable con `--max-concurrent`); sin él, los hosts se ejecutan de uno en uno. `--fail-fast` deja de lanzar nuevos hosts en cuanto uno ha fallado (los hosts que ya están en ejecución no se cancelan). Los patrones de destino coinciden con nombres de host — no existe selección basada en etiquetas.

## Documentación relacionada {#related-documentation}

- [Descripción general de SSH](./overview.md) - `.retry()` y otros métodos encadenados por comando
- [Configuración de conexión](./connection-config.md) - dimensionamiento del pool al distribuir hacia muchos hosts
- [Autenticación](./authentication.md) - credenciales por host
