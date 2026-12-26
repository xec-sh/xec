---
sidebar_position: 2
sidebar_label: "¿Qué es Xec?"
title: "¿Qué es Xec?"
description: "Un kit de herramientas en TypeScript para ejecución de comandos, CLIs de proyecto y flujos de trabajo operativos"
slug: "/es/docs/introduction/what-is-xec"
locale: "es"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# ¿Qué es Xec? {#what-is-xec}

Xec es un kit de herramientas en TypeScript para el trabajo alrededor de una aplicación: scripts, comandos de proyecto, interfaces de terminal, orquestación y lanzamientos. Su biblioteca Core ejecuta comandos localmente, por SSH, en contenedores Docker y en pods de Kubernetes mediante una única API.

## El problema que resuelve {#the-problem-xec-solves}

Un flujo de trabajo operativo suele comenzar como unos pocos comandos. Con el tiempo adquiere parámetros, múltiples destinos, análisis de salida, comprobaciones y recuperación. Mantener por separado fragmentos de shell, clientes SSH e implementaciones de CI hace que el comportamiento sea difícil de revisar y reutilizar.

Xec permite que ese flujo de trabajo viva en código ordinario y le otorga una interfaz pública de proyecto. La misma función puede servir a una acción de línea de comandos y a un llamador automatizado, con un destino y un resultado explícitos en lugar de un procedimiento exclusivo para agentes.

## Usa tanto como el proyecto necesite {#the-xec-solution}

| Capa | Responsabilidad |
| --- | --- |
| Biblioteca Core | Construir y ejecutar comandos; exponer salidas y fallos. |
| Scripts de CLI | Ejecutar automatización en TypeScript sin un paso separado de compilación de scripts. |
| Configuración/tareas | Nombrar entornos y acciones repetibles del proyecto. |
| Comandos dinámicos | Presentar argumentos, ayuda y decisiones del operador. |
| Ops | Componer canalizaciones, flujos de trabajo, despliegues y operaciones de lanzamiento. |
| Kit | Proporcionar una interfaz de terminal coherente. |

Un repositorio exclusivamente local puede beneficiarse de la interfaz de tareas de Xec y de los scripts en TypeScript. Tener múltiples destinos remotos no es un requisito previo. Por el contrario, una aplicación puede usar Core sin adoptar la configuración ni la CLI de Xec.

## Qué garantiza la API compartida —y qué no— {#core-concepts}

Las plantillas de comandos etiquetadas escapan los valores interpolados para el shell seleccionado. Los resultados de ejecución exponen el código de salida y la salida capturada. Los adaptadores de destino mantienen la ejecución local, SSH, Docker y Kubernetes detrás de una interfaz común.

El destino sigue determinando las herramientas disponibles, la sintaxis del shell, las rutas y los derechos de acceso. Los tipos no autorizan cambios de infraestructura. Un código de salida por sí solo no establece la disponibilidad ni la capacidad de recuperación de una aplicación. Las cadenas de shell cargadas desde YAML son texto ejecutable de confianza, no la API de plantillas etiquetadas.

## Dónde encajan otras herramientas {#when-should-you-use-xec}

Usa Xec para orquestar las herramientas que ya poseen el estado: una herramienta de compilación de paquetes para el grafo de compilación, un sistema de aprovisionamiento para la infraestructura deseada y un gestor de servicios como Omnitron para procesos de larga duración. El ejecutor de tareas de Xec no es un programador distribuido durable ni un supervisor de aplicaciones.

La [guía de casos de uso](./when-to-use.md) explica qué capa encaja en cada escenario. La [guía de inicio rápido](./quick-start.md) comienza con un script local y una configuración completa de tareas, sin asumir infraestructura de producción.

## Véase también {#see-also}

- [Inicio rápido](./quick-start.md).
- [Conceptos fundamentales](./core-concepts.md).
- [Ecosistema de paquetes](./ecosystem.md).
- [Diseñar un flujo de trabajo de proyecto](../guides/automation/workflow-design.md).
