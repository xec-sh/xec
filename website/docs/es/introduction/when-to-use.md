---
sidebar_position: 4
sidebar_label: "Cuándo usar Xec"
title: "Cuándo usar Xec"
description: "Elija entre ejecución de comandos, scripts, tareas de proyecto y orquestación operativa"
slug: "/es/docs/introduction/when-to-use"
locale: "es"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Cuándo usar Xec {#when-to-use-xec}

Elija Xec cuando los comandos operativos necesiten una interfaz reutilizable e inspeccionable:
herramientas locales para desarrolladores, diagnósticos remotos, comprobaciones de contenedores, entrega de versiones
o una combinación de todo ello. Empiece por la capa más pequeña que cubra su necesidad.

## Elija su punto de entrada {#choose-your-entry-point}

| Necesidad | Empiece aquí | Límite |
| --- | --- | --- |
| Ejecutar una observación remota | [`xec on` / `xec in`](../commands/overview.md) | El destino y el comando ya deben tener sentido por sí mismos. |
| Analizar salida y tomar decisiones | [Script TypeScript](./quick-start.md) | Valide las entradas y gestione la limpieza de forma explícita. |
| Ejecutar comandos dentro de un servicio o herramienta | [`@xec-sh/core`](../core/execution-engine/overview.md) | No requiere globales de CLI ni configuración de tareas. |
| Nombrar acciones repetibles del proyecto | [Tareas YAML](../configuration/tasks/overview.md) | Ejecución simple, sin programación duradera ni reversión automática. |
| Dar a humanos y agentes opciones y ayuda estructuradas | [Comandos dinámicos](../commands/custom/creating-commands.md) | El código del comando controla la política y la validación. |
| Coordinar dependencias o ejecuciones en matriz | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Revise el contrato de caché, cancelación y reintentos de la API elegida. |
| Publicar artefactos npm ya aceptados | [Flujo de lanzamiento](../ops/release.md) | La preparación, la aceptación y la publicación permanecen separadas. |
| Construir una interfaz de terminal | [Kit](../kit/index.md) | La interfaz de usuario acompaña a la misma API operativa subyacente. |

## Automatización local de proyectos {#development-tooling}

Use un CLI fijado en el proyecto para ofrecer a cada desarrollador y a CI los mismos comandos.
Las tareas pueden nombrar una compilación o una comprobación; TypeScript puede manejar rutas, analizar JSON o
combinar resultados. No necesita infraestructura remota para aprovecharlo.

Si Turbo ya gestiona un grafo de paquetes y su caché, manténgalo allí. Una tarea de Xec
puede invocar a Turbo; añadir un planificador alternativo de dependencias de paquetes
introduciría fuentes de verdad en conflicto.

## Diagnósticos remotos y mantenimiento {#system-administration}

Use destinos explícitos, cuentas con privilegios mínimos y concurrencia acotada. Una
inspección de solo lectura es un primer flujo útil antes de añadir mutaciones.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Esto asume Node y la utilidad POSIX `df` en ese host. Seleccionar SSH cambia
la ubicación de ejecución; no hace que las rutas o programas locales estén disponibles allí.

## Contenedores y entornos de prueba {#container-management}

Core resulta útil cuando una prueba es propietaria de un contenedor efímero o necesita ejecutarse en
uno existente. Use [Pruebas](../guides/automation/testing.md) para fixtures desechables
cuando sus helpers se ajusten. Distinga el sistema de archivos del contenedor del del host,
y no confunda los comandos de aplicación con la gestión del demonio de Docker.

Un despliegue de aplicación en vivo sigue necesitando un responsable de ciclo de vida, criterios de disponibilidad
y una política de recuperación. Un `docker exec` exitoso es solo una observación.

## CI, lanzamientos y flujos de agentes {#cicd-pipelines}

Exponga el mismo comando de proyecto a personas, CI y agentes. Mantenga la validación y las
comprobaciones de estado en la propia operación, con entradas estructuradas y resultados
inspeccionables. Un agente no debería reconstruir una secuencia no publicada de comandos de shell
para realizar un lanzamiento normal.

Un flujo de trabajo de producción debe distinguir la preparación de la activación, identificar
artefactos exactos, conservar entradas para reversión y reconciliar efectos remotos inciertos
antes de reintentar. Esas garantías provienen de la implementación del flujo de trabajo,
no de envolver comandos arbitrarios en una tarea llamada `deploy`.

## Cuándo es necesario otro responsable {#when-not-to-use-xec}

- **Estado deseado de la infraestructura:** use un sistema de aprovisionamiento o configuración;
  orqueste su interfaz pública desde Xec cuando sea útil.
- **Supervisión de aplicaciones de larga duración:** use Omnitron o el gestor de servicios
  de la plataforma para políticas de reinicio y propiedad persistente del ciclo de vida.
- **Trabajos distribuidos duraderos:** use un planificador que registre y recupere trabajos
  ante fallos de procesos o máquinas. La clave `schedule:` en YAML no ofrece esto en 0.12.0.
- **Cómputo en tiempo real estricto o en proceso:** mantenga el trabajo sensible a la latencia o intensivo
  en datos en su entorno de ejecución adecuado. Xec puede coordinarlo en la frontera del proceso.
- **Un comando de shell trivial y puntual:** puede no requerir herramientas adicionales.

Estos límites no excluyen a Xec de scripts locales ni del backend de una
aplicación. Importar Core es independiente de elegir un framework de interfaz o un supervisor.

## Rendimiento y seguridad {#performance-considerations}

Mida por separado el arranque, el establecimiento de conexión, el tiempo del comando y la limpieza. Reutilice
las conexiones dentro de su propietario, acote la concurrencia y evite repetir compilaciones
cuyas entradas y salidas aceptadas no hayan cambiado. No existe una cifra universal de
latencia o memoria válida para cada host y destino.

El escapado de plantillas etiquetadas protege la construcción de argumentos, no la autorización.
Trate los módulos de comandos del proyecto y el texto de shell en YAML como código. Mantenga las credenciales fuera
de argumentos y diagnósticos, verifique las claves de host SSH y restrinja la cuenta
de destino. No use la ejecución de scripts ni `--dry-run` como un sandbox de seguridad.

## Véase también {#see-also}

- [Diseñar un flujo de trabajo de proyecto](../guides/automation/workflow-design.md).
- [Conceptos básicos](./core-concepts.md).
- [Comparación con otras herramientas](./comparison.md).
- [Capacidades de tareas y limitaciones publicadas](../configuration/tasks/overview.md).
