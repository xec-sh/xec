---
title: "Pruebas de comandos"
description: "Verifica comandos dinámicos mediante Vitest, las API públicas de Xec y la CLI real"
slug: "/es/docs/commands/custom/command-testing"
locale: "es"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Pruebas de comandos {#command-testing}

Prueba la lógica de la aplicación con Vitest y luego invoca la CLI instalada para verificar
el descubrimiento, el análisis de argumentos, la salida y el código de estado de salida. `@xec-sh/testing` proporciona
fixtures desechables de SSH y Kubernetes y detección de binarios. No exporta simulacros (mocks) de comandos,
`createTestConfig`, `captureOutput` ni un ejecutor de pruebas de reemplazo.

## Referencia de implementación {#implementation-reference}

Las exportaciones públicas se encuentran en `packages/testing/src/index.ts`. El propio archivo
`apps/xec/test/globals-parity.test.ts` de la CLI muestra cómo probar el punto de entrada compilado.
Las aplicaciones deben probar su contrato público `.xec/commands` sin importar
clases privadas de comandos de la CLI.

## Arquitectura de pruebas {#testing-architecture}

### Estructura de las pruebas {#test-structure}

Configura el [registro del proyecto](../../introduction/installation.md#project-installation)
e instala el paquete auxiliar junto con su ejecutor Vitest requerido.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

El ejecutor requiere Node `^22.12.0 || ^24.0.0 || >=26.0.0`; ejecutar la CLI de Xec también
requiere Node 22.18 o superior. Coloca los ejemplos en archivos `*.test.ts` convencionales.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Pruebas unitarias {#unit-testing}

### Pruebas de la lógica de comandos {#testing-command-logic}

Mantén el análisis de argumentos y las reglas de negocio en funciones de la aplicación. Prueba su resultado
observable o error; evita copiar la implementación dentro de la aserción.

### Simulación de dependencias {#mocking-dependencies}

Inyecta una dependencia de la aplicación cuando sea necesario aislarla. Simula el contrato invocable
real en lugar de inventar métodos en `$` o en un destino falso de Xec.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Pruebas de integración {#integration-testing}

### Pruebas con ejecución real {#testing-with-real-execution}

`describeSSH` selecciona el fixture indicado, lo inicia cuando es necesario y registra
los hooks del ciclo de vida de Vitest. El siguiente ejemplo es una prueba de integración: requiere
Docker y utiliza el fixture `alpine-apk` del paquete auxiliar.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Pruebas con Docker {#testing-with-docker}

`dockerManager` gestiona los fixtures de contenedores SSH con nombre del paquete; no es un
constructor genérico `DockerTestContainer`. Para contenedores de aplicación, invoca la
API ordinaria de Docker de Xec y gestiona la propiedad exacta de los recursos creados por tu prueba.

Una suite deshabilitada o la falta de disponibilidad de Docker pueden hacer que `describeSSH` omita la ejecución. Revisa
los recuentos de pruebas omitidas del ejecutor: una prueba de integración omitida no es evidencia de que un
transporte funcione. `SKIP_SSH_DOCKER_TESTS=true` deshabilita explícitamente estos fixtures.
De forma predeterminada se conservan para reutilizarlos; `STOP_CONTAINERS_AFTER_TESTS=true` solicita
la limpieza de los fixtures iniciados por este gestor.

## Utilidades de prueba {#test-utilities}

### Auxiliares de configuración {#configuration-helpers}

Usa el tipo público `Configuration` para los fixtures de la aplicación. Escribe un archivo privado
`.xec/config.yaml` al ejercitar la CLI real y establece su directorio de trabajo en
ese proyecto privado. No apuntes la limpieza de fixtures hacia el proyecto activo de un desarrollador.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Destinos simulados {#mock-targets}

Prefiere el adaptador simulado público de Core para pruebas de políticas de ejecución y destinos aislados
reales para el comportamiento de transporte. Un simulacro no puede comprobar la verificación de claves de host SSH,
la cancelación remota ni la conservación de archivos reales.

### Captura de salida {#output-capture}

Captura la salida estándar y de error (stdout/stderr) de un proceso hijo en el límite de la CLI. Este ejemplo resuelve
la CLI instalada en el proyecto de prueba y ejecuta únicamente una expresión local:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Pruebas de errores {#error-testing}

### Pruebas de condiciones de error {#testing-error-conditions}

Verifica tanto el rechazo como su motivo. Para los fallos que devuelven intencionadamente
un `ExecutionResult`, inspecciona `exitCode`, `stderr` y `cause`. `.nothrow()` no
significa que el comando haya tenido éxito.

### Verificación del código de salida {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Pruebas de indicadores {#flag-testing}

### Pruebas de indicadores de comando {#testing-command-flags}

Ejercita el comando público con argumentos válidos, ausentes e inválidos. Comprueba
que `--help` describa las opciones registradas. Para `--dry-run`, verifica que el
efecto secundario previsto de la aplicación no haya ocurrido; imprimir un plan por sí solo no
demuestra que sea una ejecución de prueba en seco.

## Pruebas de rendimiento {#performance-testing}

### Pruebas de rendimiento de comandos {#testing-command-performance}

Mide ejecuciones repetidas con `performance.now()` en un benchmark aislado.
Evita umbrales estrictos de tiempo real en una suite de pruebas unitarias que se ejecuta de forma concurrente.

### Pruebas de uso de memoria {#memory-usage-testing}

Haz un seguimiento de la memoria durante una carga de trabajo sostenida y espera a que finalice la limpieza antes de comparar
los recursos retenidos. Una sola diferencia en `process.memoryUsage()` no demuestra una fuga de memoria.

## Cobertura de pruebas {#test-coverage}

### Requisitos de cobertura {#coverage-requirements}

Cubre casos de éxito, entradas rechazadas, fallos de comandos y cancelaciones. Las pruebas de transporte
también requieren una selección exacta de destinos, finalización de flujos y limpieza de los recursos propios.

### Informes de cobertura {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Configuración de cobertura {#coverage-configuration}

Usa una versión del proveedor de cobertura compatible con tu Vitest instalado. Mantén la cobertura
unitaria separada de la evidencia correspondiente al comportamiento real de SSH, Docker o Kubernetes.

## Mejores prácticas {#best-practices}

### Organización de pruebas {#test-organization}

Mantén los fixtures privados para cada ejecución de prueba y haz que todos los propietarios de procesos esperen su terminación.
Prueba la ruta pública estándar al menos una vez en lugar de llamar solo a código interno.

### Datos de prueba {#test-data}

Usa credenciales sintéticas y fixtures pequeños. Nunca reutilices bases de datos de producción,
secretos ni nombres de contenedores en una prueba de limpieza.

### Pruebas asíncronas {#async-testing}

Espera (`await`) cada operación y promesa de limpieza. Adjunta el manejo de rechazos a flujos
y procesos de larga duración de inmediato, no después de que finalice una operación no relacionada.

## Patrones comunes de prueba {#common-testing-patterns}

### Pruebas parametrizadas {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Pruebas de instantáneas {#snapshot-testing}

Crea instantáneas (snapshots) de planes visibles para el usuario o textos de ayuda estables. Excluye IDs aleatorios, marcas de tiempo y
secretos; verifica directamente los campos importantes de estado y destino.

### Patrones de espías y simulacros {#spy-and-mock-patterns}

Restaura los espías de Vitest después de cada prueba. Usa simulacros para verificar tu límite de integración
y conserva una prueba real de CLI o de transporte para el comportamiento que hay detrás.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

- `describe` o `it` indefinidos: impórtalos desde `vitest` en el archivo de prueba.
- Fixture ausente: inspecciona la disponibilidad de Docker y el motivo de omisión del ejecutor.
- Suite bloqueada: revisa flujos, procesos hijo y promesas de limpieza que no se hayan esperado con `await`.
- `@xec-sh/testing` importado fuera de un ejecutor: ejecuta el archivo con Vitest.

### Estrategias de depuración {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Temas relacionados {#related-topics}

- [Creación de comandos](./creating-commands.md)
- [Estructura de comandos](./command-structure.md)
- [Referencia de la CLI](../cli-reference.md)
