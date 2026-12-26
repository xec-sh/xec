---
sidebar_position: 3
title: "Automatisation des déploiements"
description: "Répéter un déploiement canari Xec en local, vérifier l'artefact et tester le retour arrière avant de connecter une cible de déploiement."
slug: "/fr/docs/guides/automation/deployment"
locale: "fr"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Automatisation des déploiements {#deployment-automation}

Commencez par une [vérification CI](./ci-cd-pipelines.md) reproductible et un artefact immuable. Utilisez une commande de projet pour décider quelles cibles peuvent changer, comment vérifier le résultat et quand s'arrêter. Répétez le scénario d'échec avant de donner à la commande l'accès à un environnement partagé.

## Vue d'ensemble {#overview}

Une tâche dans `.xec/config.yaml` peut invoquer directement un outil de déploiement existant. Lorsque le projet nécessite des options et une récupération par cible, placez l'implémentation dans `.xec/commands/` et utilisez [`Deployer`](../../ops/deploy.md) depuis `@xec-sh/ops/deploy`. Appelez la commande directement depuis l'intégration continue et le terminal.

`Deployer` planifie les cibles et exécute vos hooks. Une cible est une chaîne transmise à ces hooks. Nommer un serveur n'ouvre pas de connexion vers celui-ci. Les hooks choisissent le transport, vérifient l'identité de la cible et appliquent le changement.

## Modèles de déploiement de base {#basic-deployment-patterns}

### Déploiement simple basé sur des fichiers {#simple-file-based-deployment}

Essayez ceci avec un fichier `dist/index.html` non vide issu d'un build local. L'exemple nécessite `@xec-sh/cli`, `@xec-sh/ops` et `commander` dans votre projet. Enregistrez-le sous `.xec/commands/rehearse.ts`. Les deux cibles sont des fichiers dans un nouveau répertoire temporaire. La commande ne modifie jamais votre build et ne contacte aucun serveur.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Exécutez chaque cas depuis la racine du projet. La seconde invocation échoue délibérément.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Cas | Première cible | Seconde cible | Processus |
| --- | --- | --- | --- |
| Build valide | L'empreinte correspond | L'empreinte correspond | Se termine avec succès |
| Première copie endommagée | La vérification échoue, `rolledBack: true` | `skipped: true` | Se termine avec une erreur |

Le reçu comptabilise les cibles ignorées dans `summary.failed`. Inspectez `targets` pour distinguer une vérification en échec d'une cible qui n'a jamais été touchée. La commande de projet convertit un résultat en échec en une sortie de processus en échec pour l'intégration continue.

### Déploiement basé sur Git {#git-based-deployment}

Enregistrez le commit source en même temps que l'empreinte du build. Pour la production, comparez les octets à l'empreinte du build approuvé avant toute écriture. La répétition locale calcule sa propre empreinte et ne peut détecter que les erreurs de copie. Pour les publications de paquets, utilisez l'[API de publication](../../ops/release.md).

## Déploiements sans interruption {#zero-downtime-deployments}

Maintenez la version actuelle disponible jusqu'à ce qu'un candidat réussisse une véritable sonde de disponibilité. Vérifiez la capacité, la compatibilité de la base de données et le drainage des connexions avant de router le trafic. Mesurez également les erreurs et la latence depuis l'extérieur de la cible.

### Déploiement bleu-vert {#blue-green-deployment}

`blue-green` et `all-at-once` démarrent les cibles simultanément. L'application doit néanmoins préparer l'environnement inactif, le vérifier et ne basculer le routeur que si la révision active est bien celle attendue. Conservez l'itinéraire précédent et ses ressources jusqu'à la fermeture de la fenêtre de retour arrière.

### Déploiement progressif {#rolling-deployment}

Utilisez `rolling` avec `maxConcurrent: 1` et `abortOnFirstFailure: true` lorsqu'un seul réplica peut être indisponible à la fois. Une limite plus élevée permet aux travaux déjà en cours de se terminer après l'échec d'une autre cible.

## Déploiements de conteneurs {#container-deployments}

Utilisez une empreinte d'image dans l'enregistrement de déploiement. Laissez la plateforme gérer la planification au sein d'un service et utilisez Xec pour séquencer des environnements indépendants.

### Déploiement Docker {#docker-deployment}

Vérifiez l'identité de l'image et la santé du conteneur en cours d'exécution. Contrôlez les montages persistants avant de remplacer tout conteneur qui détient un état.

### Déploiement Docker Compose {#docker-compose-deployment}

Passez en revue le projet résolu et les services concernés. Gardez les volumes de base de données et les réseaux partagés en dehors d'un retour arrière applicatif de routine.

### Déploiement Kubernetes {#kubernetes-deployment}

Attendez que la génération de charge de travail souhaitée devienne prête. Un pod sain issu d'une révision antérieure ne peut pas établir que le candidat sert les requêtes.

## Déploiements sur plateformes cloud {#cloud-platform-deployments}

Transmettez l'identifiant de révision du fournisseur issu de l'opération de déploiement à l'étape de vérification. Si une réponse est perdue, consultez cette opération avant de tenter une nouvelle écriture.

### Déploiement AWS ECS {#aws-ecs-deployment}

Identifiez la définition de tâche candidate et vérifiez ses tâches en service saines séparément du déploiement précédent.

### Déploiement Google Cloud Run {#google-cloud-run-deployment}

Vérifiez la révision candidate et enregistrez les répartitions de trafic avant de les modifier. Restaurez la répartition enregistrée si le nouvel itinéraire échoue.

### Déploiement Azure App Service {#azure-app-service-deployment}

Vérifiez l'emplacement de préproduction et ses paramètres propres avant toute permutation. Sondez ensuite le point de terminaison public et confirmez quel build il sert.

## Stratégies de déploiement {#deployment-strategies}

### Déploiement canari {#canary-deployment}

`canary` exécute d'abord la première entrée de `targets` seule. Seul un résultat réussi déclenche un déploiement progressif sur le reste. Choisissez délibérément la première entrée. Si vous avez besoin d'un pourcentage de trafic ou d'une fenêtre d'observation, implémentez cette politique dans vos hooks de routage et de vérification.

### Déploiement par indicateur de fonctionnalité {#feature-flag-deployment}

Suivez séparément la version et l'état de l'indicateur. Vérifiez que la restauration de la valeur précédente de l'indicateur est sans danger pour les données déjà écrites par le nouveau code.

## Stratégies de retour arrière {#rollback-strategies}

### Retour arrière automatisé {#automated-rollback}

Si le hook d'une cible échoue, Xec invoque son `rollback` configuré puis `onError` avec des portées de récupération distinctes. Le retour arrière peut s'exécuter après un échec dans `beforeDeploy`, vérifiez donc si quelque chose a changé. N'annulez jamais un déploiement ultérieur effectué par un autre opérateur. Une cible en échec n'annule pas automatiquement les succès antérieurs sur d'autres cibles.

`deployer.rollback()` redéploie une version connue comme saine via la même instance et nécessite un hook de retour arrière. Son historique de versions réside en mémoire. Pour un job CI ultérieur, persistez la version précédente, les identités des cibles et le résultat du déploiement dans un stockage à accès contrôlé. Testez la restauration avec de véritables vérifications de compatibilité des données avant d'activer le retour arrière automatique.

## Configuration du déploiement {#deployment-configuration}

### Configuration par environnement {#environment-based-config}

Résolvez un nom d'environnement validé vers une liste de cibles autorisées. Conservez les secrets dans l'environnement de déploiement. Définissez un `timeout` par cible en millisecondes et transmettez le `signal` du hook aux opérations qui prennent en charge l'annulation.

## Bonnes pratiques {#best-practices}

### 1. Vérifications préalables au déploiement {#1-pre-deployment-checks}

Vérifiez l'identité prévue, l'empreinte de l'artefact, la révision actuelle, la capacité et le chemin de récupération avant la première modification. Échouez sur une cible inconnue.

### 2. Notifications de déploiement {#2-deployment-notifications}

Notifiez le responsable à l'aide du résultat enregistré. Signalez séparément l'échec du déploiement, l'échec du retour arrière et l'échec de la notification.

### 3. Journalisation des déploiements {#3-deployment-logging}

Conservez la version, la cible, la durée et le résultat. La répétition affiche l'intégralité du résultat local. Pour la production, masquez les erreurs et les identifiants avant de publier tout rapport.

## Dépannage {#troubleshooting}

### Problèmes fréquents {#common-issues}

| Observation | Vérification |
| --- | --- |
| Chaque cible réussit immédiatement | Sans `verify` ni `healthCheck`, le contrôle d'intégrité par défaut réussit. |
| La sonde configurée ne s'exécute jamais | Un `verify` personnalisé remplace la vérification intégrée. Appelez `await ctx.healthCheck()` dans ce hook pour l'inclure. |
| Un déploiement distribué a partiellement échoué | Inspectez chaque cible, y compris `skipped`, `rollbackError` et `handlerError`. Réconciliez l'état en production avant de réessayer. |
| Une requête expirée a peut-être modifié la cible | Lisez la révision active et l'état de l'opération. Évitez les nouvelles tentatives à l'aveugle. |

## Étapes suivantes {#next-steps}

Consultez [commandes personnalisées](../../commands/custom/creating-commands.md) pour l'enregistrement des commandes et [automatisation des tests](./testing.md) pour tester les chemins d'échec.

## Résumé {#summary}

Utilisez la même commande pour répéter à la fois le succès et l'échec. Avant la mise en production, remplacez les opérations sur fichiers temporaires par un mécanisme de déploiement vérifié et prouvez qu'un candidat en échec laisse une version fonctionnelle disponible.
