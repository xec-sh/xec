---
title: "Instalación"
description: "Instale una CLI de proyecto reproducible o utilice las bibliotecas de Xec directamente"
slug: "/es/docs/introduction/installation"
locale: "es"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Instalación {#installation}

Para un repositorio compartido, instale la CLI como una dependencia de desarrollo exacta y
confirme el archivo de bloqueo del gestor de paquetes. Así, los ingenieros, la CI y los agentes
usarán la misma versión publicada. Una instalación global resulta útil para tareas puntuales en la terminal.

## Requisitos del sistema {#system-requirements}

- La **CLI requiere Node.js 22.18.0 o posterior**. Core y SSH requieren
  Node.js 20.19.0 o posterior; los requisitos mínimos de otras bibliotecas figuran en sus manifiestos; importar una biblioteca no reduce el requisito de la CLI.
- Linux, macOS y Windows son destinos compatibles. El flujo de trabajo principal actual de pruebas
  unitarias se ejecuta en Linux y Windows; eso no garantiza que cada destino nativo se pruebe en
  todos los sistemas operativos en cada ejecución de CI.
- Use npm o pnpm. Una copia de trabajo para contribuir utiliza la versión indicada en `packageManager`.
- SSH necesita un servidor accesible, credenciales y una política de claves de host. El paquete
  `@xec-sh/ssh` gestiona las conexiones sin necesidad de un cliente OpenSSH del sistema.
- Las operaciones de Docker requieren un daemon de Docker y la CLI de Docker accesibles. Las
  operaciones de Kubernetes requieren `kubectl`, un contexto y permisos de clúster adecuados.

La CLI carga TypeScript; ejecutarla no requiere una instalación global de `tsx` o
`ts-node`. La ejecución no implica comprobación de tipos: ejecute por separado la comprobación
de TypeScript de su proyecto.

## Instalación en un proyecto {#project-installation}

Comience en el directorio que contiene `package.json`. Para un proyecto nuevo, créelo
con `npm init -y`. Elija la configuración correspondiente a su gestor de paquetes.

El registro de Omnitron sirve `@xec-sh/*`, `@kysera/*` y `@omnitron-dev/*`
y actúa como proxy para dependencias públicas de terceros. Puede leer metadatos de
paquetes y descargar archivos comprimidos sin necesidad de cuenta ni token.

Si su proyecto también utiliza paquetes privados, mantenga sus ámbitos asignados a un
registro autorizado antes de cambiar el predeterminado.

Para npm, establezca el registro predeterminado y los tres ámbitos en el archivo `.npmrc` del proyecto.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Para pnpm 12, fusione esta entrada en `pnpm-workspace.yaml` en la raíz del proyecto.
La entrada `"@"` selecciona el registro predeterminado para las demás dependencias.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Confirme en el repositorio la configuración del proyecto sin tokens junto con su manifiesto y archivo de bloqueo.
Use los mismos archivos en la CI.

Estos ejemplos fijan la CLI en Xec 0.13.10. Seleccione una versión publicada
que cumpla con la política de dependencias de su proyecto. Instálela localmente con npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

O utilice pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Use `npm ci` o `pnpm install --frozen-lockfile` para reproducir la instalación.

Después de definir la [comprobación de catálogo](../guides/automation/first-automation.md),
puede mantener un punto de entrada `npm run check` existente. El ejecutable local
ya se encuentra en `PATH` dentro de los scripts del paquete.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Haga que la tarea llame directamente al ejecutor de pruebas. Llamar a `npm run check` dentro
de esta tarea volvería a iniciarla en bucle. Si todos los llamadores ya utilizan `xec run check`,
omita el alias. Use `pnpm exec xec inspect tasks` para descubrir las tareas configuradas y
`pnpm exec xec --help` para ver los comandos integrados y los comandos del proyecto.

Para [CI con pnpm bloqueado](../recipes/integration/github-actions.md#xec-action-setup),
confirme también un valor exacto de `packageManager` como `"pnpm@12.31.0"` en
`package.json`. Revise la entrada correspondiente del gestor de paquetes y los hashes de
archivo por plataforma en `pnpm-lock.yaml` antes de usar esa confirmación en los ejecutores.

## Instalación de bibliotecas {#package-overview}

Use la misma [configuración de registro del proyecto](#project-installation) para las bibliotecas.
Instale únicamente los paquetes que utilice su aplicación.

| Paquete | Responsabilidad |
| --- | --- |
| `@xec-sh/core` | Ejecución de comandos local, por SSH, Docker y Kubernetes |
| `@xec-sh/ssh` | Conexiones SSH, canales, SFTP y reenvío de puertos |
| `@xec-sh/linux-fs` | Publicación atómica de archivos sin reemplazo y verificación de árboles en Linux |
| `@xec-sh/ops` | Configuración, tareas, pipelines, flujos de trabajo y publicaciones |
| `@xec-sh/loader` | Carga de scripts/módulos y utilidades en tiempo de ejecución |
| `@xec-sh/kit` | Indicadores de terminal, progreso y formato |
| `@xec-sh/testing` | Fixtures desechables e integración con Vitest |
| `@xec-sh/cli` | El ejecutable `xec` y el descubrimiento de comandos del proyecto |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Para un proyecto ESM (`"type": "module"` en `package.json`), cree `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

La biblioteca no inyecta las variables globales de scripting de la CLI. Importe las API que utilice
su aplicación. Los asistentes de pruebas requieren una instalación compatible de Vitest; consulte las
dependencias pares declaradas de ese paquete antes de añadirlo.

## Instalación global {#global-installation-recommended}

Las instalaciones globales de npm ignoran el archivo `.npmrc` del proyecto. Establezca el registro para
este comando sin cambiar el valor predeterminado para otros proyectos.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Una CLI instalada globalmente puede diferir de la CLI fijada en un proyecto. Use
`npm exec -- xec` o `pnpm exec xec` dentro de un proyecto cuando la reproducibilidad sea importante.

## Comportamiento por plataforma {#platform-specific-setup}

La sintaxis del shell no es portable simplemente porque la API de ejecución sea compartida.
Por ejemplo, `cmd.exe` de Windows admite `&&`, pero usa `%NAME%` en lugar de la expansión
POSIX `$NAME`. Las utilidades POSIX no están instaladas automáticamente en Windows.
Use las API de Node.js para operaciones portables de archivos o seleccione un shell explícitamente
cuando su presencia forme parte del contrato de su entorno. Consulte
[scripts portables](./portable-scripts.md).

## Instalación en contenedores {#docker-installation}

Use una imagen de Node que cumpla con el requisito de la CLI. Este ejemplo asume un archivo
de bloqueo de proyecto que ya fija `@xec-sh/cli`, un archivo `inspect.ts` y un archivo `.npmrc`
de proyecto que contiene únicamente los ajustes del registro público mostrados arriba.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Mantenga los perfiles de usuario y las credenciales fuera del contexto de compilación. Si una
dependencia privada independiente necesita credenciales, monte un secreto de BuildKit dedicado
para el paso de instalación.

Un contenedor no obtiene automáticamente acceso al daemon de Docker ni al clúster. Conceda
esas capacidades solo cuando el flujo de trabajo las requiera.

## Instalación para contribuir {#development-installation}

La copia de trabajo de Xec ya incluye su
[configuración de registro](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Puede instalar y verificar el código fuente localmente sin credenciales.
Publicar requiere un [rol de publicador](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Instale Bun para Kit. Las compilaciones completas del espacio de trabajo también requieren Zig 0.15.2
para compilar los asistentes de Linux. El repositorio de desarrollo fija una versión publicada de Xec para sus
propios comandos de proyecto `.xec`. Compilar los paquetes candidatos prueba el producto en desarrollo;
no es un requisito previo para que la CLI publicada gestione el repositorio. Siga la
[guía de contribución](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) vigente del repositorio
para comprobaciones focalizadas.

## Verificación y resolución de problemas {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Si una instalación pública solicita credenciales o contacta con otro registro, inspeccione
las anulaciones de ámbito, las variables de entorno y las URL absolutas de archivo en el archivo de bloqueo.
Una sesión de usuario guardada también puede enviar credenciales obsoletas. Pruebe con un perfil de usuario limpio.
El siguiente comando lista las versiones disponibles sin instalar nada.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Si pnpm bloquea una nueva versión debido a su fecha de publicación, espere hasta que
cumpla con la política de antigüedad de versiones de su proyecto. Mantenga activas las comprobaciones de integridad.

Si falla el inicio, compruebe la versión de Node, el ejecutable resuelto y si
las dependencias locales se instalaron desde el archivo de bloqueo. Un módulo faltante del proyecto
debe instalarse en ese proyecto; limpiar todas las cachés o añadir un transpilador global no
repara su declaración de dependencias.

Si una instalación global requiere privilegios elevados, prefiera una instalación en el proyecto
o un gestor de versiones de Node con un directorio de instalación propiedad del usuario.

## Actualización y desinstalación {#updating-xec}

Actualice de forma deliberada, revise el archivo de bloqueo y ejecute las comprobaciones afectadas del proyecto:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Sustituya `0.13.10` por la versión que pretenda adoptar. Actualice únicamente los paquetes que su
proyecto utilice realmente. Para desinstalar, use `npm uninstall @xec-sh/cli` o
`npm uninstall --global @xec-sh/cli`; conserve la configuración del proyecto y los datos operativos
a menos que pretenda eliminarlos por separado.

## Véase también {#see-also}

- [Inicio rápido](./quick-start.md): un primer flujo de trabajo completo.
- [Ecosistema de paquetes](./ecosystem.md): límites de los paquetes y puntos de entrada.
- [Resolución de problemas de configuración](../configuration/advanced/troubleshooting.md).
