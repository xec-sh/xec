---
sidebar_position: 2
title: "Configuration du shell"
description: "Sélection du shell, mise entre guillemets et échappement multiplateforme des commandes pour l'exécution locale"
slug: "/fr/docs/targets/local/shell-config"
locale: "fr"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Configuration du shell {#shell-configuration}

L'option `shell` contrôle si une commande s'exécute via un shell, et lequel.
Chaque valeur interpolée dans un gabarit `` $`...` `` est automatiquement mise
entre guillemets pour ce shell.

## L'option `shell` {#the-shell-option}

`shell` est de type `boolean | string` :

- **`true` (par défaut)** — délègue à la gestion shell intégrée de Node : `/bin/sh -c "command"` sur POSIX, `cmd.exe` sur Windows. C'est ce qui s'exécute lorsque `shell` n'est pas défini.
- **une chaîne de caractères** — le chemin ou le nom simple d'un exécutable unique, invoqué sous la forme `<shell> -c "command"`. Il doit s'agir uniquement de l'exécutable : `'/bin/bash -i'` n'est pas un chemin valide et son lancement échoue avec `ENOENT` — il n'existe pas de champ séparé pour des drapeaux supplémentaires.
- **`false`** — aucun shell. `command` est exécutée comme `argv[0]` avec `args` comme arguments ; les tubes (pipes), les redirections et l'expansion `$VAR` ne sont pas disponibles.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` existe à la fois sur `$` (persiste sur le moteur renvoyé) et sur
une commande unique en attente — `` $`cmd`.shell('/bin/zsh') ``, appliqué avant
son démarrage.

Un shell sous forme de chaîne est toujours invoqué avec `-c`, c'est pourquoi
cela fonctionne pour les shells qui acceptent ce drapeau pour une chaîne de
commande — `bash`, `zsh`, `sh`, `dash` et `fish` le font tous. Sous Windows,
laissez `cmd.exe` par défaut (`shell: true`) : un `shell: 'cmd.exe'` explicite
serait tout de même invoqué avec `-c`, ce que `cmd.exe` ne comprend pas — il
lui faut `/c`, il ne peut donc pas être sélectionné comme shell par chaîne de
cette manière.

## Configurer le shell d'une cible {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Il n'existe pas de champ `shellArgs` — `shell` suffit entièrement, et il prend
exactement un chemin d'exécutable.

## Fichiers de démarrage {#startup-files}

Un shell sous forme de chaîne s'exécute de manière non interactive via `-c`, de
sorte que les fichiers de démarrage interactifs ou de connexion ne sont pas
sourcés automatiquement :

| Shell | Sourcé par `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, s'il est défini — pas `.bashrc` ni `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — pas `.zshrc` |
| sh    | rien |

Sourcez explicitement ce dont vous avez besoin :

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Mise entre guillemets et échappement {#quoting-and-escaping}

Les valeurs interpolées dans un gabarit `` $`...` `` sont mises entre
guillemets pour le shell qui les exécutera. Le dialecte (`'posix'`, `'cmd'` ou
`'powershell'`) est résolu à partir de la valeur actuelle de `.shell(...)` — et
non à partir du système d'exploitation hôte :

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

La mise entre guillemets n'empêche que l'injection de *valeurs*. Elle ne peut
pas empêcher l'injection d'*options* — une valeur telle que `-rf` est un
argument bien formé dans n'importe quel dialecte. Utilisez un séparateur
explicite `--` sur le site d'appel si une valeur risque d'être contrôlée par un
attaquant et lue comme un drapeau.

Pour mettre entre guillemets une valeur que vous assemblez vous-même dans une
chaîne de commande — pour `$.exec()`, un script généré ou une ligne de journal
— plutôt que via le gabarit à échappement automatique :

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilité {#portability}

`sh` est uniquement POSIX — pas de tableaux, pas de `[[ ]]`, pas d'expansion
d'accolades :

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Aucune de ces fonctionnalités n'atteint Windows, dont le shell par défaut est
`cmd.exe` — qui ne dispose même pas de `[`. Consultez
[Scripts Windows et multiplateformes](./cross-platform.md) pour savoir ce qui
est portable d'un système d'exploitation à l'autre et ce qui ne l'est pas.

## Documentation associée {#related-documentation}

- [Présentation du local](./overview.md) - fondamentaux de la cible locale
- [Scripts Windows et multiplateformes](./cross-platform.md) - ce qui se comporte de manière identique sur chaque OS
- [Dépannage](./troubleshooting.md) - problèmes courants liés au shell
