---
title: "Flujos de trabajo de desarrollo con recarga en caliente"
description: "Implementa flujos de trabajo de recarga en caliente y desarrollo en vivo con Xec"
slug: "/es/docs/recipes/development/hot-reload"
locale: "es"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Flujos de trabajo de desarrollo con recarga en caliente {#hot-reload-development-workflows}

## Problema {#problem}

Configurar flujos de trabajo de desarrollo eficientes con recompilación automática, reemplazo de módulos en caliente y recarga sincronizada del navegador entre múltiples servicios y entornos.

## Solución {#solution}

Xec proporciona capacidades integradas de observación de archivos y ejecución de comandos, mientras que el servidor de desarrollo seleccionado gestiona el HMR y los reinicios del backend. Usa el observador compartido de Xec para pasos de compilación adicionales en lugar de introducir un segundo observador o protocolo de recarga.

## Ejemplo rápido {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Recetas completas de recarga en caliente {#complete-hot-reload-recipes}

### Configuración {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Servidor de desarrollo full-stack {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Recarga en caliente para desarrollo móvil {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Ejemplos de uso {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## Mejores prácticas {#best-practices}

1. **Usa la observación de archivos de forma eficiente** con patrones de exclusión adecuados
2. **Aplica debounce a los cambios rápidos** para evitar recompilaciones excesivas
3. **Implementa un apagado elegante** para todos los procesos
4. **Usa reemplazo de módulos en caliente** cuando sea posible
5. **Separa los procesos de compilación y de servicio**
6. **Supervisa el uso de memoria** durante sesiones largas de desarrollo
7. **Almacena dependencias en caché** para compilaciones más rápidas

## Solución de problemas {#troubleshooting}

### El puerto ya está en uso {#port-already-in-use}

Inspecciona el proceso que escucha y el puerto de servidor configurado. Detén únicamente el proceso de desarrollo del que seas propietario, o selecciona otro puerto mediante la configuración de ese servidor.

```bash
lsof -i :3000
```

### La recarga en caliente no funciona {#hot-reload-not-working}

Comprueba primero la salida del servidor de desarrollo. Confirma la ruta observada, los directorios ignorados y si la herramienta espera un reinicio completo o admite HMR. Usa el observador de Xec para archivos fuera del grafo de observación de ese framework; evita que dos herramientas recompilen el mismo directorio de salida.

## Temas relacionados {#related-topics}

- [Configuración de bases de datos](database-setup.md)
- [Simulación de APIs](api-mocking.md)
- [Generación de datos de prueba](test-data.md)
- [Desarrollo con Docker](../deployment/docker-deploy.md)
