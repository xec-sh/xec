---
title: "Ricetta di integrazione AWS"
description: "Usare AWS CLI tramite Xec con identità, target e criteri di accettazione espliciti"
slug: "/it/docs/recipes/integration/aws-integration"
locale: "it"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Ricetta di integrazione AWS {#aws-integration-recipe}

## Riferimento di implementazione {#implementation-reference}

Xec esegue i comandi AWS CLI tramite `packages/core/src/core/execution-engine.ts`; non include un SDK AWS né effettua il provisioning delle credenziali cloud.

## Panoramica {#overview}

Installa la versione di AWS CLI supportata dal progetto e configura un ruolo/profilo limitato. Passa esplicitamente le identità delle risorse e verifica le operazioni asincrone dopo il successo della richiesta iniziale. Gli esempi seguenti sono script separati, non un unico programma di provisioning dell'account.

## Configurazione di AWS CLI {#aws-cli-setup}

### Configurazione AWS di base {#basic-aws-configuration}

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

Usa il flusso ruolo/SSO/workload-identity del provider. Non scrivere chiavi a lunga durata nei file di progetto generati.

## Gestione EC2 {#ec2-management}

### Operazioni sulle istanze EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Ispeziona le istanze esatte prima di un'operazione di avvio o arresto. Lo stato di un'istanza non è un controllo di integrità dell'applicazione. Mantieni il provisioning e la dismissione irreversibile nella dichiarazione dell'infrastruttura sottoposta a revisione del progetto.

## Operazioni S3 {#s3-operations}

### Gestione dei bucket S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Crittografia, politica di accesso e ciclo di vita del bucket vengono predisposti separatamente. Caricare un prefisso di rilascio non autorizza l'eliminazione degli oggetti esistenti né l'attivazione di quel rilascio.

## Funzioni Lambda {#lambda-functions}

### Deployment Lambda {#lambda-deployment}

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

Il progetto verifica runtime e architettura dello zip e invoca la nuova versione qualificata prima di spostare un alias di erogazione. Conserva il target precedente dell'alias per il ripristino.

## Deployment ECS/Fargate {#ecsfargate-deployment}

### Gestione dei task ECS {#ecs-task-management}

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

Dichiara il digest dell'immagine, il ruolo del task e la rete nella definizione del task sottoposta a revisione. La sola pianificazione stabile non dimostra l'identità del rilascio dell'applicazione né la compatibilità dei dati.

## Integrazione EKS {#eks-integration}

### Gestione dei cluster EKS {#eks-cluster-management}

Usa un kubeconfig temporaneo privato invece di modificare il contesto corrente globale dello sviluppatore:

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

I comandi precedenti eseguono un'ispezione del cluster in sola lettura dopo la configurazione delle credenziali locali. Usa la [ricetta di deployment Kubernetes](../deployment/k8s-deploy.md) per una transizione di rilascio esplicita.

## CloudFormation/CDK {#cloudformationcdk}

### Gestione degli stack CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

La validazione controlla la sintassi del template, non la sicurezza delle modifiche proposte. Usa il percorso di revisione ed esecuzione dei change-set del progetto per le mutazioni. Se CDK è proprietario di quel percorso, invoca lo script di progetto CDK bloccato anziché generare un altro modello di infrastruttura in Xec.

## Monitoraggio con CloudWatch {#monitoring-with-cloudwatch}

### Metriche e allarmi CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Questa è una query diagnostica delimitata, non un contatore di eventi durevole. Configura filtri delle metriche, soglie degli allarmi e destinazioni di notifica nella dichiarazione di monitoraggio.

## Configurazione {#configuration}

### Configurazione Xec per AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Salva gli esempi corrispondenti in questi percorsi. Regione, profilo e account atteso sono input espliciti; Xec non seleziona silenziosamente un account di produzione.

## Caratteristiche prestazionali {#performance-characteristics}

### Prestazioni delle API AWS {#aws-api-performance}

Misura ciascuna operazione nella regione di destinazione. Una richiesta asincrona riuscita potrebbe aver soltanto accettato il lavoro; usa il waiter appropriato e i controlli di accettazione dell'applicazione prima di segnalare il completamento.

### Tempistiche delle operazioni {#operation-timings}

Imposta i timeout delle operazioni al di sopra del budget configurato per il waiter del provider. Ripetere una lettura è diverso dal ripetere una mutazione parzialmente accettata; riconcilia prima l'identificatore di risorsa/versione restituito.

## Migliori pratiche {#best-practices}

Valida account, regione e identità della risorsa prima della mutazione. Preferisci credenziali a breve durata basate su ruolo. Conserva artefatti immutabili e revisioni precedentemente accettate. Mantieni le responsabilità dell'infrastruttura e del deployment dell'applicazione nelle rispettive dichiarazioni esistenti.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

Verifica il profilo selezionato, la regione, l'identità del chiamante e l'API esatta negata. Non ampliare permessi non correlati, non disabilitare TLS né nascondere un waiter fallito. Conserva l'identificatore dell'operazione per la diagnosi.

## Ricette correlate {#related-recipes}

- [Deployment di siti statici](../deployment/static-site-deploy.md)
- [Deployment Kubernetes](../deployment/k8s-deploy.md)
- [Backup e ripristino](../maintenance/backup-restore.md)

## Vedi anche {#see-also}

- [Riferimento AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Motore di esecuzione](../../core/execution-engine/overview.md)
