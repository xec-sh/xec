---
title: "doctor"
description: "Comprueba el entorno en el que se ejecuta xec"
slug: "/es/docs/commands/built-in/doctor"
locale: "es"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Informa sobre la máquina y el proyecto en los que está a punto de ejecutarse `xec`.

## Sinopsis {#synopsis}

```bash
xec doctor [options]
```

## Descripción {#description}

Todo lo que reporta este comando ha provocado un fallo confuso en algún otro lugar: un demonio de Docker que no está en ejecución, una versión de Node demasiado antigua para la eliminación de tipos de la que dependen las tareas `.ts`, un directorio sin ningún proyecto o un almacén de secretos que el repositorio circundante está a punto de incluir en un commit. Cada uno de esos casos produce un error en el momento de su uso, expresado en términos de cualquier operación que haya tropezado primero con él: un tiempo de espera agotado, un fallo al iniciar un proceso o un error de análisis sintáctico muy lejos de la causa real.

Preguntar directamente es más barato que rastrear hacia atrás desde una traza de pila. Para un agente, que no puede inspeccionar la máquina, es la única forma de saber qué hay disponible antes de decidir cómo hacer algo.

## Opciones {#options}

- `--deep` - Contactar también con el demonio de Docker y leer el contexto actual de Kubernetes. Se omite de forma predeterminada porque ambos pueden quedarse colgados con una mala configuración, mientras que buscar un binario y preguntar su versión no puede hacerlo.
- `-o, --output <format>` - `text` (predeterminado), `json`, `yaml`, `csv`

## Ejemplos {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Salida {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Cada comprobación lleva un **identificador estable** (`runtime.node`, `tool.docker`, `project`, `secrets`), que es con lo que debería coincidir un script. Los nombres están pensados para personas y pueden reformularse.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

El informe es la respuesta, por lo que se envía a `stdout`; el recuento final va a `stderr` junto con el resto de la narración.

Nada aquí nombra ni imprime un secreto. Un diagnóstico que tengas que censurar antes de pegarlo en una incidencia no es un diagnóstico.

## Códigos de salida {#exit-codes}

- `0` - Ninguna comprobación ha fallado. Las advertencias no provocan fallo: describen algo ausente que no siempre es necesario, de modo que la ausencia de `kubectl` no bloquea `xec doctor && ./deploy.sh` en una máquina sin clústeres.
- `1` - Al menos una comprobación ha fallado.

## Comandos relacionados {#related-commands}

- [new](new.md) - Crea el proyecto que `doctor` reporta como ausente
- [secrets](secrets.md) - El almacén que `doctor` comprueba que está excluido de git
