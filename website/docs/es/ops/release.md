---
title: "Publicaciones verificadas de paquetes"
description: "Declare una política de publicación una vez. Prepare archivos sellados, confirme los bytes del registro y reconcilie GitHub desde la misma etiqueta Git."
slug: "/es/docs/ops/release"
locale: "es"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Publicaciones verificadas de paquetes {#verified-package-releases}

Un espacio de trabajo tiene un único comando de publicación. Sus entradas son la versión prevista, un commit limpio y una política. Una publicación completada tiene dos salidas verificadas de forma independiente: el inventario de paquetes publicados y una publicación pública en GitHub para la misma etiqueta. Una etiqueta enviada por sí sola no demuestra ninguna de las dos cosas.

Para un proyecto nuevo, [registre primero el comando del espacio de trabajo](#use-the-library-in-another-workspace). Ejecútelo desde la raíz del repositorio, junto al archivo de bloqueo del proyecto.

## Publicar Xec {#release-xec}

Utilice el controlador publicado y fijado desde la raíz del espacio de trabajo. La CLI descubre `.xec/commands/release.ts`. Mantenga el grafo de paquetes en pnpm y la compilación en la tarea existente del proyecto. Deben estar disponibles Git, npm, pnpm, tar y una CLI de GitHub autenticada. El propio Xec también compila con Bun y Zig 0.15.2.

### Publicar en el registro de Omnitron {#private-registry}

Un proyecto establece su destino en la receta. El adaptador de Omnitron utiliza lecturas públicas y un publicador local para escrituras aprobadas. El registro acepta los tres ámbitos del proyecto para lectura sin token. Utilice las [instrucciones de instalación](../introduction/installation.md#project-installation) para los consumidores.

Para una publicación estable gestionada, pase `--managed-registry` en el paso de publicación. Un controlador local proporciona una credencial de corta duración únicamente para una subida aprobada. Mantenga el publicador fuera de CI, del repositorio y de la compilación del paquete.

### Completar una publicación en GitHub y en el registro {#full-release}

Elija una versión sin usar y revise el inventario y el plan. Estos comandos asumen que el proyecto utiliza el registro de Omnitron. Sustituya VERSION por la versión exacta, sin una v inicial.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

La preparación confirma los cambios de versión y de registro de cambios. Instala una instantánea congelada con los scripts de instalación desactivados, ejecuta la compilación seleccionada y verifica los archivos antes de etiquetar. Pase `--offline` a la preparación si el almacén de pnpm tiene todas las dependencias. Revise el commit y los resúmenes resultantes antes de enviar. El envío envía la rama y la etiqueta exacta de forma atómica. Espere a que pase el flujo de trabajo de envío configurado en ese commit.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Una ejecución de prueba (`dry run`) informa de la evidencia local. No puede predecir permisos remotos, el estado de CI ni el estado de un registro. El envío (`shipping`) comprueba estos elementos por separado, sube los paquetes faltantes, verifica los archivos y reconcilia la publicación en GitHub. El recibo final registra ambas fuentes, la versión, el commit, el recuento de paquetes y la URL.

Para Xec, la última publicación estable en GitHub también solicita un despliegue independiente de Pages. Compruebe el trabajo **verify** en la ejecución de **Deploy Website** sobre `main` para confirmar que el sitio está activo. Para un reintento o una actualización de la documentación, siga la [guía de despliegue del sitio web](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Registro de cambios y notas de publicación {#changelog-and-release-notes}

Confirme los cambios bajo el primer encabezado `## Unreleased` en cada `CHANGELOG.md` aplicable. Cuando cambien las versiones, la preparación mueve esas entradas a una sección fechada. Revise el resultado en el commit de versión.

Las notas de GitHub proceden del historial de Git y del inventario de paquetes. Sin una línea base, cubren el historial confirmado. Para un delta de publicación, pase `--notes-from` con el ID completo del commit de la publicación anterior al enviar o recuperar. Mantenga la misma línea base para los reintentos. Un cuerpo distinto en una publicación de GitHub existente detiene la operación.

## Controlador publicado y reutilización del productor {#published-driver}

Mantenga el controlador fijado de forma independiente de los paquetes que se compilan. Conserve `.release-artifacts/VERSION/COMMIT` y su diario hasta que finalice la verificación. La recuperación consume los archivos originales. Los proyectos que necesiten reutilización costosa del productor entre intentos de aceptación pueden usar la opción de bajo nivel `retainProducer` de `prepareReleaseArtifacts`. Requiere un resumen criptográfico de todas las entradas externas y una función de aceptación independiente en una instantánea únicamente de código fuente.

## Fallos y recuperación {#failure-and-recovery}

| Evidencia | Acción |
| --- | --- |
| La preparación falló antes del sellado | Corrija la causa, inspeccione el commit de versión y repita la preparación. |
| Un candidato enviado falló su CI requerida | Corrija la causa. Utilice una nueva versión para el código fuente modificado y mantenga inmutable la etiqueta anterior. |
| Se perdió una respuesta de subida o de GitHub | Repita el comando de envío idéntico o utilice `--resume` en lugar de `--ship`. Mantenga las opciones del registro y el rango de notas. |
| Todos los paquetes del registro ya existen, pero falta GitHub | Utilice `--github-only --yes` con el lote sellado original. Cada artefacto del registro debe verificarse antes de poder escribir en GitHub. |

Utilice `--github-only` únicamente cuando todas las subidas ya hayan tenido éxito. Esta operación comprueba la etiqueta exacta y todos los bytes del registro antes de reconciliar GitHub. Omite la comprobación del flujo de trabajo de envío y nunca solicita un publicador de registro. Omita `--managed-registry` incluso para el registro de Omnitron.

Para una recuperación histórica, ejecute el controlador instalado con `--workspace` apuntando a la copia de trabajo limpia etiquetada que contiene la evidencia de publicación original.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Una vista previa exitosa sigue necesitando los archivos sellados, la etiqueta remota exacta y la lectura de verificación del registro cuando usted confirme.

### Una subida sigue esperando al registro {#an-upload-is-still-awaiting-the-registry}

Conserve el diario. Compare la integridad del registro y los bytes descargados con el archivo sellado. Un tiempo de espera de red deja un resultado desconocido. Reconcilie antes de intentar otra escritura. Nunca reemplace una versión existente con bytes distintos.

Si un paquete enviado sigue faltando tras un tiempo de espera, `--resume` puede detenerse con `Upload outcome unknown`. Espere a que el registro exponga el archivo y vuelva a intentar el mismo comando. Un paquete ausente por sí solo no puede autorizar otra subida. Únicamente un rechazo de autorización coincidente (`E401`, `ENEEDAUTH`, `E403` o `EOTP`) permite un nuevo intento. Si el diario contiene resultados contradictorios, consérvelo junto con los archivos originales para investigarlo. Nunca borre entradas para forzar un reintento.

### Reanudar cuando GitHub rechaza la clave SSH {#resume-when-github-rejects-the-ssh-key}

Compruebe `git ls-remote --tags origin` y `gh auth status` por separado. El transporte de Git y el acceso a la API de GitHub son independientes. Restaure la identidad aprobada y repita la etapa interrumpida con las entradas originales.

## Usar la biblioteca en otro espacio de trabajo {#use-the-library-in-another-workspace}

Suponga un espacio de trabajo de pnpm que publica `@example/catalog` en npm. Marque su raíz como `private` si solo gestiona el espacio de trabajo. Asigne a cada paquete público una versión y un script `build`. Mantenga la evidencia generada fuera de Git añadiendo `node_modules/`, `.release-artifacts/`, `.xec/cache/` y `.xec/.tmp/` a `.gitignore`. Conserve los archivos aceptados y el diario disponibles para reintentos.

[Configure las lecturas de paquetes](../introduction/installation.md#project-installation) y fije el controlador en la raíz del espacio de trabajo.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Guarde lo siguiente como `.xec/commands/release.ts`. Sustituya conjuntamente el ámbito, el paquete requerido y el repositorio de GitHub. Seleccione un flujo de trabajo que se ejecute en envíos (`push`) a la rama de publicación. Un flujo de trabajo activado únicamente por etiquetas o pull requests no puede satisfacer esta comprobación.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

La compilación predeterminada ejecuta los espacios de trabajo públicos en orden de dependencias. Proporcione `build` únicamente para sustituir esa compilación. Para comprobar los archivos empaquetados reales antes del sellado, utilice un [verificador de archivos tipado](../scripting/basics/typescript-setup.md#complete-typescript-example) como `verifyArtifact`.

El destino de publicación predeterminado es npm incluso cuando pnpm instala dependencias desde un espejo. Para un ámbito aprobado de Omnitron, establezca `registry` en `https://registry.omnitron.dev/` y siga los pasos de [publicación gestionada](#full-release). La publicación gestionada requiere una versión estable y se ejecuta fuera de CI.

## Ejecutar la receta mediante Xec {#run-the-recipe-through-xec}

Confirme el comando, los manifiestos, el archivo de bloqueo y las reglas de ignorado. Ejecute las siguientes comprobaciones locales desde una copia de trabajo limpia. Sustituya `1.2.0` por su versión propuesta.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Compruebe el inventario, el repositorio, el registro y el flujo de trabajo. La lista muestra todos los espacios de trabajo públicos. El plan también comprueba el ámbito y los paquetes requeridos. Confirme cada paso por separado. Para el destino npm del ejemplo, utilice estos comandos con un publicador npm configurado y una CLI de GitHub autenticada.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Elegir una API pública {#public-release-api}

| Necesidad | API pública |
| --- | --- |
| Registrar el flujo de trabajo completo de pnpm con ayuda y opciones nativas | `workspaceRelease` de `@xec-sh/cli/release` |
| Inspeccionar evidencia local de Git y paquetes de forma programática | `planRelease(root, version)` de `@xec-sh/ops/release`. Compruebe `blockers` en su resultado. |
| Aceptar un archivo específico del proyecto | `PrepareReleaseOptions['verifyArtifact']` de `@xec-sh/ops/release` |
| Integrar un productor existente bajo su propio bloqueo de publicación | `shipRelease` de `@xec-sh/ops/release` |

Para el último caso, proporcione el inventario aceptado, el commit exacto, el repositorio, las notas y la política de CI. La función de retorno `publish` del invocador reconcilia las subidas faltantes. La función de retorno separada `verifyRegistry` debe comprobar todo el lote y lanzar un error ante cualquier discrepancia. La creación en GitHub se ejecuta solo después de que esa verificación tenga éxito.

### Inspeccionar un archivo o aceptar un lote {#accept-a-batch}

Estas API están disponibles en Xec 0.13.10. Actualice conjuntamente el controlador fijado y la biblioteca Ops antes de usarlas.

Utilice `verifyArtifact` cuando la comprobación pertenezca a un único paquete. Su `manifest` y `files` proceden de la misma pasada de validación que comprobó los puntos de entrada empaquetados. Por ejemplo, `files.has('binding.gyp')` detecta una entrada de instalación nativa implícita sin iniciar otro proceso de tar. Las rutas son relativas a la raíz del paquete y excluyen los directorios. Un consumidor independiente puede llamar a `inspectPackedPackage(root, file, pkg, run)` para obtener el mismo par. Compruebe el SHA-512 esperado con `verifyReleaseArtifact(artifact)` al leer un archivo previamente sellado.

Utilice `verifyArtifacts({ workspace, artifacts, run, signal })` para una comprobación de integración que necesite varios paquetes de una compilación. Se ejecuta una vez después de que todos los verificadores individuales tengan éxito. Seleccione los archivos por nombre de paquete de la lista inmutable, ejecute el consumidor mediante `run` y lance un error ante cualquier fallo. Xec vuelve a comprobar el inventario y la integridad de cada archivo antes de retenerlos. Una comprobación cancelada o fallida impide el sellado. Al utilizar `retainProducer`, coloque la aceptación en su función de retorno `verify` en su lugar. Esa función recibe una instantánea nueva del código fuente y no puede combinarse con ninguno de los verificadores del espacio de trabajo.

### Comprobar el progreso local y la evidencia de CI {#release-evidence}

`publicationProgress(prepared, registry)` lee el diario local para un destino. Devuelve recuentos para `total`, `confirmed` y `unattempted`, nombres para `waiting` y `uncertain`, y el nombre del paquete y código de rechazo para cada entrada `rejected`. Nunca sube ni contacta con el registro. Utilice `verifyPublishedRelease` para una lectura de verificación independiente del registro.

Cuando un flujo de trabajo pueda tener éxito con trabajos omitidos, proporcione los nombres exactos mostrados de los trabajos en `requiredCI.jobs`. Xec comprueba un resultado exitoso por nombre en el último envío y verifica que la ejecución y el intento no hayan cambiado antes de publicar. Para un intento de flujo de trabajo seleccionado por separado, llame a `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` tras verificar su código fuente. Las coincidencias duplicadas, las listas de trabajos incompletas y los flujos de trabajo con más de 100 trabajos detienen la comprobación.

## Véase también {#see-also}

- [Módulos Ops](./index.md)
- [Primera automatización](../guides/automation/first-automation.md)
