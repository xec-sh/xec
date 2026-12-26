---
title: "Recette d'intégration AWS"
description: "Utiliser l'interface en ligne de commande AWS via Xec avec identité, cibles et validation explicites"
slug: "/fr/docs/recipes/integration/aws-integration"
locale: "fr"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Recette d'intégration AWS {#aws-integration-recipe}

## Référence d'implémentation {#implementation-reference}

Xec exécute les commandes AWS CLI via `packages/core/src/core/execution-engine.ts` ; il n'embarque pas de SDK AWS et ne provisionne pas d'identifiants cloud.

## Aperçu {#overview}

Installez l'AWS CLI prise en charge par le projet et configurez un rôle ou un profil restreint. Passez explicitement les identifiants de ressources et vérifiez les opérations asynchrones après le succès de la requête initiale. Les exemples ci-dessous sont des scripts distincts, et non un programme unique de provisionnement de compte.

## Configuration d'AWS CLI {#aws-cli-setup}

### Configuration AWS de base {#basic-aws-configuration}

```typescript
const profile = process.env.AWS_PROFILE;
const region = process.env.AWS_REGION;
if (!profile || !region) throw new Error('Select AWS_PROFILE and AWS_REGION');
const aws = $.env({ AWS_PROFILE: profile, AWS_REGION: region, AWS_PAGER: '' });
await aws`aws --version`;
const account = (await aws`aws sts get-caller-identity --query Account --output text`.text()).trim();
if (account !== process.env.EXPECTED_AWS_ACCOUNT) throw new Error('AWS account does not match the reviewed target');
console.log(`Authenticated target account ${account} in ${region}`);
```

Utilisez le flux de rôle, SSO ou d'identité de charge de travail du fournisseur. N'écrivez pas de clés de longue durée dans les fichiers projet générés.

## Gestion EC2 {#ec2-management}

### Opérations sur les instances EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Inspectez les instances exactes avant une opération de démarrage ou d'arrêt. L'état d'une instance ne constitue pas une vérification de santé applicative. Conservez le provisionnement et la mise hors service irréversible dans la déclaration d'infrastructure relue du projet.

## Opérations S3 {#s3-operations}

### Gestion des compartiments S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Le chiffrement, la politique d'accès et le cycle de vie du compartiment sont provisionnés séparément. Téléverser un préfixe de version n'autorise pas à supprimer les objets existants ni à activer cette version.

## Fonctions Lambda {#lambda-functions}

### Déploiement Lambda {#lambda-deployment}

```typescript
const name = process.env.LAMBDA_FUNCTION;
if (!name) throw new Error('Select LAMBDA_FUNCTION');
await $`npm run verify:lambda-artifact`;
const version = (await $`aws lambda update-function-code --function-name ${name} --zip-file fileb://dist/function.zip --publish --query Version --output text`.text()).trim();
if (!/^\d+$/.test(version)) throw new Error('Lambda did not return a published version');
await $`aws lambda wait function-updated-v2 --function-name ${name}`.timeout(360_000);
await $`npm run verify:lambda-version -- ${name} ${version}`;
console.log(`Accepted Lambda version ${version}; alias promotion remains separate`);
```

Le projet vérifie le runtime et l'architecture de l'archive zip et invoque la nouvelle version qualifiée avant de déplacer un alias de diffusion. Conservez la cible précédente de l'alias pour la reprise.

## Déploiement ECS/Fargate {#ecsfargate-deployment}

### Gestion des tâches ECS {#ecs-task-management}

```typescript
const cluster = process.env.ECS_CLUSTER;
const service = process.env.ECS_SERVICE;
const taskDefinition = process.env.ECS_TASK_DEFINITION;
if (!cluster || !service || !taskDefinition || !/:task-definition\/.+:\d+$/.test(taskDefinition)) {
  throw new Error('Select cluster, service and an exact task-definition ARN revision');
}
await $`aws ecs update-service --cluster ${cluster} --service ${service} --task-definition ${taskDefinition}`;
await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(660_000);
const observed = (await $`aws ecs describe-services --cluster ${cluster} --services ${service} --query ${'services[0].taskDefinition'} --output text`.text()).trim();
if (observed !== taskDefinition) throw new Error('Serving task definition differs from the requested revision');
await $`npm run verify:ecs-service -- ${cluster} ${service} ${taskDefinition}`;
```

Déclarez le condensat d'image, le rôle de tâche et le réseau dans la définition de tâche relue. Une planification stable à elle seule ne prouve ni l'identité de version de l'application ni la compatibilité des données.

## Intégration EKS {#eks-integration}

### Gestion des clusters EKS {#eks-cluster-management}

Utilisez un fichier kubeconfig temporaire privé plutôt que de modifier le contexte courant global du développeur :

```typescript
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const cluster = process.env.EKS_CLUSTER;
if (!cluster) throw new Error('Select EKS_CLUSTER');
const directory = await mkdtemp(path.join(os.tmpdir(), 'xec-eks-'));
const kubeconfig = path.join(directory, 'config');
try {
  await $`aws eks update-kubeconfig --name ${cluster} --kubeconfig ${kubeconfig} --alias xec-selected`;
  await $`kubectl --kubeconfig ${kubeconfig} --context xec-selected --namespace default get pods`;
} finally {
  await rm(directory, { recursive: true, force: true });
}
```

Les commandes ci-dessus correspondent à une inspection du cluster en lecture seule après configuration locale des identifiants. Utilisez la [recette de déploiement Kubernetes](../deployment/k8s-deploy.md) pour une transition de version explicite.

## CloudFormation/CDK {#cloudformationcdk}

### Gestion des piles CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

La validation vérifie la syntaxe du modèle, pas la sûreté des changements proposés. Utilisez le chemin de revue et d'exécution des ensembles de modifications (`change-set`) du projet pour les mutations. Si CDK gère ce chemin, invoquez le script projet CDK verrouillé plutôt que de générer un autre modèle d'infrastructure dans Xec.

## Surveillance avec CloudWatch {#monitoring-with-cloudwatch}

### Métriques et alarmes CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Il s'agit d'une requête de diagnostic bornée, et non d'un compteur d'événements durable. Configurez les filtres de métriques, les seuils d'alarme et les destinations de notification dans la déclaration de surveillance.

## Configuration {#configuration}

### Configuration Xec pour AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Enregistrez les exemples correspondants sous ces chemins. La région, le profil et le compte attendu sont des entrées explicites ; Xec ne sélectionne pas silencieusement un compte de production.

## Caractéristiques de performance {#performance-characteristics}

### Performances de l'API AWS {#aws-api-performance}

Mesurez chaque opération dans la région cible. Une requête asynchrone réussie peut n'avoir fait qu'accepter le travail ; utilisez l'outil d'attente approprié et l'acceptation applicative avant de signaler l'achèvement.

### Durées d'exécution des opérations {#operation-timings}

Définissez les délais d'expiration des opérations au-dessus du budget configuré pour l'outil d'attente du fournisseur. Réessayer une lecture diffère de réessayer une mutation partiellement acceptée ; réconciliez d'abord l'identifiant de ressource ou de version retourné.

## Bonnes pratiques {#best-practices}

Validez le compte, la région et l'identité de la ressource avant toute mutation. Privilégiez les identifiants à courte durée de vie basés sur des rôles. Préservez les artefacts immuables et les révisions précédemment acceptées. Conservez les responsabilités d'infrastructure et de déploiement applicatif dans leurs déclarations existantes.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

Vérifiez le profil sélectionné, la région, l'identité de l'appelant et l'API exacte refusée. N'élargissez pas des permissions sans rapport, ne désactivez pas TLS et ne masquez pas un échec d'attente. Conservez l'identifiant de l'opération pour le diagnostic.

## Recettes connexes {#related-recipes}

- [Déploiement de site statique](../deployment/static-site-deploy.md)
- [Déploiement Kubernetes](../deployment/k8s-deploy.md)
- [Sauvegarde et restauration](../maintenance/backup-restore.md)

## Voir aussi {#see-also}

- [Référence AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Moteur d'exécution](../../core/execution-engine/overview.md)
