---
sidebar_position: 5
sidebar_label: "Ecosistema"
title: "El ecosistema Xec"
description: "Descripción general del ecosistema Xec: paquetes, arquitectura e integraciones"
slug: "/es/docs/introduction/ecosystem"
locale: "es"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# El ecosistema Xec {#the-xec-ecosystem}

Xec separa la ejecución de comandos, las conexiones SSH, las operaciones, la carga de scripts,
la interfaz de terminal y la infraestructura de pruebas en paquetes con responsables explícitos. La
CLI compone esas capacidades para la automatización de proyectos. Estos ejemplos usan
Xec 0.13.10. El paquete SSH se distribuyó por primera vez en la versión 0.13.0.

## Arquitectura {#architecture}

Los paquetes forman capas: una CLI ligera sobre la biblioteca de operaciones, que se construye sobre el motor de ejecución y los demás paquetes base. Las flechas apuntan desde cada paquete hacia aquello de lo que depende; `@xec-sh/testing` es independiente — lo utilizan únicamente las suites de pruebas.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Paquetes {#packages}

Configura el [registro del proyecto para pnpm 12](./installation.md#project-installation)
antes de usar estos ejemplos. La misma URL sirve a Xec y a las dependencias públicas.

### @xec-sh/core {#xec-shcore}
El motor de ejecución de shell. Úsalo para ejecutar comandos localmente, por SSH, en contenedores Docker o en pods de Kubernetes.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

El cliente SSH propio: confianza de host, criptografía, concesiones de conexión, canales,
SFTP y reenvío. Core delega estas mecánicas en él. Aplicaciones como
terminales y gestores de archivos pueden usarlo independientemente de la ejecución de comandos.
Consulta [la guía de la biblioteca SSH](../ssh/overview.md) y
[comparación con ssh2](../ssh/comparison.md) para ver la API de SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Este paquete opcional publica un archivo regular sincronizado en Linux x64 y arm64. `renameNoReplace` toma un identificador de directorio abierto y dos nombres en ese directorio. Un destino existente devuelve `EEXIST`. Una sincronización de directorio fallida informa que la publicación ya ocurrió. Quienes lo invocan pueden usar esa distinción para reconciliar un registro tras una interrupción.

`describeLinuxTree` registra un árbol fuente de confianza antes de la entrega. `linuxTreeVerifierPath` localiza el verificador estático independiente para x64 o arm64. Un administrador receptor puede verificar un árbol Linux completo preparado en staging antes de ejecutar un instalador. El verificador comprueba propiedad, permisos, contenido y enlaces simbólicos internos. Mantén el verificador fuera de la transferencia y autentícalo por separado.

### @xec-sh/ops {#xec-shops}
La biblioteca de operaciones DevOps. Úsala de forma independiente en cualquier proyecto — no requiere CLI.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
Componentes TUI para construir interfaces CLI — avisos interactivos, spinners, tablas y colores.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Carga de scripts, resolución de módulos, REPL y transformación de TypeScript.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Ayudantes de Vitest para entornos de prueba Docker/SSH/Kubernetes. Vitest 5.1 es una
dependencia peer obligatoria; ejecuta lo siguiente en un archivo `*.test.ts` con `pnpm exec vitest run`.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
La herramienta de línea de comandos xec — un envoltorio ligero sobre `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Cuándo usar qué paquete {#when-to-use-which-package}

| Caso de uso | Paquete |
|----------|---------|
| Canales SSH, transferencia de archivos y propiedad de conexiones | `@xec-sh/ssh` |
| Scripting de shell en TypeScript | `@xec-sh/core` |
| Biblioteca de automatización DevOps | `@xec-sh/ops` |
| Construcción de herramientas CLI | `@xec-sh/kit` |
| Carga de scripts y módulos | `@xec-sh/loader` |
| Infraestructura de pruebas | `@xec-sh/testing` |
| CLI lista para usar | `@xec-sh/cli` |

## Principios clave de diseño {#key-design-principles}

1. **Biblioteca primero** — Toda la funcionalidad está en bibliotecas (`core`, `ops`), la CLI es solo un envoltorio ligero
2. **Sin dependencia de proveedor** — Usa cualquier paquete de forma independiente
3. **Seguridad de tipos** — TypeScript completo con modo estricto, sin `any` en las APIs públicas
4. **Multi-entorno de ejecución** — Funciona en Node.js, Bun y Deno
5. **Componible** — Combina los paquetes según necesites
6. **Listo para producción** — Agrupación de conexiones, políticas de reintento, comprobaciones de salud y gestión de secretos
