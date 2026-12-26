---
title: "Composants"
description: "Sortie de journaux, notes, encadrés, indicateurs d'activité, barres de progression et exécuteurs de tâches"
slug: "/fr/docs/kit/components"
locale: "fr"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Composants {#components}

Les composants de sortie partagent l'esthétique des invites : une barre guide à gauche, des symboles thématiques et de l'Unicode avec repli ASCII.

## log {#log}

Sortie sur une ligne par niveau de gravité.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Chaque niveau puise son symbole dans le thème (rôles `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Ouvrir et fermer un flux d'invites :

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Blocs de message encadrés. Tous deux prennent `(message, title?, opts?)` :

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

L'objet renvoyé : `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` pour mettre à jour le texte en cours d'exécution, `clear()` et `isCancelled`.

Options :

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` désactive le rendu, les temporisateurs, les entrées et les écouteurs de processus tout en conservant les méthodes de l'indicateur. Utilisez-le pour les commandes silencieuses ou à sortie machine.

Les animations personnalisées transmettent directement `frames: string[]` et `delay: number`. Les sorties vers un tube (pipe) ou en CI utilisent une progression par ajout uniquement avec un battement périodique. `accessible: true` sélectionne également du texte brut par ajout uniquement dans un terminal. Passez `input`, `output` et `signal` pour relier l'indicateur à l'opération qui le possède. `stop` signale le succès, `error` signale l'échec et `cancel` signale l'annulation. Chaque complétion restaure le terminal et retire ses écouteurs.

## progress {#progress}

Une barre de progression reprenant le cycle de vie du spinner avec `advance` en plus :

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Exécuter une liste de fonctions, chacune derrière son propre spinner :

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Un bloc de journalisation en direct sous un titre qui se replie lorsque la tâche se termine — sortie affichée pendant l'exécution, résumé conservé une fois terminé :

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

En CI, dans un tube ou en mode accessible, chaque message est émis immédiatement et la complétion ajoute son résultat une seule fois. `limit` borne la fenêtre d'affichage en direct dans le terminal. `retainLog` conserve les anciennes lignes de la fenêtre pour le rapport final dans le terminal.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Les fragments bruts sont joints au sein de leur groupe. Les commandes de terminal dans les titres et les données sont supprimées tandis que le style d'affichage est conservé. La sortie accessible supprime également le style.

## stream {#stream}

Écrire un itérable asynchrone vers le terminal avec le style des invites — pratique pour acheminer la sortie d'un processus avec l'apparence du kit :

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` et `error` acceptent les mêmes options de sortie, de guide, d'espacement et d'accessibilité que `log`. Chaque fragment est du texte ; incluez donc les caractères de saut de ligne là où une nouvelle ligne est souhaitée. La sortie s'ajuste également à la largeur de la destination tout en préservant les graphèmes Unicode et le style répartis sur plusieurs fragments.

La promesse renvoyée attend les écritures vers la destination et rejette en cas d'erreur de la source ou de la destination. Une sortie anticipée ferme l'itérateur source. L'annulation est vérifiée entre les fragments d'entrée ; passez donc le même `AbortSignal` aux producteurs susceptibles d'attendre sur des entrées/sorties. Les charges utiles de séquences de contrôle sont écartées de manière incrémentielle avec une mémoire bornée.

## Voir aussi {#see-also}

- [Invites](./prompts.md)
- [Tableaux](./table.md)
- [Couleurs et thèmes](./theming.md)
