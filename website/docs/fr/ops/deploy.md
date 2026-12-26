---
sidebar_position: 2
sidebar_label: "Déploiement"
title: "Moteur de déploiement"
description: "Hooks de déploiement explicites, concurrence par cible, vérification et reprise"
slug: "/fr/docs/ops/deploy"
locale: "fr"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Moteur de déploiement {#deployment-engine}

`Deployer` coordonne des hooks pour une liste d'identifiants de cibles. Ces hooks effectuent le
déploiement et tout basculement de trafic. Un nom de cible seul ne sélectionne pas une connexion SSH :
`ctx.exec` s'exécute localement à moins que sa `Command` ne nomme explicitement un adaptateur.

## Utilisation de base {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

Dans cet exemple, `deployctl` est la commande de déploiement propre à l'application. Xec prend en
charge le transport, l'annulation et les résultats d'exécution ; l'application définit comment une
version devient active.

## Stratégies {#strategies}

| Stratégie | Ordonnancement |
| --- | --- |
| `rolling` | Au plus `maxConcurrent` cibles ; la limite par défaut est de un. |
| `canary` | Première cible d'abord, vérification, puis déploiement progressif sur les cibles restantes. |
| `all-at-once` | Démarre toutes les cibles simultanément. |
| `blue-green` | Même ordonnancement concurrent des hooks ; le provisionnement et le basculement du trafic restent des responsabilités explicites des hooks. |

`strategy` est requis. Avec `abortOnFirstFailure`, l'ordonnancement `rolling` cesse d'admettre de
nouvelles cibles après un échec, mais attend toutes les cibles en cours d'exécution. Les cibles non
tentées sont enregistrées avec `skipped: true` et `success: false`.

## Vérifications de santé {#health-checks}

Une vérification de santé configurée s'exécute après le hook de déploiement sauf si un hook
`verify` personnalisé la remplace. Si une URL et une commande sont toutes deux fournies, les deux
doivent réussir. `retries` compte les tentatives ; `interval` correspond au délai entre les
tentatives infructueuses.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` est une source shell locale de confiance. Un espace réservé `{{target}}` non
entouré de guillemets est remplacé par un argument protégé pour le shell. N'entourez pas cet espace
réservé de guillemets shell supplémentaires. Privilégiez `verify` et un modèle `ctx.exec` ordinaire ou
un vecteur d'arguments littéraux pour des vérifications plus complexes.

## Hooks {#hooks}

| Hook | Quand |
| --- | --- |
| `beforeDeploy` | Avant le déploiement de la cible. |
| `deploy` | Action de déploiement requise. |
| `verify` | Vérification optionnelle ; renvoyer faux fait échouer la cible. |
| `afterDeploy` | Après une vérification réussie. |
| `rollback` | Reprise explicite après l'échec d'une cible. |
| `onError` | Gestion d'erreur une fois la reprise terminée. |

Le contexte contient `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`,
`healthCheck()` et `log()`. Les gabarits échappent les données substituées. Les commandes sous forme
de chaînes restent prises en charge en tant que source shell de confiance. Les deux formes renvoient
une promesse de `ExecutionResult` de Core et rejettent lors d'un code de sortie non nul inattendu.

Toutes les commandes `ctx.exec` démarrées sont attendues avant la fin de l'opération du hook. Utilisez
une `Command` avec `throwOnNonZeroExit: false` pour un résultat non nul attendu. `env` et `cwd` dans
la configuration de déploiement s'appliquent aux commandes locales des hooks.

## Restauration {#rollback}

L'échec d'une cible invoque son hook de restauration configuré uniquement une fois l'opération
d'origine réglée. La reprise reçoit une nouvelle portée d'annulation bornée. `rolledBack: true`
signifie que ce hook s'est terminé avec succès ; `rollbackError` et `handlerError` exposent les
échecs de reprise ou du gestionnaire d'erreurs.

La méthode explicite `deployer.rollback()` redéploie la dernière version reconnue fonctionnelle via
les hooks de déploiement. Après un déploiement réussi, il s'agit de la version réussie précédente ;
après un déploiement échoué, il s'agit de la dernière version réussie. L'historique des versions est
conservé en mémoire, et un premier déploiement en échec ne dispose d'aucune version valide à
restaurer.

## Résultat {#result}

`success` exige des résultats positifs pour chaque cible. `targets` préserve l'ordre configuré et
inclut les champs d'erreur, de durée et de reprise. `summary` comptabilise le nombre total de cibles,
les cibles réussies, les échecs et les hooks de restauration réussis.

## Annulation {#cancellation}

`deploy(version, { signal })` et `rollback({ signal })` acceptent un `AbortSignal`. Les commandes
Core héritent de l'annulation et d'une échéance par cible (`timeout`, cinq minutes par défaut). Les
hooks personnalisés doivent transmettre `ctx.signal` aux travaux asynchrones. L'opération attend le
nettoyage des hooks et la fin des commandes natives ; elle ne renvoie pas de succès tant que ceux-ci
sont encore en cours d'exécution.
