---
title: "Déploiement de site statique"
description: "Publier un site statique préparé et vérifier son origine réelle de diffusion"
slug: "/fr/docs/recipes/deployment/static-site-deploy"
locale: "fr"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Déploiement de site statique {#static-site-deployment}

## Problème {#problem}

Publier un artefact statique connu sans perdre la version précédente ni confondre le succès du téléversement avec la diffusion effective du nouveau contenu.

## Solution {#solution}

Compilez une seule fois, conservez la sortie et l'identité de publication, puis utilisez le chemin de déploiement du fournisseur d'hébergement. Xec orchestre ce chemin et en vérifie le résultat. L'invalidation du cache et l'activation de l'origine sont des opérations distinctes.

## Exemple rapide {#quick-example}

Cet exemple prépare un build déjà généré sous un préfixe S3 immuable. Il ne supprime délibérément pas le site actuel et ne modifie pas son origine :

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` est la vérification du projet confirmant que `dist/` appartient bien à ce commit. Configurez les identifiants AWS en dehors du script.

## Recettes de déploiement complètes {#complete-deployment-recipes}

### Configuration {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Gardez le build et le téléversement distincts afin que les nouvelles tentatives ne recompilent pas silencieusement un artefact différent.

### Script de déploiement multi-plateforme {#multi-platform-deployment-script}

Utilisez un point d'entrée de fournisseur relu plutôt que d'inventer une implémentation universelle de bascule d'origine. Ces scripts projet implémentent les contrats de déploiement et de reprise de l'hôte spécifié :

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Pour S3, le projet contrôle le préfixe du compartiment et l'origine CDN. Pour Nginx, il contrôle le répertoire immuable et le sélecteur de diffusion. `site:verify` doit interroger l'origine publique et comparer le marqueur de publication attendu. Conservez le sélecteur et l'artefact précédents ; une restauration du code ne restaure pas les données externes.

### Déploiement CDN avec optimisation {#cdn-deployment-with-optimization}

Une fois l'origine basculée avec succès, n'invalidez que les chemins requis par la politique de cache choisie et attendez la fin de cette invalidation :

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

L'[outil d'attente d'invalidation AWS](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) confirme l'achèvement de l'invalidation, pas la validité fonctionnelle de l'application. Récupérez et vérifiez ensuite la version publique.

## Gestion des certificats SSL {#ssl-certificate-management}

Utilisez le cycle de vie des certificats du fournisseur d'hébergement, ou la [recette de renouvellement de certificats](../maintenance/certificate-renewal.md) pour un hôte géré explicitement. Ne générez pas une configuration Nginx qui désactive silencieusement la validation des certificats ou remplace le point d'écoute d'un autre site.

## Optimisation des performances {#performance-optimization}

Laissez le bundler du site gérer la compression, les empreintes de contenu et les source maps. Téléversez les ressources immuables avec leur politique de cache relue et gardez le HTML ainsi que les métadonnées de publication revalidables. Ne renommez pas et ne compressez pas de fichiers avec gzip après la génération des références, sauf si l'outil de build met également à jour ces références.

## Exemples d'utilisation {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Utilisez un véritable commit préparé et implémentez les points d'accroche nommés du fournisseur avant l'activation.

## Bonnes pratiques {#best-practices}

Vérifiez les chemins relatifs des ressources, les redirections, les ancres de fragments et l'URL de base de production. Conservez un artefact précédemment accepté. Vérifiez à la fois le HTML et des ressources représentatives via la véritable origine publique, y compris les en-têtes de cache.

## Dépannage {#troubleshooting}

### Problèmes de cache {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Inspectez la sélection d'origine avant d'invalider à nouveau les caches.

### Erreurs CORS {#cors-errors}

Configurez uniquement les origines, méthodes et en-têtes dont l'application a besoin. CORS est une politique de navigateur ; elle n'authentifie pas l'accès à un compartiment privé et ne remplace pas un contrôle d'autorisation sur les fichiers.

## Sujets connexes {#related-topics}

- [Déploiement Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Renouvellement de certificats](../maintenance/certificate-renewal.md)
