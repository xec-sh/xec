---
title: "Recueil de recettes Xec"
description: "Recettes pratiques et exemples concrets pour les cas d'usage courants de Xec"
slug: "/fr/docs/recipes"
locale: "fr"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Recueil de recettes Xec {#xec-recipes-cookbook}

Bienvenue dans le recueil de recettes Xec — une collection de recettes adaptables pour les tâches d'automatisation courantes utilisant le système universel d'exécution de commandes de Xec.

## 📚 Catégories de recettes {#-recipe-categories}

### 🚀 [Déploiement](deployment/node-app-deploy.md) {#-deployment}
Stratégies de déploiement et vérifications d'acceptation explicites

- **[Déploiement d'application Node.js](deployment/node-app-deploy.md)** - Déployer des applications Node.js avec une transition maîtrisée
- **[Déploiement de site statique](deployment/static-site-deploy.md)** - Déployer vers des CDN, S3, Nginx, et plus encore
- **[Déploiement de conteneurs Docker](deployment/docker-deploy.md)** - Orchestration et gestion de conteneurs
- **[Déploiement Kubernetes](deployment/k8s-deploy.md)** - Déployer vers des clusters Kubernetes avec Helm

### 🔧 [Maintenance](maintenance/backup-restore.md) {#-maintenance}
Maintenance système et excellence opérationnelle

- **[Agrégation de journaux](maintenance/log-aggregation.md)** - Inspecter les sources et vérifier la collecte centralisée
- **[Sauvegarde et restauration](maintenance/backup-restore.md)** - Stratégies complètes de sauvegarde
- **[Contrôles de santé](maintenance/health-checks.md)** - Surveillance des services et alertes
- **[Renouvellement de certificats](maintenance/certificate-renewal.md)** - Gestion des certificats SSL/TLS

### 💻 [Développement](development/database-setup.md) {#-development}
Workflows de développement et configuration d'environnement

- **[Configuration de base de données](development/database-setup.md)** - Configuration de base de données locale
- **[Simulation d'API](development/api-mocking.md)** - Serveurs fictifs pour le développement
- **[Génération de données de test](development/test-data.md)** - Générer des fixtures de test déterministes
- **[Workflows de rechargement à chaud](development/hot-reload.md)** - Développement en direct avec rechargement à chaud

### 🔌 [Intégration](integration/github-actions.md) {#-integration}
Intégrations de services et d'outils tiers

- **[GitHub Actions](integration/github-actions.md)** - CI/CD avec GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Pipelines CI/CD GitLab
- **[Jenkins](integration/jenkins.md)** - Automatisation Jenkins
- **[Services AWS](integration/aws-integration.md)** - Intégration des services AWS

## 🎯 Comment utiliser ce recueil {#-how-to-use-this-cookbook}

### Structure d'une recette {#recipe-structure}

Chaque recette suit une structure cohérente :

1. **Problème** - Le défi à relever
2. **Solution** - Comment Xec le résout
3. **Exemple rapide** - Exemple minimal fonctionnel
4. **Recette complète** - Implémentation complète avec tous les détails
5. **Exemples d'utilisation** - Schémas d'utilisation courants
6. **Bonnes pratiques** - Approches recommandées
7. **Dépannage** - Problèmes courants et solutions
8. **Sujets connexes** - Liens vers des recettes apparentées

### Vérification du code {#code-verification}

Les exemples JavaScript et TypeScript sont vérifiés par rapport aux types publics de Xec. Les commandes qui utilisent des services distants, des bases de données ou des fournisseurs cloud nécessitent également les outils nommés, les identifiants et les scripts propres à l'application. La vérification de type n'établit pas une garantie de déploiement ou de restauration en production : exécutez les vérifications d'acceptation de chaque recette dans l'environnement cible.

### Démarrer {#getting-started}

1. **Choisissez une recette** qui correspond à votre cas d'usage
2. **Copiez la configuration** dans votre `.xec/config.yaml`
3. **Adaptez les scripts** à vos besoins spécifiques
4. **Exécutez les commandes** comme indiqué dans les exemples d'utilisation

## 🔍 Trouver la bonne recette {#-finding-the-right-recipe}

### Par cas d'usage {#by-use-case}

**Déployer des applications :**
- Applications web → [Déploiement Node.js](deployment/node-app-deploy.md)
- Sites web statiques → [Déploiement de site statique](deployment/static-site-deploy.md)
- Applications conteneurisées → [Déploiement Docker](deployment/docker-deploy.md)
- Microservices → [Déploiement Kubernetes](deployment/k8s-deploy.md)

**Gérer l'infrastructure :**
- Gestion des journaux → [Agrégation de journaux](maintenance/log-aggregation.md)
- Protection des données → [Sauvegarde et restauration](maintenance/backup-restore.md)
- Surveillance → [Contrôles de santé](maintenance/health-checks.md)
- Certificats SSL → [Renouvellement de certificats](maintenance/certificate-renewal.md)

**Workflows de développement :**
- Développement local → [Rechargement à chaud](development/hot-reload.md)
- Configuration de base de données → [Configuration de base de données](development/database-setup.md)
- Développement d'API → [Simulation d'API](development/api-mocking.md)
- Tests → [Génération de données de test](development/test-data.md)

**Automatisation CI/CD :**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Intégration Jenkins](integration/jenkins.md)
- AWS → [Intégration AWS](integration/aws-integration.md)

### Par technologie {#by-technology}

**Technologies de conteneurs :**
- Docker → [Déploiement Docker](deployment/docker-deploy.md)
- Kubernetes → [Déploiement Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Voir les recettes de déploiement Docker

**Plateformes cloud :**
- AWS → [Intégration AWS](integration/aws-integration.md), [Déploiement de site statique](deployment/static-site-deploy.md)
- Google Cloud → Voir les recettes Kubernetes et Docker
- Azure → Adaptable à partir des schémas AWS

**Bases de données :**
- PostgreSQL → [Sauvegarde et restauration](maintenance/backup-restore.md)
- MySQL → [Configuration de base de données](development/database-setup.md)
- MongoDB → [Configuration de base de données](development/database-setup.md)
- Redis → [Configuration de base de données](development/database-setup.md)

## 💡 Schémas courants {#-common-patterns}

### Exécution parallèle {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Gestion des erreurs {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Suivi de la progression {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Réutilisation des connexions {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Contribuer aux recettes {#-contributing-recipes}

Les contributions sont les bienvenues ! Pour ajouter une nouvelle recette :

1. **Suivez la structure** - Utilisez les recettes existantes comme modèles
2. **Testez votre code** - Assurez-vous que tous les exemples fonctionnent
3. **Documentez soigneusement** - Incluez tous les détails nécessaires
4. **Référencez les implémentations** - Pointez vers les véritables fichiers sources de Xec
5. **Soumettez une PR** - Incluez une description du cas d'usage

## 🔗 Liens rapides {#-quick-links}

- [Documentation Xec Core](../core/execution-engine/overview.md)
- [Référence des commandes](../commands/overview.md)
- [Guide de configuration](../configuration/overview.md)
- [Concepts fondamentaux](../introduction/core-concepts.md)

## 📊 Statistiques des recettes {#-recipe-statistics}

Le recueil regroupe les recettes en déploiement, maintenance, développement et intégration. Les exemples utilisent les API partagées d'exécution, de configuration et de cycle de vie de Xec ; les schémas propres à l'application et les politiques de service restent des entrées explicites.

## 🚦 Maturité des recettes {#-recipe-maturity}

Choisissez des critères d'acceptation adaptés à la cible réelle : une sortie de processus réussie, un conteneur sain, un point de terminaison HTTP joignable et des données d'application validées sont des garanties distinctes. Adaptez et testez la recette choisie avant d'activer des modifications automatisées en production. Préservez un chemin de reprise adapté aux données et au service modifiés.

## 🎓 Parcours d'apprentissage {#-learning-path}

### Débutant {#beginner}
1. Commencez par [Rechargement à chaud](development/hot-reload.md) pour le développement local
2. Apprenez le [Déploiement de site statique](deployment/static-site-deploy.md)
3. Explorez l'intégration [GitHub Actions](integration/github-actions.md)

### Intermédiaire {#intermediate}
1. Maîtrisez le [Déploiement Node.js](deployment/node-app-deploy.md)
2. Mettez en œuvre l'[Agrégation de journaux](maintenance/log-aggregation.md)
3. Mettez en place [Sauvegarde et restauration](maintenance/backup-restore.md)

### Avancé {#advanced}
1. Déployez avec [Docker](deployment/docker-deploy.md)
2. Orchestrez avec [Kubernetes](deployment/k8s-deploy.md)
3. Construisez des pipelines CI/CD complets

## 🆘 Obtenir de l'aide {#-getting-help}

- **Documentation** : Consultez la documentation détaillée de chaque recette
- **Exemples** : Examinez les exemples complets dans chaque recette
- **Dépannage** : Chaque recette inclut une section de dépannage
- **Assistance** : Ouvrez une issue pour les problèmes spécifiques à une recette

---

*Ce recueil est continuellement mis à jour avec de nouvelles recettes et améliorations. Toutes les recettes sont testées par rapport à l'implémentation actuelle de Xec et respectent l'exigence de précision chirurgicale pour l'exactitude de la documentation.*
