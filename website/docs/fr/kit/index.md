---
title: "Bibliothèque Kit"
description: "Invites de terminal, indicateurs de chargement, tableaux et couleurs pour les applications en ligne de commande"
slug: "/fr/docs/kit"
locale: "fr"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Bibliothèque Kit {#kit-library}

`@xec-sh/kit` fournit l'interface de terminal pour la CLI de Xec et fonctionne comme une bibliothèque autonome pour les invites interactives, les indicateurs de chargement (`spinners`), les barres de progression, les tableaux et les couleurs. Elle prend en charge Node.js 20+ et Bun 1.2+. Kit 0.13 ne possède aucune dépendance d'exécution. Les contrôles de terminal et les couleurs partagent le module ANSI propre à Kit.

Configurez le [registre du projet](../introduction/installation.md#project-installation) pour npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Le cœur des invites est adapté de [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Un flux d'invite complet {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Où trouver chaque fonctionnalité {#what-is-where}

| Domaine | Exports | Page |
|---------|---------|------|
| Invites de saisie | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Invites](./prompts.md) |
| Composants de sortie | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Composants](./components.md) |
| Tableaux | `table`, `interactiveTable`, `exportToCSV` et autres exportateurs | [Tableaux](./table.md) |
| Couleurs et thème | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Couleurs et thèmes](./theming.md) |

## Règles de conception {#design-rules}

- **Chaque invite est annulable.** Ctrl-C, Échap et un signal annulé renvoient `CANCEL_SYMBOL`. `isCancel` affine le type du résultat avant utilisation. Un groupe annulé interrompt ses invites restantes.
- **Un thème, sept rôles.** Les composants ne codent jamais de couleurs en dur — ils puisent dans un thème (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) qu'un seul appel `updateSettings` restyle. Voir [Couleurs et thèmes](./theming.md).
- **Unicode avec repli ASCII.** Les symboles, trames d'indicateurs de chargement et bordures se dégradent automatiquement sur les terminaux sans prise en charge Unicode.
- **La sortie accessible est partagée.** Les options par appel, les paramètres globaux et `ACCESSIBLE` sélectionnent un rendu en ajout seul pour les invites et les indicateurs.
- **La validation est extensible.** Les invites acceptent une fonction simple ou n'importe quel validateur [Standard Schema](https://standardschema.dev) avec des résultats synchrones ou asynchrones. Voir [Invites](./prompts.md#validation).

## Utilisation dans les scripts Xec {#use-in-xec-scripts}

Les scripts Xec disposent de Kit sans l'installer — il est accessible via la variable globale `kit` et via `prism` pour les couleurs :

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Exécuter la galerie de composants {#run-the-component-gallery}

Chaque exemple de Kit est exécutable avec Bun depuis la racine du dépôt, sans compiler le paquet :

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

La [galerie de 21 exemples](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) couvre les invites, la validation, la complétion, les tableaux, le streaming, les thèmes et l'annulation. Les exemples du workspace importent le point d'entrée source public ; les applications installées importent `@xec-sh/kit`. Les exemples conservent l'état en mémoire et utilisent des valeurs synthétiques ; ils ne déploient pas d'infrastructure.

L'assistant de couleurs de terminal de Kit s'appelle `prism`. Il est distinct du système de conception React Omnitron Prism utilisé pour afficher ce site de documentation.

## Voir aussi {#see-also}

- [Invites](./prompts.md)
- [Composants](./components.md)
- [Tableaux](./table.md)
- [Couleurs et thèmes](./theming.md)
