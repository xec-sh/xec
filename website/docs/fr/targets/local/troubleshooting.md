---
sidebar_position: 3
title: "Dépannage des cibles locales"
description: "Problèmes courants et solutions pour l'exécution locale de commandes"
slug: "/fr/docs/targets/local/troubleshooting"
locale: "fr"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Dépannage des cibles locales {#local-target-troubleshooting}

## Commande introuvable {#command-not-found}

Avec le shell par défaut (`shell: true`), une commande manquante ne lève pas une exception JavaScript directement — le shell s'exécute, ne trouve pas la commande et quitte avec le code 127 :

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` recherche les codes de sortie courants et ajoute leur signification au message, vous n'avez donc pas besoin de votre propre table de correspondance pour les plus fréquents (127, 126, 137, 139, ... ; la liste complète figure [ci-dessous](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

Sur macOS, les binaires Homebrew situés sous `/opt/homebrew/bin` sont un cas fréquent du même problème si ce répertoire n'est pas déjà dans `PATH`. Un script téléchargé peut également nécessiter la suppression de son attribut de quarantaine avant de pouvoir s'exécuter : `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Permission refusée {#permission-denied}

Le code de sortie 126 signifie que le fichier existe mais n'est pas exécutable :

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Répertoire de travail inexistant {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Un `cwd` qui n'existe pas échoue lors de la création du processus, pas avant — l'erreur remonte comme un échec de lancement plutôt que comme une erreur dédiée de « mauvais répertoire ».

## Erreurs de syntaxe shell {#shell-syntax-errors}

La syntaxe spécifique à Bash (`[[ ]]`, tableaux) échoue sous `/bin/sh`. Consultez [Portabilité](./shell-config.md#portability) pour les équivalents compatibles POSIX.

## Variables d'environnement {#environment-variables}

Les commandes héritent toujours de `process.env` ; `env` superpose des clés supplémentaires par-dessus — il n'existe aucun moyen de démarrer une commande avec un environnement totalement vide.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Si une variable attendue n'est pas définie, vérifiez qu'elle survit au démarrage du shell — consultez [Fichiers de démarrage](./shell-config.md#startup-files).

## Tampon et encodage {#buffer-and-encoding}

Définissez `maxBuffer` à l'échelle du processus, ou sur un moteur dérivé pour les commandes nécessitant un plafond différent :

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` reste au niveau du moteur : définissez-le via `configure()`.

Le dépassement de `maxBuffer` (10 Mo par défaut) tue le processus et rejette avec `MaxBufferExceededError`, en transportant tout ce qui a été collecté avant la coupure :

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` est toujours du texte décodé, ce qui entraîne des pertes pour des octets arbitraires. Pour une sortie binaire, lisez plutôt `.buffer()` sur le résultat attendu — cela renvoie exactement les octets écrits :

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Délais d'expiration {#timeouts}

Les commandes expirent après 30 secondes par défaut :

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Un dépassement de délai tue l'ensemble de l'arborescence des processus (voir ci-dessous), en utilisant le `killSignal` de l'adaptateur — configuré une fois lors de la création du moteur (`SIGTERM` par défaut), et non le second argument de `.timeout(duration, signal)`, que l'exécution locale ne consulte pas.

## Tuer une commande et ses enfants {#killing-a-command-and-its-children}

Les commandes locales s'exécutent par défaut dans leur propre groupe de processus. `.kill()` — qu'il soit appelé directement, via un dépassement de délai ou via un dépassement de `maxBuffer` — envoie un signal à tout ce groupe ainsi qu'à tout descendant qui s'en est échappé, afin qu'une enveloppe shell (`sh -c 'node server.js'`) ne puisse pas rendre orphelin ce qu'elle a démarré :

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Codes de sortie {#exit-codes}

`CommandError.exitCode` est le code de sortie brut ; le message d'erreur explique déjà les plus courants :

| Code | Signification |
|------|---------------|
| 2 | mauvaise utilisation des commandes internes du shell |
| 126 | trouvé mais non exécutable |
| 127 | commande introuvable |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, souvent dû à un arrêt OOM |
| 139 | erreur de segmentation |
| 141 | SIGPIPE, lecteur fermé prématurément |
| 143 | SIGTERM |

## Types d'erreurs {#error-types}

| Classe | Levée lorsque |
|--------|---------------|
| `CommandError` | code de sortie non nul — possède `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` écoulé |
| `MaxBufferExceededError` | stdout/stderr a dépassé `maxBuffer` |
| `AdapterError` | le processus n'a pas pu être lancé du tout (mauvais `cwd`, mauvais chemin de shell, ...) |

Toutes étendent `ExecutionError`, qui porte un `.kind` stable (par exemple `'command-failed'`, `'timeout'`) pour les branchements ne dépendant pas du libellé du message, ainsi qu'un drapeau `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Évitez complètement les exceptions avec `.nothrow()` :

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Déboguer une commande {#debugging-a-command}

Affichez chaque commande au fur et à mesure de son exécution :

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` fournit stdout et stderr fusionnés dans l'ordre réel de leur arrivée — utile lorsque ce qui importe est de savoir quelle étape a journalisé une ligne donnée, ce que des chaînes `stdout`/`stderr` séparées perdent :

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Écoutez les événements du cycle de vie des commandes, par exemple pour journaliser tout ce qu'un script exécute :

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Le message d'erreur d'une commande en échec indique déjà l'endroit d'où elle a été appelée (`at file.ts:42`), il n'est donc pas nécessaire de construire votre propre suivi de pile d'appels.

Pour une commande que vous devez observer pendant son exécution plutôt qu'après sa fin, consultez [Accès au processus en direct](./overview.md#live-process-access) — `.spawned`, `.child` et `.pid` fournissent de véritables flux stdout/stderr et un pid sans attendre l'achèvement.

## Documentation associée {#related-documentation}

- [Vue d'ensemble locale](./overview.md) - bases de l'exécution locale
- [Configuration du shell](./shell-config.md) - configuration et échappement du shell
- [Gestion des erreurs](../../scripting/patterns/error-handling.md) - modèles de gestion des erreurs
- [Guide de débogage](../../guides/development/debugging.md) - débogage avancé
