---
title: "Windows y scripts multiplataforma"
description: "Qué se comporta de manera idéntica en cada sistema operativo, qué no puede hacerlo y cómo escribir comandos que sobrevivan en ambos"
slug: "/es/docs/targets/local/cross-platform"
locale: "es"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows y scripts multiplataforma {#windows-and-cross-platform-scripts}

Xec se ejecuta en Linux, macOS y Windows, y su conjunto de pruebas unitarias se ejecuta en Windows en
CI. Esta página traza la línea entre lo que eso garantiza y lo que no puede garantizar.

La versión resumida: **Xec normaliza los resultados de comandos, el entrecomillado y el ciclo de vida, mientras que la sintaxis del shell sigue al shell seleccionado.** Un script que trata los comandos como programas con
argumentos es portable. Uno que escribe sintaxis de shell es tan portable como esa
sintaxis.

## Qué es idéntico en cada plataforma {#what-is-identical-on-every-platform}

Estos comportamientos son propios de Xec y no varían:

| | |
|---|---|
| **Escape** | Un valor interpolado llega al comando como exactamente un argumento, contenga lo que contenga — entrecomillado para el shell que lo analizará, sea cual sea. |
| **Rutas** | `cd`, `cwd` y cada opción de ruta se componen mediante `path.resolve`, por lo que aparece una letra de unidad donde la plataforma la tiene. |
| **`glob`** | Devuelve rutas separadas por `/` en todas partes, de modo que los resultados pueden compararse y reutilizarse en patrones. Un único `*` nunca cruza un directorio. |
| **`lines()` e iteración de líneas** | Una línea termina en `\n` o `\r\n`; el terminador nunca forma parte de la línea. |
| **Tiempos de espera y `.kill()`** | Finalizan el proceso y todo lo que inició — un grupo de procesos en POSIX, `taskkill /t` en Windows. |
| **Flujos** | `stdout`, `stderr`, `buffer()` y la iteración asíncrona entregan exactamente los mismos bytes. |
| **Códigos de salida y `ok`** | Un proceso terminado por señal o fallido nunca se informa como un éxito. |

## Qué decide la plataforma {#what-the-platform-decides}

### El shell {#the-shell}

Con `shell: true` — el valor predeterminado — los comandos se ejecutan a través de `/bin/sh` en POSIX
y `cmd.exe` en Windows. El escape sigue esta regla: los valores se entrecomillan en el dialecto de ese
shell, por lo que la protección siempre coincide con el analizador.

Especifique otro shell y ambos se ajustan a él:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec no sale a buscar `bash` en Windows. Elegir un shell según lo que
casualmente esté instalado haría que la misma máquina se comportara de forma distinta
antes y después de que alguien instale Git — por eso el valor predeterminado es el propio de la
plataforma, y cambiarlo es explícito.

### Qué hace el shell con su comando {#what-the-shell-does-with-your-command}

Aquí es donde termina la portabilidad, y ninguna cantidad de escape lo cambia:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Los bits de modo (`chmod`) y las señales POSIX están en la misma categoría. Windows no tiene
ninguno de los dos: `.kill('SIGKILL')` finaliza el proceso e informa una salida normal
distinta de cero, sin campo `signal`, porque no hay ninguna señal que informar.

## Cómo escribir comandos que funcionen en ambos {#writing-commands-that-work-on-both}

### Pase valores como argumentos, no como texto de shell {#pass-values-as-arguments-not-as-shell-text}

Esta es toda la técnica. Un programa y sus argumentos son portables; una
expresión de shell no lo es.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Recurrir al entorno de ejecución en lugar de comandos integrados del shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Todo lo que escribiría con `echo`, `cat`, `printf` o `test` tiene un
equivalente que se comporta igual en todas partes, porque es el mismo
programa:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

La mayoría de las veces la solución es simplemente no invocar el shell: `node:fs`,
`node:path` y las [variables globales de script](../../scripting/basics/execution-context.md)
ya cubren aquello para lo que servían esos comandos.

### O nombre un shell y asúmalo explícitamente {#or-name-a-shell-and-mean-it}

Cuando un script realmente necesite sintaxis POSIX, indíquelo una sola vez:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

En Windows esto requiere que `bash` esté presente — Git for Windows o WSL — y
falla con claridad si no lo está, lo cual es mejor que comportarse distinto en silencio.

## Los destinos remotos no son locales {#remote-targets-are-not-local-ones}

Un destino SSH, Docker o Kubernetes ejecuta comandos en el host *remoto*, por lo que
lo que importa es el shell remoto, no el suyo. Ejecutar Xec desde Windows
contra un servidor Linux le da semántica POSIX, porque eso es lo que hay en el otro
extremo.

## Véase también {#see-also}

- [Configuración del shell](./shell-config.md) — selección y desactivación del shell
- [Literales de plantilla](../../core/execution-engine/template-literals.md) — cómo funcionan la interpolación y el escape
- [Scripts portables](../../introduction/portable-scripts.md) — `$target` y la portabilidad entre entornos más que entre sistemas operativos
