---
title: "Reenvío de puertos"
description: "Acceda a servicios remotos mediante reenvíos SSH y Kubernetes bajo su control"
slug: "/es/docs/core/execution-engine/features/port-forwarding"
locale: "es"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Reenvío de puertos {#port-forwarding}

Un reenvío expone un servicio remoto a través de un listener local. Un reenvío
inverso SSH expone un servicio local a través de un listener en el servidor SSH.
Conserve el identificador durante toda la operación y ciérrelo en `finally`.

## Descripción general {#overview}

- Los túneles locales SSH reenvían tráfico hacia un host y puerto remotos.
- Los túneles inversos SSH reenvían un listener remoto hacia un host y puerto locales.
- Los reenvíos de Kubernetes exponen un puerto específico de un pod mediante kubectl.

Use puertos asignados por el sistema operativo cuando el invocador pueda
consumir la dirección devuelta. La aplicación que utiliza el reenvío sigue siendo
responsable de la autenticación y disponibilidad del servicio.

## Reenvío de puertos SSH {#ssh-port-forwarding}

### Reenvío de puertos local {#local-port-forwarding}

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

El identificador devuelto expone `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` y `closed`. `open()` vuelve a abrir un túnel local
cerrado.

### Reenvío de puertos inverso {#reverse-port-forwarding}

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

El servicio local debe estar ya en ejecución. El listener remoto usa loopback de
forma predeterminada. Enlace otra dirección solo cuando la política de acceso
del despliegue requiera esa exposición.

## Reenvío de puertos en Kubernetes {#kubernetes-port-forwarding}

La API de pods espera a que kubectl informe que está listo antes de devolver el
identificador. Use el puerto devuelto, incluso al seleccionar un puerto dinámico.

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

Para un puerto local fijo, use `pod.portForward(8080, 3000, options)`. El
reenvío informa `localPort`, `remotePort`, `isOpen`, `open()` y `close()`.

## Múltiples reenvíos {#multiple-forwards}

Al abrir un lote, conserve los identificadores exitosos incluso si otra
apertura falla. Espere todos los resultados de apertura antes de limpiar para
que cualquier apertura tardía también se cierre.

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

La misma regla de propiedad se aplica a varios reenvíos de pods.

## Consideraciones de seguridad {#security-considerations}

Enlace los listeners a loopback, verifique las identidades de host SSH y fije
el contexto y el espacio de nombres de Kubernetes. El reenvío otorga acceso
mediante la autoridad de la cuenta SSH o de Kubernetes. Aplique también la
política de autenticación y autorización propia del servicio de destino.

## Casos de uso {#use-cases}

### Acceso a bases de datos {#database-access}

Use el cliente de base de datos a través del listener devuelto. Este ejemplo
asume que la autenticación de PostgreSQL está configurada para `psql` mediante
un archivo de contraseñas aprobado o un entorno de credenciales.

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

### Depuración de un pod remoto {#debugging-a-remote-pod}

Exponga el inspector del pod en un puerto local dinámico y manténgalo abierto
hasta que el operador termine. La aplicación debe haber habilitado su inspector
previamente.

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

## Qué no está soportado {#what-isnt-supported}

Estas API describen reenvíos individuales con destino fijo. El proxy SOCKS, la
selección de Kubernetes Service y la reconexión automática requieren contratos
adicionales. La reconexión cambia el transporte y puede invalidar sesiones de
cliente activas, por lo que las aplicaciones deben inspeccionar el resultado de
las solicitudes en curso antes de reanudar su trabajo.

## Manejo de errores {#error-handling}

Un fallo en la configuración rechaza la llamada de apertura. Después de la
configuración, los fallos pueden manifestarse a través de la solicitud del
cliente o de un transporte cerrado. Mantenga la operación de servicio y la
limpieza en un mismo ámbito esperado con `await` y conserve sus errores en los
diagnósticos de la aplicación.

### Selección automática de puertos {#automatic-port-selection}

Omita `localPort` en SSH o llame a `pod.portForwardDynamic(remotePort)` para que
el sistema operativo seleccione el listener. Lea el puerto real devuelto después
de que se resuelva la promesa de apertura. Un puerto fijo solicitado puede
fallar si está ocupado.

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

- Conserve cada identificador y espere `close()` en `finally`.
- Verifique el servicio de destino después de abrir el listener.
- Use los puertos devueltos en la configuración del cliente.
- Acote la configuración y las solicitudes del cliente con plazos límite explícitos.
- Registre los identificadores exitosos al abrir múltiples reenvíos de forma concurrente.

### Qué evitar ❌ {#donts-}

- Un listener listo no demuestra que la base de datos o la aplicación estén saludables.
- Un fallo de transporte no demuestra que una mutación en curso haya sido rechazada.
- Un fallo al abrir un lote no cierra los identificadores que ya tuvieron éxito.

## Detalles de implementación {#implementation-details}

El contexto SSH utiliza el adaptador SSH compartido. Kubernetes utiliza el ciclo
de vida común de procesos locales para kubectl y confirma que el reenvío está
listo a partir de su salida. Cada identificador es propietario del listener o
proceso que crea.

## Véase también {#see-also}

- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador de Kubernetes](/es/docs/core/execution-engine/adapters/k8s-adapter)
- [Agrupación de conexiones](/es/docs/core/execution-engine/features/connection-pooling)
