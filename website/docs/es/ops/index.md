---
sidebar_position: 1
sidebar_label: "Descripción general"
title: "@xec-sh/ops — Biblioteca de operaciones DevOps"
description: "Despliegues, pipelines, flujos de trabajo, comprobaciones de estado y descubrimiento como biblioteca"
slug: "/es/docs/ops"
locale: "es"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Usa Ops directamente en un programa de Node.js o importa las mismas funciones en un [comando de proyecto Xec](../guides/automation/workflow-design.md). Coloca las entradas del proyecto en el llamador y comparte la implementación entre repositorios.

## Instalación {#installation}

Configura el [registro del proyecto](../introduction/installation.md#project-installation) para pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Módulos {#modules}

| Módulo | Propósito | Punto de entrada |
|--------|---------|-----------|
| [Deploy](./deploy) | Despliegue con estrategias y reversión | `Deployer` |
| [Pipeline](./pipeline) | Pipeline de CI/CD con compilaciones matriciales | `Pipeline` |
| [Workflow](./workflow) | Orquestación de tareas basada en DAG | `Workflow` |
| [Health](./health) | Comprobaciones de estado HTTP/TCP/comandos | `HealthChecker` |
| [Discovery](./discovery) | Descubrimiento de infraestructura Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Prepara paquetes inmutables y concilia la publicación | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Comprueba un sitio compilado frente a un contrato de rutas | `@xec-sh/ops/site` |
| [Auditoría de dependencias](#design-principles) | Comprueba cada documento del archivo de bloqueo de pnpm frente a OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Políticas de reintento con retroceso exponencial | `RetryPolicy` |
| [Config](./config) | Gestión de la configuración | `ConfigurationManager` |
| [Secrets](./secrets) | Almacenamiento cifrado de secretos | `SecretManager` |

## Ejemplo rápido {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Para operaciones remotas, vincula explícitamente un ejecutor SSH, Docker o Kubernetes. Los nombres de objetivos de despliegue son etiquetas; no convierten un ejecutor local en una conexión remota. Consulta [vinculación de objetivos de despliegue](./deploy.md).

## Reutilizar operaciones del proyecto {#design-principles}

Usa una [tarea](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) para una secuencia fija. Cuando varios repositorios necesiten la misma validación, llama a su API pública desde un comando del proyecto. Por ejemplo, esta comprobación en línea lee el archivo de bloqueo de pnpm confirmado desde el directorio de trabajo.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

La auditoría incluye el gestor de paquetes y los paquetes de plataforma, incluso cuando la máquina actual no los instaló. Envía nombres y versiones de paquetes a OSV. Confirma que esto está permitido para los nombres de paquetes privados. Los hallazgos, una respuesta incompleta o un error de red rechazan la operación. En la copia de trabajo de Xec, `pnpm exec xec verify --audit` ejecuta esta comprobación.

El [ejemplo del sitio](../guides/automation/workflow-design.md) comprueba el HTML generado sin conexión. Para una publicación de espacio de trabajo de pnpm, declara el flujo de trabajo y la política de archivos una vez con [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) de `@xec-sh/cli/release`. Su implementación utiliza las mismas API de publicación de Ops.

## Cachés de compilación locales compartidas {#shared-local-build-caches}

`withKernelFileLock` serializa procesos usando el mismo archivo de bloqueo local. Admite macOS con `lockf` y Linux con `flock`. Otras plataformas reciben un error explícito.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

El directorio padre debe pertenecer al usuario actual y tener permisos privados. Se rechazan los enlaces simbólicos, los archivos de bloqueo con enlaces duros y los archivos en los que puedan escribir otros usuarios. El tiempo de espera de adquisición se proporciona en segundos. Cero solicita un intento inmediato.

El descriptor de archivo abierto mantiene el bloqueo hasta que se resuelve el callback. La terminación del proceso lo libera en el núcleo. Mantén el archivo de bloqueo en su sitio entre operaciones para que cada participante adquiera el mismo inodo. El resultado y el fallo del callback se propagan al llamador.


## Utilidades de script {#script-utilities}

Los scripts de Xec reciben las mismas utilidades expuestas por `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

A partir de 0.12.0, `which` es asíncrono. Utiliza el motor de ejecución compartido y devuelve `null` solo cuando la ausencia está confirmada. Los fallos de ejecución y de transporte se propagan. `ps` también informa a su llamador de los fallos de comandos y de análisis.

`parseArgs` conserva los argumentos posicionales en `_`, los valores que contienen `=`, los valores numéricos negativos y los argumentos posteriores a `--`. Su diccionario no tiene prototipo de objeto. El nombre de opción `_` está reservado para los posicionales. Para un esquema de opciones declarado y grupos de opciones cortas, utiliza `util.parseArgs` de Node.
