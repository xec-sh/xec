---
title: "Agregación de registros"
description: "Inspeccione y correlacione registros mediante los destinos configurados en Xec"
slug: "/es/docs/recipes/maintenance/log-aggregation"
locale: "es"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Agregación de registros {#log-aggregation}

## Problema {#problem}

Un incidente puede abarcar archivos locales, hosts SSH, contenedores Docker y pods de Kubernetes. Los operadores necesitan una selección explícita de fuentes y marcas de tiempo útiles sin reconstruir el sistema de registro de la aplicación dentro de un script de despliegue.

## Solución {#solution}

Utilice el comando `logs` de Xec para la inspección. Un servicio recopilador y un almacenamiento configurados por separado son responsables de la entrega duradera, la retención y las alertas. Visualizar un flujo no demuestra que cada registro haya llegado al almacenamiento duradero.

## Ejemplo rápido {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Recetas completas de agregación de registros {#complete-log-aggregation-recipes}

### Configuración {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Aprovisione las credenciales de destino y los permisos de lectura por separado. Los comandos de registro de Docker y Kubernetes se ejecutan en el controlador que dispone del cliente correspondiente; no se ejecutan dentro del contenedor de destino.

### Agregación de registros de múltiples fuentes {#multi-source-log-aggregation}

Para una vista acotada de incidentes, utilice un patrón de destino entre comillas:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

La agregación ordena las marcas de tiempo reconocidas; no inventa sincronización de relojes. Las líneas sin una marca de tiempo reconocida permanecen asociadas a su fuente. La inspección multidestino conserva la salida exitosa y hace fallar el comando si alguna fuente seleccionada falla. Revise los diagnósticos de cada fuente antes de afirmar que la cobertura es completa.

Para un script estricto, espere un comando por cada fuente declarada. El fallo de un único destino rechaza el comando:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Para seguir las mismas fuentes, deje que el ciclo de vida de ejecución compartido controle los tres procesos CLI:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Configurar una pila de registro centralizada {#setup-centralized-logging-stack}

Mantenga una declaración de despliegue revisada en la aplicación. Fije las versiones de las imágenes del recopilador y del almacenamiento, restrinja las direcciones de escucha, configure la autenticación y defina allí las comprobaciones de estado y los volúmenes persistentes. Xec inicia y verifica esa declaración:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` verifica las comprobaciones de estado declaradas de los contenedores. Solo la sonda de entrega de la aplicación puede confirmar la ingesta de extremo a extremo; Xec no genera implícitamente ninguna configuración de ELK o Loki.

### Análisis de registros y alertas {#log-analysis-and-alerting}

Para un archivo NDJSON de aplicación ya capturado, valide cada registro antes de contarlo. Este ejemplo informa únicamente recuentos; no reenvía mensajes de registro potencialmente sensibles a otro servicio.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Los umbrales de alerta, las credenciales de notificación y la deduplicación pertenecen al sistema de monitorización. Un archivo malformado hace fallar este análisis en lugar de reducir silenciosamente el recuento de errores observado.

## Ejemplos de uso {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Buenas prácticas {#best-practices}

- Utilice registros de aplicación estructurados con fuente, marca de tiempo e identificador de correlación.
- Distinga la marca de tiempo del evento de la hora de ingesta y registre la incertidumbre del reloj.
- Mantenga las políticas de retención y censura en el recopilador o almacén, no en limpiezas improvisadas de shell.
- Verifique la entrega usando una sonda única antes de aceptar un despliegue de registro.
- Acote las consultas de incidentes y restrinja el acceso de lectura a los registros.

## Solución de problemas {#troubleshooting}

### Alto volumen de registros {#high-log-volume}

Inspeccione la contrapresión del recopilador, el retraso de ingesta y el uso de disco. Cambie el nivel de registro de la aplicación mediante su configuración admitida. No comprima ni elimine archivos que aún pertenezcan a un escritor en ejecución.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Registros faltantes {#missing-logs}

Compruebe primero una fuente concreta por nombre, luego el recopilador y finalmente la consulta al almacenamiento. Una fuente fallida, una marca de tiempo no válida y una consulta exitosa vacía son observaciones distintas. Conserve esa distinción en los informes de incidentes.

## Temas relacionados {#related-topics}

- [Comprobaciones de estado](health-checks.md)
- [Copia de seguridad y restauración](backup-restore.md)
- [Integración con GitHub Actions](../integration/github-actions.md)
