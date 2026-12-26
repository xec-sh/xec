---
title: "Invites interactives"
description: "Invites de texte, sélection, confirmation et date avec validation et annulation"
slug: "/fr/docs/kit/prompts"
locale: "fr"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Invites interactives {#prompts}

Chaque invite renvoie une promesse. Ctrl-C, Échap et un `signal` abandonné résolvent la promesse avec `CANCEL_SYMBOL`. Vérifiez avec `isCancel` avant d'utiliser la valeur. Les erreurs provenant du rendu, des fonctions de rappel ou des flux rejettent la promesse après le nettoyage du terminal.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Saisie sur une seule ligne.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Options : `message` (requis), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Saisie sur plusieurs lignes. `Enter` insère un saut de ligne ; appuyer deux fois sur `Enter` à la fin de la saisie valide l'envoi.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Avec `showSubmit: true`, un bouton `[ submit ]` s'affiche sous l'éditeur : `Tab` lui donne le focus, `Enter` sur le bouton envoie la saisie, et `Enter` à l'intérieur de l'éditeur insère toujours un saut de ligne.

Options : tout ce que `text` accepte, plus `showSubmit` (`false` par défaut).

## confirm {#confirm}

Basculer oui/non, touches fléchées ou `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Saisie masquée.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Choix unique dans une liste.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Les options acceptent des tableaux en lecture seule et préservent les types littéraux de valeur. Une chaîne, un nombre ou un booléen peut utiliser sa valeur comme libellé. Les objets exigent un `label` explicite. Les utilitaires génériques peuvent toujours fournir `{ value, label }`. Les choix désactivés sont exclus de la validation et du déplacement du curseur. `maxItems` plafonne la fenêtre visible. `initialValue` présélectionne une option activée. `showInstructions: false` masque le pied de page d'aide clavier.

## multiselect {#multiselect}

Choix multiple ; `Space` bascule la sélection, `Enter` valide.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Sélection multiple avec des options regroupées sous des en-têtes de groupe ; sélectionner un en-tête sélectionne le groupe.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Sélection filtrée par saisie sur une liste fixe d'options.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` offre la même recherche avec sélection multiple. `autocomplete({ completeOnTab: true, ... })` copie le choix ciblé dans le champ de recherche avec Tab. L'invite publique `path` active la complétion par défaut. Les valeurs zéro, false et chaîne vide restent des valeurs d'option valides.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Saisissez un chemin pour affiner les choix, utilisez Tab pour compléter l'entrée ciblée et Entrée pour valider.

## selectKey {#selectkey}

Répondez par une seule pression de touche — le `value` de l'option correspond à la touche.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Sélecteur de date ; les touches fléchées déplacent la sélection entre le jour, le mois et l'année.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Options : `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Les noms des mois et les messages de plage se localisent via `updateSettings({ date: { ... } })`.

## group {#group}

Exécute plusieurs invites à la suite et rassemble les réponses dans un seul objet. Chaque entrée reçoit les `results` précédents.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

L'annulation arrête le groupe avant les invites suivantes. `onCancel` reçoit les `results` partiels complétés et le symbole exact d'annulation comme `reason`. Le groupe attend un rappel asynchrone, puis renvoie `CANCEL_SYMBOL`. L'appelant conserve la maîtrise de toute terminaison de processus.

## Validation {#validation}

`text`, `multiline`, `password` et `date` acceptent une option `validate` : soit une fonction renvoyant une erreur `string`/`Error` (ou `undefined` pour accepter), soit un validateur [Standard Schema](https://standardschema.dev) tel que Zod, Valibot ou ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

La validation s'exécute lors de l'envoi et accepte des rappels et schémas asynchrones. L'invite affiche `settings.messages.validating` pendant l'attente du résultat. L'annulation reste disponible, et un résultat tardif ne peut pas rouvrir une invite terminée.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Annulation {#cancellation}

Chaque invite se résout avec le `CANCEL_SYMBOL` exporté lorsque l'utilisateur annule. `isCancel` est le garde de type :

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Les invites acceptent un `AbortSignal` via `signal` ainsi que des flux `input`/`output` personnalisés. Le mode du terminal, la visibilité du curseur et les écouteurs associés sont restaurés sur chaque chemin de sortie. Un signal déjà abandonné avant l'appel renvoie l'annulation sans prendre possession du terminal.

## Sortie accessible {#accessible-output}

`accessible: true` effectue un rendu des mises à jour d'invite en ajout uniquement. Il supprime les séquences de contrôle du terminal et conserve du texte ordinaire pour les lecteurs d'écran de terminal et les transcriptions. Le même résolveur est utilisé par les invites, les indicateurs, les journaux et les flux.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

L'option par appel prime sur les paramètres globaux, suivis de la variable d'environnement `ACCESSIBLE`. Un `false` explicite désactive cette préférence. Les valeurs d'environnement vides, `0` et `false` sont traitées comme désactivées. Les invites interactives nécessitent toujours une entrée. Les applications en ligne de commande doivent choisir un chemin non interactif explicite pour la CI et les redirections par tube.

## Clavier {#keyboard}

Les touches fléchées assurent la navigation ; `h`/`j`/`k`/`l` fonctionnent partout comme alias vim, `Escape` annule. Des alias supplémentaires s'enregistrent via `updateSettings({ aliases: { w: 'up' } })` — voir [Couleurs et thèmes](./theming.md#global-settings).

## Voir aussi {#see-also}

- [Composants](./components.md) - Indicateurs de chargement, barres de progression, notes
- [Tableaux](./table.md) - Tableaux statiques et interactifs
- [Couleurs et thèmes](./theming.md) - Changer le style de toutes les invites d'un seul coup
