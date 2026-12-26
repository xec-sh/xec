---
sidebar_position: 4
title: "Automatisation des tests"
description: "Exécutez des tests ciblés via les tâches Xec et vérifiez que l'échec d'un prérequis bloque les actions suivantes."
slug: "/fr/docs/guides/automation/testing"
locale: "fr"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Automatisation des tests {#test-automation}

Une bonne commande de test permet de reproduire un échec en local et indique à la CI quand s'arrêter. Testez également l'automatisation elle-même. En particulier, une vérification en échec doit empêcher l'exécution de toute action qui en dépend.

## Vue d'ensemble {#overview}

Choisissez la plus petite interface adaptée à la suite.

| Besoin | Responsable |
| --- | --- |
| Assertions, fixtures, snapshots et rapports de test | Le lanceur de tests existant |
| Une commande nommée ou des vérifications ordonnées | Une tâche dans `.xec/config.yaml` |
| Options, plan lisible par machine ou graphe de dépendances | Une commande de projet dans `.xec/commands/` utilisant Ops |
| Versions de runtime, conteneurs de services et rétention des rapports | Le fournisseur de CI |

## Tests unitaires de l'automatisation {#unit-testing-automation}

### Lanceur de tests de base {#basic-test-runner}

L'[exemple CI](./ci-cd-pipelines.md#simple-build-pipeline) définit `ci:unit` et la tâche englobante `ci`. Dans un projet où la CLI publiée est installée, exécutez d'abord la plus petite suite en échec, puis parcourez le chemin complet.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Si un paquet définit déjà sa propre commande de test unitaire, pointez la tâche vers cette commande. Conservez la configuration du lanceur de tests et la sélection des fichiers au même endroit.

### Gestionnaire de suites de tests {#test-suite-manager}

Pour un graphe de dépendances, testez le résultat observable d'un échec. Avec `@xec-sh/ops` dans les dépendances de développement du projet, enregistrez ceci sous `.xec/tests/gate.test.mjs`. Ce test lance un véritable processus Node qui se termine avec le code 7 et vérifie que la fonction dépendante ne s'exécute jamais.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Ajoutez une tâche au mappage `tasks` existant dans `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Le test réussit lorsque le pipeline interne échoue de la manière attendue. Supprimez `dependsOn` dans une copie jetable et confirmez que le test détecte l'erreur. Restaurez-le avant d'ajouter `- task: test:automation` aux étapes de `ci`. Pour les vérifications en production, propagez un résultat de pipeline en échec à l'appelant. L'[API Pipeline](../../ops/pipeline.md) documente également l'annulation et les observateurs.

## Tests d'intégration {#integration-testing}

### Tests d'API {#api-testing}

Démarrez une instance jetable sur un port unique. Attendez l'identité de service et l'état de disponibilité attendus avec une échéance. Sollicitez une requête publique, vérifiez sa réponse et contrôlez tout effet persisté via une seconde requête. Un port qui accepte les connexions prouve seulement que quelque chose écoute.

### Tests de base de données {#database-testing}

Donnez à chaque worker une base de données ou un schéma dont il est propriétaire. Exécutez les vraies migrations et exercez une transaction via le même pilote que celui utilisé par l'application. Pour une écriture réessayée, vérifiez le nombre final de lignes et leurs valeurs. Enregistrez une base de données manquante comme un prérequis non satisfait lorsque le job promet une couverture d'intégration.

## Tests de bout en bout {#end-to-end-testing}

### Tests navigateur avec Playwright {#browser-testing-with-playwright}

Compilez une seule fois, vérifiez les routes générées et servez cette même sortie au navigateur. Testez une URL directe, un rechargement, la navigation côté client et le focus clavier. Incluez une vérification avant hydratation si le produit promet un contenu rendu côté serveur.

La tâche `docs:build` du dépôt Xec exécute Lumen et la vérification des routes. Son workflow de site web exécute ensuite les exemples CLI documentés et la suite navigateur. Le job navigateur provisionne Chromium explicitement. Conservez une trace en cas d'échec et supprimez les identifiants et données personnelles avant de la partager.

### Tests mobiles {#mobile-testing}

Testez la petite fenêtre d'affichage avec des saisies tactiles et la navigation au clavier. Incluez l'ouverture d'un menu, un changement de route et un retour à la page précédente. Suivez la couverture sur appareil physique séparément de l'émulation navigateur.

## Tests de performance {#performance-testing}

### Tests de charge {#load-testing}

Conservez l'artefact, la machine, le jeu de données et la répartition des requêtes fixes. Mesurez une référence, préchauffez le service, puis exécutez la même charge de travail sur le candidat. Séparez les échantillons à froid et à chaud. Rapportez ensemble le nombre d'échantillons, le taux d'erreur, le débit et les centiles de latence.

### Tests de stress {#stress-testing}

Utilisez un environnement isolé et définissez une condition d'arrêt avant d'augmenter la concurrence. Vérifiez comment le service récupère lorsque le trafic revient à la normale. Capturez l'utilisation des ressources et les requêtes incomplètes afin qu'un débit plus faible ne puisse pas ressembler à une amélioration de latence.

## Tests de sécurité {#security-testing}

### Analyse de vulnérabilités {#vulnerability-scanning}

Exécutez l'audit de dépendances du projet sur le graphe verrouillé. Gardez le rapport d'audit lié à l'empreinte de son fichier de verrouillage. Signalez les données d'avis de sécurité indisponibles comme une vérification incomplète. Un test d'accès refusé doit vérifier que l'enregistrement protégé est resté inchangé en plus de contrôler la réponse.

## Gestion des données de test {#test-data-management}

### Générateur de données de test {#test-data-generator}

Conservez les données synthétiques dans les fixtures du lanceur de tests. Enregistrez la graine aléatoire et l'identifiant du worker avec chaque échec. Si un test doit faire avancer le temps, injectez une horloge ou utilisez les contrôles temporels du lanceur. Conservez de vraies horloges pour les tests d'échéance et d'annulation.

## Tests en continu {#continuous-testing}

### Tests en mode surveillance {#watch-mode-testing}

Exposez une tâche locale distincte pour la commande watch du lanceur de tests. La CI a besoin d'une invocation finie avec une échéance. Un processus watch qui a affiché un résultat réussi détient toujours des ressources tant qu'il ne s'est pas terminé.

### Analyse d'impact des tests {#test-impact-analysis}

Utilisez le graphe de dépendances de l'outil d'espace de travail pour identifier les paquets affectés. Incluez les dépendants des interfaces publiques modifiées. Un changement de fichier de verrouillage, de configuration partagée ou d'automatisation peut affecter plusieurs paquets : exécutez la suite élargie lorsque l'ensemble affecté est incertain.

## Rapports de test {#test-reporting}

### Rapporteur de tests complet {#comprehensive-test-reporter}

Conservez le rapport du lanceur de tests pour le détail des assertions et utilisez le résultat du pipeline pour expliquer quelles étapes ont été exécutées.

| Champ | Interprétation |
| --- | --- |
| `status` | État global `success`, `failed` ou `cancelled`. |
| `steps[].skipped` | Inspectez la condition ou le prérequis en échec. Une étape ignorée ne fournit aucune preuve de test réussi. |
| `steps[].continued` | Une étape en échec a été autorisée à continuer. Examinez-la avant d'accepter le résultat. |
| `steps[].outputTruncated` | La sortie conservée est partielle. Préservez un rapport approprié du lanceur de tests. |

## Bonnes pratiques {#best-practices}

### 1. Isolation des tests {#1-test-isolation}

Créez les ressources par exécution et enregistrez le nettoyage dès que la propriété est établie. Fermez les clients avant d'arrêter leurs services. Faites remonter les échecs de nettoyage en même temps que l'échec initial du test.

### 2. Gestion des tests instables {#2-flaky-test-management}

Conservez le premier échec, sa graine aléatoire et les entrées exactes. Réessayez une vérification de disponibilité en lecture seule dans la limite de son échéance. Pour une écriture dont la réponse a été perdue, réconciliez l'opération d'origine avant d'émettre une autre requête.

### 3. Parallélisation des tests {#3-test-parallelization}

Budgétez les workers à travers toutes les couches. Deux jobs CI exécutant trois suites avec quatre workers chacun peuvent utiliser 24 workers. Fixez les limites là où le travail est planifié et mesurez les connexions à la base de données, la mémoire et la contention disque.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

| Symptôme | Diagnostic |
| --- | --- |
| Une action dépendante s'est exécutée après un échec | Vérifiez les noms dans `dependsOn` et tout paramètre `continueOnError`. |
| La tâche reste bloquée après des tests réussis | Vérifiez le mode watch, les sockets ouverts et les hooks de nettoyage. |
| Une fonction avec délai continue de tourner | Passez `ctx.signal` à l'opération attendue et attendez le nettoyage. Les étapes par fonction exigent une coopération. |
| Les tests navigateur passent sur une ancienne sortie | Vérifiez le répertoire servi et la révision issue de l'étape de build. |

## Étapes suivantes {#next-steps}

- [Tester les commandes de projet](../../commands/custom/command-testing.md)
- [Intégration GitHub Actions](../../recipes/integration/github-actions.md)
- [Répéter un échec de déploiement](./deployment.md#simple-file-based-deployment)

## Résumé {#summary}

Un rapport de test utile identifie l'assertion en échec, le travail qui a été ignoré et les ressources qui nécessitent encore un nettoyage. Exercez ce circuit de rapport avant de lui faire confiance pour conditionner un déploiement.
