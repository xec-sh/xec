---
sidebar_position: 1
title: "Présentation de la cible locale"
description: "Exécution locale de commandes et gestion de l'environnement shell"
slug: "/fr/docs/targets/local/overview"
locale: "fr"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Présentation de la cible locale {#local-target-overview}

Les cibles locales exécutent les commandes directement sur la machine qui exécute
le script, via l'API `node:child_process` prise en charge par Node, Bun et Deno.
C'est la cible par défaut — aucune configuration n'est requise pour l'utiliser.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Configuration de la cible {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Tous les champs sont facultatifs ; `local` accepte également `timeout`,
`encoding`, `maxBuffer` et `throwOnNonZeroExit`. `shell` prend un booléen ou le
chemin d'un exécutable unique — il ne peut pas contenir d'arguments supplémentaires
(voir [Configuration du shell](./shell-config.md)).

## Modèle d'exécution {#execution-model}

`LocalAdapter` utilise une seule implémentation de processus sur Node, Bun et
Deno. Sélectionnez l'environnement d'exécution en lançant le script avec cet
exécutable. Xec 0.12 supprime `preferBun` et `forceImplementation` ; le chemin
Bun séparé n'implémentait pas l'intégralité du contrat d'annulation et de sortie.

Les options au niveau du système d'exploitation sont configurées lors de la
création du moteur :

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` et `gid` s'appliquent sur Unix. L'annulation, la terminaison de l'arbre de
processus, les bornes de sortie et l'achèvement suivent le même cycle de vie sur
chaque environnement d'exécution pris en charge. Une annulation locale terminée
signale `aborted: true`, indépendamment du code de sortie ou du signal natif.

## Variables d'environnement {#environment-variables}

Les commandes héritent de `process.env` ; tout ce qui est passé dans `env` vient
s'y superposer, clé par clé — il n'existe aucun moyen d'exécuter une commande
avec un environnement entièrement vide.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Répertoire de travail {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Lecture de la sortie {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Lecteurs pratiques, disponibles directement sur la commande en attente :

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

La sortie binaire nécessite le `.buffer()` du résultat attendu, qui retourne les
octets exacts écrits plutôt qu'une chaîne réencodée :

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Diffusez une commande de longue durée ligne par ligne pendant son exécution :

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Redirigez vers une autre commande ou vers un flux :

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Fournissez une entrée :

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Accès au processus en direct {#live-process-access}

`` $`cmd` `` est paresseux — rien ne s'exécute tant qu'il n'est pas attendu,
démarré, ou que l'un des accesseurs en direct ci-dessous n'est pas lu.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

Sous POSIX, une commande s'exécute dans son propre groupe de processus par
défaut (`detached: true` sauf remplacement), et `.kill()` envoie le signal à ce
groupe ainsi qu'à tout descendant qui s'en est échappé — une enveloppe shell
comme `sh -c 'node server.js'` ne peut pas rendre orphelin ce qu'elle a lancé.

## Délais d'expiration {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Les commandes expirent après 30 secondes par défaut. Un dépassement de délai
rejette avec `TimeoutError` et tue l'arbre de processus, en utilisant le
`killSignal` de l'adaptateur (`SIGTERM` par défaut, défini à la construction comme
montré ci-dessus).

## Erreurs {#errors}

Un code de sortie non nul lève `CommandError` (`exitCode`, `signal`, `stdout`,
`stderr`, `command`, `duration`) par défaut. Désactivez ce comportement par
commande avec `.nothrow()` :

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Voir [Dépannage](./troubleshooting.md) pour la signification des codes de sortie
et les pannes courantes.

## Documentation connexe {#related-documentation}

- [Configuration du shell](./shell-config.md) - sélection du shell, échappement, dialectes
- [Dépannage local](./troubleshooting.md) - problèmes courants et solutions
- [Moteur d'exécution](../../core/execution-engine/overview.md) - architecture principale d'exécution
- [API de l'adaptateur local](../../core/execution-engine/adapters/local-adapter.md) - référence d'API
