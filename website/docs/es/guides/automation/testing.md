---
sidebar_position: 4
title: "Automatización de pruebas"
description: "Ejecuta pruebas focalizadas mediante tareas de Xec y verifica que los requisitos previos fallidos bloqueen acciones posteriores."
slug: "/es/docs/guides/automation/testing"
locale: "es"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Automatización de pruebas {#test-automation}

Un comando de prueba útil te permite reproducir un fallo localmente y le indica a CI cuándo detenerse. Prueba también la propia automatización. En particular, una comprobación fallida debe impedir que se ejecute su acción dependiente.

## Descripción general {#overview}

Elige la interfaz más pequeña que se ajuste al conjunto de pruebas.

| Necesidad | Responsable |
| --- | --- |
| Aserciones, fixtures, snapshots e informes de pruebas | El ejecutor de pruebas existente |
| Un comando con nombre o comprobaciones ordenadas | Una tarea en `.xec/config.yaml` |
| Opciones, un plan legible por máquina o un grafo de dependencias | Un comando de proyecto en `.xec/commands/` usando Ops |
| Versiones de entorno de ejecución, contenedores de servicio y retención de informes | El proveedor de CI |

## Automatización de pruebas unitarias {#unit-testing-automation}

### Ejecutor de pruebas básico {#basic-test-runner}

El [ejemplo de CI](./ci-cd-pipelines.md#simple-build-pipeline) define `ci:unit` y la tarea contenedora `ci`. En un proyecto con la CLI publicada instalada, ejecuta primero la suite que falla más pequeña y luego ejercita la ruta completa.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Si un paquete ya define su propio comando de pruebas unitarias, apunta la tarea a ese comando. Mantén la configuración del ejecutor de pruebas y la selección de archivos en un solo lugar.

### Gestor de suites de pruebas {#test-suite-manager}

Para un grafo de dependencias, prueba el resultado observable de un fallo. Con `@xec-sh/ops` en las dependencias de desarrollo del proyecto, guarda esto como `.xec/tests/gate.test.mjs`. Inicia un proceso real de Node que sale con el código 7 y comprueba que la función dependiente nunca se ejecute.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Agrega una tarea al mapeo `tasks` existente en `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

La prueba pasa cuando la canalización interna falla de la forma esperada. Elimina `dependsOn` en una copia desechable y confirma que la prueba detecta el error. Restáuralo antes de agregar `- task: test:automation` a los pasos de `ci`. Para comprobaciones en producción, propaga un resultado fallido de canalización al llamador. La [API de Pipeline](../../ops/pipeline.md) también documenta la cancelación y los observadores.

## Pruebas de integración {#integration-testing}

### Pruebas de API {#api-testing}

Inicia una instancia desechable en un puerto único. Espera la identidad de servicio esperada y su disponibilidad con una fecha límite. Ejercita una solicitud pública, verifica su respuesta y comprueba cualquier efecto persistido mediante una segunda solicitud. Que un puerto acepte conexiones solo demuestra que algo está escuchando.

### Pruebas de bases de datos {#database-testing}

Asigna a cada worker una base de datos o esquema propio. Ejecuta las migraciones reales y ejercita una transacción a través del mismo controlador usado por la aplicación. Para una escritura reintentada, comprueba el recuento final de filas y sus valores. Registra una base de datos faltante como requisito no cumplido cuando el trabajo promete cobertura de integración.

## Pruebas de extremo a extremo {#end-to-end-testing}

### Pruebas de navegador con Playwright {#browser-testing-with-playwright}

Compila una vez, comprueba las rutas generadas y sirve esa misma salida al navegador. Prueba una URL directa, una recarga, la navegación en el cliente y el foco del teclado. Incluye una comprobación previa a la hidratación si el producto promete contenido renderizado en servidor.

La tarea `docs:build` del repositorio de Xec ejecuta Lumen y la comprobación de rutas. Su flujo de trabajo del sitio web ejecuta después los ejemplos de CLI documentados y la suite de navegador. El trabajo de navegador aprovisiona Chromium explícitamente. Conserva una traza en caso de fallo y elimina credenciales y datos personales antes de compartirla.

### Pruebas móviles {#mobile-testing}

Prueba el viewport pequeño con entrada táctil y navegación por teclado. Incluye un menú abierto, un cambio de ruta y el regreso a la página anterior. Registra la cobertura en dispositivos físicos por separado de la emulación en navegador.

## Pruebas de rendimiento {#performance-testing}

### Pruebas de carga {#load-testing}

Mantén fijos el artefacto, la máquina, el conjunto de datos y la mezcla de solicitudes. Mide una línea base, calienta el servicio y luego ejecuta la misma carga de trabajo sobre el candidato. Separa las muestras en frío y en caliente. Informa juntos los recuentos de muestras, la tasa de errores, el rendimiento (throughput) y los percentiles de latencia.

### Pruebas de estrés {#stress-testing}

Usa un entorno aislado y define una condición de parada antes de aumentar la concurrencia. Comprueba cómo se recupera el servicio cuando el tráfico vuelve a la normalidad. Captura el uso de recursos y las solicitudes incompletas para que un menor rendimiento no parezca una mejora en latencia.

## Pruebas de seguridad {#security-testing}

### Análisis de vulnerabilidades {#vulnerability-scanning}

Ejecuta la auditoría de dependencias del proyecto contra el grafo bloqueado. Mantén el informe de auditoría vinculado al resumen criptográfico de su archivo de bloqueo. Registra los datos de avisos no disponibles como una comprobación incompleta. Una prueba de acceso denegado debe verificar que el registro protegido permaneció sin cambios además de comprobar la respuesta.

## Gestión de datos de prueba {#test-data-management}

### Generador de datos de prueba {#test-data-generator}

Mantén los datos sintéticos en fixtures del ejecutor. Registra la semilla y el identificador del worker con cada fallo. Si una prueba necesita que el tiempo avance, inyecta un reloj o usa los controles de tiempo del ejecutor. Mantén relojes reales para pruebas de plazos límite y cancelación.

## Pruebas continuas {#continuous-testing}

### Pruebas en modo vigilancia (Watch) {#watch-mode-testing}

Expón una tarea local separada para el comando watch del ejecutor de pruebas. CI necesita una invocación finita con un plazo límite. Un proceso watch que ha impreso un resultado aprobado sigue poseyendo recursos hasta que finaliza.

### Análisis de impacto de pruebas {#test-impact-analysis}

Usa el grafo de dependencias de la herramienta del espacio de trabajo para los paquetes afectados. Incluye a los dependientes de interfaces públicas modificadas. Un archivo de bloqueo, una configuración compartida o un cambio en la automatización pueden afectar a múltiples paquetes, así que ejecuta la suite más amplia cuando el conjunto afectado sea incierto.

## Informes de pruebas {#test-reporting}

### Informador integral de pruebas {#comprehensive-test-reporter}

Conserva el informe del ejecutor de pruebas para los detalles de aserciones y usa el resultado de la canalización para explicar qué etapas se ejecutaron.

| Campo | Interpretación |
| --- | --- |
| `status` | Estado general `success`, `failed` o `cancelled`. |
| `steps[].skipped` | Inspecciona la condición o el requisito previo fallido. Una omisión no aporta evidencia de prueba aprobada. |
| `steps[].continued` | Se permitió continuar a un paso fallido. Revísalo antes de aceptar el resultado. |
| `steps[].outputTruncated` | La salida conservada es parcial. Preserva un informe apropiado del ejecutor. |

## Mejores prácticas {#best-practices}

### 1. Aislamiento de pruebas {#1-test-isolation}

Crea recursos por ejecución y registra la limpieza tan pronto como se conozca la propiedad. Cierra los clientes antes de detener sus servicios. Expón los fallos de limpieza junto con el fallo original de la prueba.

### 2. Gestión de pruebas inestables (flaky) {#2-flaky-test-management}

Conserva el primer fallo, su semilla y las entradas exactas. Reintenta una comprobación de disponibilidad de solo lectura dentro de su plazo límite. Para una escritura con respuesta perdida, reconcilia la operación original antes de emitir otra solicitud.

### 3. Paralelización de pruebas {#3-test-parallelization}

Presupuesta workers entre capas. Dos trabajos de CI que ejecutan tres suites con cuatro workers cada una pueden usar 24 workers. Establece límites donde se programa el trabajo y mide las conexiones de base de datos, la memoria y la contención de disco.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

| Síntoma | Diagnóstico |
| --- | --- |
| Una acción dependiente se ejecutó tras un fallo | Comprueba sus nombres en `dependsOn` y cualquier ajuste `continueOnError`. |
| La tarea se queda colgada tras pasar las pruebas | Revisa el modo watch, sockets abiertos y hooks de desmontaje. |
| Una función con tiempo límite sigue ejecutándose | Pasa `ctx.signal` a la operación esperada con `await` y espera la limpieza. Los pasos de función requieren cooperación. |
| El navegador pasa frente a una salida antigua | Comprueba el directorio servido y la revisión del paso de compilación. |

## Próximos pasos {#next-steps}

- [Probar comandos de proyecto](../../commands/custom/command-testing.md)
- [Integración con GitHub Actions](../../recipes/integration/github-actions.md)
- [Ensayar un fallo de despliegue](./deployment.md#simple-file-based-deployment)

## Resumen {#summary}

Un informe de pruebas útil identifica la aserción fallida, el trabajo que se omitió y los recursos que aún requieren limpieza. Ejercita esa ruta de informes antes de confiar en ella para habilitar un despliegue.
