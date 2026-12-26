---
title: "Étendre Xec"
description: "Composer et étendre le moteur sans système de plugins"
slug: "/fr/docs/core/execution-engine/api/extensions"
locale: "fr"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Étendre Xec {#extending-xec}

Xec ne dispose pas de système de plugins, et c'est délibéré. `$` est une
fonction et `$.with()` renvoie un autre `$` : les façons dont vous composez déjà
des fonctions et des objets en TypeScript sont les façons d'étendre Xec. Rien
n'a besoin d'être enregistré, et rien de ce que vous construisez ne peut être
cassé par un changement de contrat de plugin.

Cette page présente les quatre points d'extension existants : les moteurs
configurés, les fonctions enveloppes, les événements et la configuration à
l'échelle du processus.

## Moteurs configurés {#configured-engines}

`$.with(config)` renvoie un nouveau moteur qui embarque vos paramètres.
L'original reste intact, si bien qu'un préréglage est simplement une valeur que
vous pouvez exporter et partager.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Les préréglages se composent, car le résultat de `.with()` possède lui aussi
`.with()` :

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Le même appel sélectionne une cible, ce qui permet de spécialiser un préréglage
pour un environnement donné :

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Fonctions enveloppes {#wrappers}

Pour ajouter du comportement plutôt que de la configuration, enveloppez `$`.
C'est une fonction ordinaire, donc une enveloppe est une fonction ordinaire.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Pour tout ce qui ne s'applique pas par commande — une étape de déploiement, une
vérification de santé, une publication — écrivez une simple fonction asynchrone
qui accepte un moteur. Elle fonctionne alors sur chaque environnement sans savoir
lequel elle a reçu :

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Cette signature — prendre un moteur, renvoyer un résultat — constitue tout le
modèle d'extension. C'est pourquoi une étape écrite pour un environnement
s'exécute sans modification sur un autre.

## Événements {#events}

Le moteur émet des événements pour les commandes, les connexions, les
transferts et la mise en cache. Utilisez-les pour la journalisation, les
métriques et les pistes d'audit.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Les valeurs sensibles sont masquées avant l'émission d'un événement, si bien
qu'un écouteur qui écrit dans un journal ne peut pas divulguer un mot de passe
apparu dans une commande.

### Noms des événements {#event-names}

| Groupe | Événements |
|---|---|
| Commandes | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Fichiers | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Connexions | `connection:open`, `connection:close` |
| Cache | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Nouvelles tentatives | `retry:attempt`, `retry:success`, `retry:failed` |
| Fichiers temporaires | `temp:create`, `temp:cleanup` |

### Motifs et filtres {#patterns-and-filters}

`onFiltered` accepte un caractère générique `*`, ainsi qu'un prédicat optionnel
qui décide si l'écouteur doit s'exécuter.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Les écouteurs sont fortement typés par événement : `event.duration` sur un
événement `command:complete` et `event.host` sur un événement `ssh:connect` sont
tous deux vérifiés à la compilation.

## Configuration à l'échelle du processus {#process-wide-configuration}

`configure()` définit les valeurs par défaut pour le `$` par défaut. Appelez-la
une seule fois, au démarrage.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Préférez `$.with()` dès que possible. `configure()` modifie une variable
globale : elle convient donc au point d'entrée d'un programme, mais pas à une
bibliothèque.

Pour modifier la configuration pour une partie d'un programme plutôt que pour
l'ensemble, utilisez `within()`, qui confine le changement à sa propre portée,
y compris entre tâches concurrentes :

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adaptateurs personnalisés {#custom-adapters}

`$.registerAdapter(name, adapter)` existe, mais `BaseAdapter` ne fait pas partie
de l'API publique : il n'est donc pas possible actuellement d'écrire un
adaptateur en dehors de ce paquet. Si vous avez besoin que Xec atteigne un
environnement qu'il ne prend pas en charge, ouvrez une issue plutôt que de
contourner cette limite — un nouvel environnement modifie le contrat de base et
doit être examiné comme tel.

Pour exécuter un outil pour lequel Xec ne dispose pas encore d'adaptateur,
enveloppez la propre CLI de l'outil dans une fonction prenant un moteur, comme
indiqué dans [Fonctions enveloppes](#wrappers). Cela garde le site d'appel
uniforme sans prétendre que l'environnement est natif.
