---
title: "Windows et scripts multiplateformes"
description: "Ce qui se comporte de manière identique sur chaque système d'exploitation, ce qui ne le peut pas, et comment écrire des commandes qui résistent aux deux"
slug: "/fr/docs/targets/local/cross-platform"
locale: "fr"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows et scripts multiplateformes {#windows-and-cross-platform-scripts}

Xec fonctionne sous Linux, macOS et Windows, et sa suite de tests unitaires s'exécute sous Windows en
CI. Cette page trace la frontière entre ce que cela garantit et ce que cela ne peut pas garantir.

En bref : **Xec normalise les résultats des commandes, l'échappement et le cycle de vie, tandis que la syntaxe du shell suit le shell sélectionné.** Un script qui traite les commandes comme des programmes avec des
arguments est portable. Un script qui écrit de la syntaxe shell est aussi portable que cette
syntaxe.

## Ce qui est identique sur chaque plateforme {#what-is-identical-on-every-platform}

Voici le comportement propre à Xec, qui ne varie pas :

| | |
|---|---|
| **Échappement** | Une valeur interpolée parvient à la commande comme exactement un argument, quoi qu'elle contienne — mise entre guillemets pour le shell qui va l'analyser, quel qu'il soit. |
| **Chemins** | `cd`, `cwd` et chaque option de chemin se composent via `path.resolve`, de sorte qu'une lettre de lecteur apparaît là où la plateforme en possède une. |
| **`glob`** | Renvoie partout des chemins séparés par `/`, afin que les résultats puissent être comparés et réinjectés dans des motifs. Un simple `*` ne traverse jamais un répertoire. |
| **`lines()` et itération par ligne** | Une ligne se termine par `\n` ou `\r\n` ; le séparateur ne fait jamais partie de la ligne. |
| **Délais d'expiration et `.kill()`** | Terminent le processus et tout ce qu'il a démarré — un groupe de processus sur POSIX, `taskkill /t` sous Windows. |
| **Flux** | `stdout`, `stderr`, `buffer()` et l'itération asynchrone délivrent les mêmes octets. |
| **Codes de sortie et `ok`** | Un processus tué ou en échec n'est jamais signalé comme un succès. |

## Ce que la plateforme décide {#what-the-platform-decides}

### Le shell {#the-shell}

Avec `shell: true` — la valeur par défaut — les commandes s'exécutent via `/bin/sh` sur POSIX
et `cmd.exe` sous Windows. L'échappement suit : les valeurs sont mises entre guillemets dans le
dialecte de ce shell, afin que la protection corresponde toujours à l'analyseur.

Indiquez-en un autre et les deux suivent :

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec ne cherche pas bash sous Windows. Choisir un shell en fonction de ce qui
se trouve installé signifierait que la même machine se comporte différemment
avant et après que quelqu'un installe Git — la valeur par défaut est donc celle de la
plateforme elle-même, et tout changement est explicite.

### Ce que le shell fait de votre commande {#what-the-shell-does-with-your-command}

C'est ici que la portabilité s'arrête, et aucun échappement n'y change rien :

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

Les bits de mode (`chmod`) et les signaux POSIX entrent dans la même catégorie. Windows ne possède
ni les uns ni les autres : `.kill('SIGKILL')` termine le processus et signale une sortie
non nulle ordinaire, sans champ `signal`, car il n'y a aucun signal à signaler.

## Écrire des commandes qui fonctionnent sur les deux {#writing-commands-that-work-on-both}

### Passer les valeurs comme arguments, pas comme texte shell {#pass-values-as-arguments-not-as-shell-text}

C'est toute la technique. Un programme et ses arguments sont portables ; une
expression shell ne l'est pas.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Utiliser le moteur d'exécution plutôt que les commandes internes du shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Tout ce que vous écririez avec `echo`, `cat`, `printf` ou `test` possède un
équivalent qui se comporte de manière identique partout, parce que c'est le même
programme :

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

La plupart du temps, la réponse consiste simplement à ne pas appeler de shell : `node:fs`,
`node:path` et les [variables globales de script](../../scripting/basics/execution-context.md)
couvrent déjà ce à quoi servaient ces commandes.

### Ou nommer un shell et s'y tenir {#or-name-a-shell-and-mean-it}

Lorsqu'un script a véritablement besoin de la syntaxe POSIX, dites-le une fois pour toutes :

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Sous Windows, cela nécessite que bash soit présent — Git for Windows ou WSL — et
échoue clairement s'il est absent, ce qui vaut mieux que de diverger silencieusement.

## Les cibles distantes ne sont pas locales {#remote-targets-are-not-local-ones}

Une cible SSH, Docker ou Kubernetes exécute des commandes sur l'hôte *distant*, donc
c'est le shell distant qui compte, pas le vôtre. Exécuter Xec depuis Windows
contre un serveur Linux donne une sémantique POSIX, car c'est ce qui se trouve à
l'autre bout.

## Voir aussi {#see-also}

- [Configuration du shell](./shell-config.md) — sélectionner et désactiver le shell
- [Gabarits littéraux](../../core/execution-engine/template-literals.md) — fonctionnement de l'interpolation et de l'échappement
- [Scripts portables](../../introduction/portable-scripts.md) — `$target` et la portabilité entre environnements plutôt qu'entre systèmes d'exploitation
