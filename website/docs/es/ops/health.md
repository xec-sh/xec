---
sidebar_position: 5
sidebar_label: "Comprobaciones de estado"
title: "Marco de comprobaciones de estado"
description: "Comprobaciones asíncronas de HTTP, TCP, comandos y personalizadas con cancelación explícita"
slug: "/es/docs/ops/health"
locale: "es"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Marco de comprobaciones de estado {#health-check-framework}

`HealthChecker` evalúa las observaciones declaradas y devuelve un resultado para cada comprobación. Las comprobaciones se ejecutan de forma concurrente por defecto; `run({ sequential: true })` las ejecuta en el orden de declaración.

## Uso {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Tipos de comprobación {#check-types}

### HTTP {#http}

`http(url, options)` compara el estado de la respuesta con `status` (200 por defecto). El campo opcional `contains` también verifica el cuerpo de la respuesta. `method`, `headers` y `body` se pasan a fetch. El tiempo de espera cubre las cabeceras de respuesta y la lectura del cuerpo; su valor por defecto es de diez segundos.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` informa si se puede establecer una conexión TCP. No autentica ni valida el protocolo del servicio. El socket se cierra antes de que la comprobación finalice. El tiempo de espera por defecto es de cinco segundos.

### Comando {#command}

`command(source, options)` acepta código de shell de confianza o un `Command` del núcleo con `args` literales. El comando utiliza el motor de ejecución asíncrono común de Xec. Su plazo máximo por defecto es de diez segundos.

Deben coincidir tanto `exitCode` (cero por defecto) como el parámetro opcional `contains`. Puede esperarse un estado distinto de cero, pero nunca omite el predicado de salida. Un comando cancelado o terminado por señal no se considera saludable. El predicado lee la salida exacta del protocolo; los mensajes de diagnóstico permanecen saneados.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Las opciones de comando también aceptan `env`, `cwd` y `signal`. Prefiera vectores de argumentos frente a cadenas de shell interpoladas cuando los valores provengan de la configuración o de los usuarios.

### Personalizada {#custom}

Una comprobación personalizada devuelve un booleano, o una cadena que indica un resultado saludable con ese mensaje. Recibe la señal de cancelación opcional de la ejecución. El trabajo asíncrono personalizado debe cooperar con la cancelación.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Esperar hasta que esté saludable {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

El sondeo utiliza un único plazo global que incluye las comprobaciones activas y los retardos de reintento. No realiza una comprobación adicional sin límite una vez vencido el plazo. La `signal` del llamador cancela el sondeo y los comandos activos. La cancelación rechaza la ejecución en lugar de hacerse pasar por una observación ordinaria de falta de salud.

## Estructura del informe {#report-structure}

El informe contiene `healthy`, `timestamp`, `duration` total, `checks` ordenados y un resumen con los recuentos de estados saludables y no saludables. Cada comprobación incluye `name`, `healthy`, `duration` y opcionalmente `message` o `error`. Un verificador vacío no tiene observaciones; declare las comprobaciones exigidas por su política de disponibilidad antes de tratar un informe como evidencia de disponibilidad.
