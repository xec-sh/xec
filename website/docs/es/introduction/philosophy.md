---
sidebar_position: 3
sidebar_label: "Filosofía"
title: "Filosofía y principios de diseño"
description: "Decide qué corresponde a una prueba, una tarea o un comando y cómo manejar los fallos de ejecución."
slug: "/es/docs/introduction/philosophy"
locale: "es"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Filosofía y principios de diseño {#philosophy--design-principles}

Una tienda acepta muestras gratuitas pero rechaza centavos fraccionarios. ¿Dónde debe vivir esa regla? Ponla en la prueba del catálogo. Dale a la prueba un nombre estable con una tarea de Xec. Ahora desarrolladores e integración continua pueden ejecutar `xec run check` sin volver a implementar la regla.

## Filosofía central {#core-philosophy}

### Escribe una vez, ejecuta en cualquier lugar {#write-once-execute-anywhere}

Xec ofrece a los comandos locales, SSH, Docker y Kubernetes una API de ejecución común. El destino sigue determinando qué programas, archivos y permisos están disponibles. Para reproducir un resultado, lleva las mismas entradas y herramientas a cada destino.

## Principios de diseño {#design-principles}

### 1. Empieza pequeño {#1-simplicity-without-sacrifice}

Una tarea con nombre y un único `command` basta para ejecutar una prueba. Introduce TypeScript cuando la siguiente acción dependa del resultado.

### 2. Mantén los datos separados de los comandos {#2-safety-by-default}

Usa un array de argumentos para valores como nombres de archivo. Comprueba qué archivos puede seleccionar el invocador antes de pasarlos a un programa.

### 3. Compón herramientas existentes {#3-composability}

Deja que el ejecutor de pruebas informe las aserciones y la herramienta de compilación ordene los paquetes. Xec coordina las operaciones que cruzan esos límites.

### 4. Haz que las ejecuciones sean reproducibles {#4-predictable-behavior}

Guarda la tarea, la prueba y el archivo de bloqueo juntos en el repositorio. Documenta el directorio de trabajo y el runtime requerido.

### 5. Deja claro el siguiente paso {#5-developer-ergonomics}

Nombra la regla que falló y el elemento afectado. “Precio no válido para taza” indica al editor del catálogo dónde mirar.

### 6. Añade capacidades según sea necesario {#6-progressive-enhancement}

Añade un parámetro de tarea cuando la tienda incorpore un segundo catálogo. Añade un [comando personalizado](../commands/custom/creating-commands.md) cuando quienes lo invocan necesiten sus propias opciones y ayuda.

### 7. Detente ante fallos obligatorios {#7-fail-fast-fail-clearly}

Una comprobación de catálogo fallida debe impedir la publicación. Un informe opcional puede tener una política distinta. Haz visible esa elección en el punto de llamada.

### 8. Limpia los recursos propios {#8-resource-management}

Registra la limpieza cuando adquieras un recurso. Cierra un motor que sea tuyo después de que sus comandos finalicen. Deja un motor compartido a su propietario.

### 9. Reutiliza la interfaz pública {#9-extensibility}

Usa [Kit](../kit/index.md) para un selector de terminal y [Ops](../ops/pipeline.md) para pasos dependientes. Mantén las decisiones específicas del proyecto dentro del proyecto.

### 10. Mide antes de añadir concurrencia {#10-performance-consciousness}

Mide el tiempo de las comprobaciones individuales. Ejecuta juntas las comprobaciones independientes solo cuando dispongan de suficiente memoria y rutas de salida separadas.

## El enfoque de Xec {#the-xec-way}

### Elige el ejecutable {#think-in-commands-not-apis}

La [primera automatización](../guides/automation/first-automation.md) utiliza una tarea. Cuando una aplicación Node existente necesita ejecutar esa misma prueba, puede invocar a Core directamente. Este ejemplo independiente se ejecuta desde la raíz del proyecto con `@xec-sh/core` instalado.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Compón una operación a la vez {#compose-dont-complicate}

El ejemplo usa el ejecutable Node actual y el mismo archivo de prueba. La regla de negocio tiene una única implementación.

### Conoce los valores predeterminados {#trust-the-defaults}

Una salida distinta de cero rechaza el comando de forma predeterminada. Deja que ese rechazo se propague cuando quien llama requiere éxito.

### Maneja las salidas esperadas {#handle-errors-explicitly}

Si una herramienta documenta un código distinto de cero como respuesta esperada, usa `.nothrow()` e inspecciona el resultado. Maneja otros fallos por separado. Consulta [manejo de errores](../core/execution-engine/features/error-handling.md).

### Comprueba tipos y comportamiento {#leverage-type-safety}

TypeScript puede verificar las opciones que pasas a Core. Ejecuta el comando contra un fallo conocido para probar la política que construiste a su alrededor.

## Errores comunes {#anti-patterns-to-avoid}

### Dar el mismo trabajo a dos herramientas {#dont-fight-the-abstraction}

Si la integración continua repite los comandos de una tarea, una corrección local puede dejar atrás a la integración continua. Haz que la integración continua invoque directamente la tarea.

### Perder un fallo {#dont-ignore-errors}

Un bloque `catch` que registra un mensaje y retorna puede permitir que una publicación continúe después de una comprobación fallida. Preserva el fallo al añadir contexto.

### Empezar la limpieza demasiado pronto {#dont-assume-synchronous-behavior}

Una promesa rechazada puede dejar otro trabajo en ejecución. Espera a que cada proceso escritor finalice antes de eliminar su espacio de trabajo.

### Confiar en entradas arbitrarias {#dont-bypass-security-features}

Un programa puede tratar un nombre de archivo que empiece por `-` como una opción incluso cuando no se ejecuta ninguna shell. Valida las entradas y usa un marcador de fin de opciones donde el ejecutable lo admita.

## Conclusión {#conclusion}

Empieza con una [comprobación funcional](../guides/automation/first-automation.md). Usa la [guía de flujos de trabajo](../guides/automation/workflow-design.md) para decidir cuándo añadir un destino, un grafo de compilación o un paso de despliegue.
