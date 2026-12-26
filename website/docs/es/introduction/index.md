---
sidebar_position: 1
title: "Introducción"
description: "Elija la CLI de Xec, la API de ejecución en TypeScript, tareas o la orquestación para su flujo de trabajo"
slug: "/es/docs/introduction"
locale: "es"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec convierte los comandos operativos en flujos de trabajo reutilizables en TypeScript. Ejecute una comprobación local, inspeccione varios hosts SSH, ejecute dentro de un contenedor o proporcione a un proyecto su propia CLI. La misma API de ejecución transporta la salida, el estado de salida y los errores entre estos destinos; la shell, los permisos y las herramientas instaladas del destino siguen siendo relevantes.

## Elija un punto de entrada {#choose-an-entry-point}

| Su tarea | Utilice | Por qué |
| --- | --- | --- |
| Ejecutar un comando en un host, contenedor o pod | [Comandos integrados de la CLI](../commands/overview.md) | Seleccione un destino sin escribir un programa. |
| Combinar comandos con análisis, condiciones o limpieza | [Scripts de TypeScript](./quick-start.md) | Utilice flujo de control habitual y resultados de ejecución tipados. |
| Ejecutar comandos dentro de una aplicación existente | [`@xec-sh/core`](../core/execution-engine/overview.md) | Importe la biblioteca sin adoptar la CLI. |
| Dar a un repositorio acciones repetibles con nombre | [Tareas YAML](../configuration/tasks/overview.md) | Mantenga los comandos y sus parámetros en la configuración del proyecto. |
| Ofrecer opciones, ayuda y una interfaz de operador deliberada | [Comandos dinámicos de proyecto](../commands/custom/creating-commands.md) | Registre comandos en `.xec/commands/`. |
| Coordinar un grafo de dependencias, matriz o publicación | [Ops](./ecosystem.md) | Componga el motor de ejecución mediante la API de orquestación propietaria. |
| Construir una aplicación de terminal | [Kit](../kit/index.md) | Reutilice avisos interactivos, progreso, formato e interacción de teclado. |

Son capas componibles. Un comando de proyecto puede invocar un pipeline de Ops, cuyos pasos utilizan Core. Una tarea puede invocar una herramienta existente de compilación de paquetes. No necesita una implementación separada para la terminal, CI y un agente de IA.

## Comience con una operación observable {#your-first-script}

En un proyecto con `@xec-sh/core` instalado, este script ESM informa de la revisión Git actual y los cambios sin confirmar:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Ejecute un archivo TypeScript mediante `xec run inspect.ts`, o importe Core en una aplicación TypeScript existente. La [guía de inicio rápido](./quick-start.md) proporciona la secuencia completa de instalación, archivo y comandos.

## Seleccione dónde se ejecuta un comando {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

La ejecución en Docker se realiza dentro de un contenedor; la ejecución en Kubernetes se realiza dentro de un pod. Comandos como `kubectl rollout` normalmente se ejecutan en la máquina del operador con sus credenciales de clúster, no dentro de un pod de aplicación. Consulte [destinos](../configuration/targets/overview.md) para conocer esos límites.

## Qué controla Xec {#-architecture}

Xec controla la construcción de comandos, los adaptadores de destino y los mecanismos de flujo de trabajo que elija usar. No infiere la política de despliegue de una aplicación a partir de comandos de shell. Un comando exitoso no demuestra por sí mismo que un servicio esté listo, que una copia de seguridad sea restaurable o que un despliegue pueda revertirse.

Mantenga la responsabilidad en el componente adecuado:

- Turbo u otra herramienta de compilación puede encargarse del grafo de dependencias de paquetes y la caché de compilación.
- Omnitron o un gestor de servicios puede encargarse del ciclo de vida de aplicaciones de larga duración.
- Un sistema de aprovisionamiento puede encargarse del estado deseado de la infraestructura.
- Xec puede orquestar estas herramientas y hacer visibles sus resultados mediante una única interfaz de proyecto.

Para un cambio crítico, defina su destino, estado previo esperado, comprobación de aceptación y comportamiento de recuperación en el flujo de trabajo. Reconcilie un resultado remoto incierto antes de repetir el efecto. Los tipos de TypeScript y los argumentos escapados ayudan; no sustituyen a la autorización ni a la verificación de estado.

## Lea la documentación por objetivo {#-next-steps}

- [Instalación](./installation.md) y [inicio rápido](./quick-start.md): ejecute un primer proyecto.
- [Conceptos clave](./core-concepts.md): comprenda la ejecución, los destinos y los resultados.
- [Cuándo usar Xec](./when-to-use.md): seleccione la capa y los límites adecuados.
- [Diseñar un flujo de trabajo de proyecto](../guides/automation/workflow-design.md): pase de un script a una interfaz de proyecto.
- [Ecosistema de paquetes](./ecosystem.md): elija las API que necesita su aplicación.
