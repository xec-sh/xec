---
title: "AWS-Integrationsrezept"
description: "Die AWS CLI über Xec mit expliziter Identität, Targets und Abnahme nutzen"
slug: "/de/docs/recipes/integration/aws-integration"
locale: "de"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS-Integrationsrezept {#aws-integration-recipe}

## Implementierungsreferenz {#implementation-reference}

Xec führt AWS-CLI-Befehle über `packages/core/src/core/execution-engine.ts` aus; es bündelt kein AWS SDK und stellt keine Cloud-Zugangsdaten bereit.

## Überblick {#overview}

Installieren Sie die vom Projekt unterstützte AWS CLI und konfigurieren Sie eine eingeschränkte Rolle bzw. ein Profil. Übergeben Sie Ressourcenidentitäten explizit und verifizieren Sie asynchrone Operationen nach dem Erfolg der ersten Anfrage. Die folgenden Beispiele sind eigenständige Skripte, kein einzelnes Programm zur Kontoprovisionierung.

## Einrichtung der AWS CLI {#aws-cli-setup}

### Grundlegende AWS-Konfiguration {#basic-aws-configuration}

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

Verwenden Sie den Rollen-, SSO- oder Workload-Identity-Flow des Anbieters. Schreiben Sie keine langlebigen Schlüssel in generierte Projektdateien.

## EC2-Verwaltung {#ec2-management}

### Operationen auf EC2-Instanzen {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Prüfen Sie vor einer Start-/Stopp-Operation die genauen Instanzen. Ein Instanzzustand ist kein Anwendungs-Health-Check. Belassen Sie Provisionierung und unwiderrufliche Außerbetriebnahme in der geprüften Infrastrukturdeklaration des Projekts.

## S3-Operationen {#s3-operations}

### Verwaltung von S3-Buckets {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Verschlüsselung, Zugriffsrichtlinie und Lebenszyklus des Buckets werden separat provisioniert. Das Hochladen eines Release-Präfixes berechtigt nicht zum Löschen vorhandener Objekte oder zum Aktivieren dieses Releases.

## Lambda-Funktionen {#lambda-functions}

### Lambda-Deployment {#lambda-deployment}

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

Das Projekt verifiziert Laufzeit und Architektur des ZIP-Archivs und ruft die neue qualifizierte Version auf, bevor ein Auslieferungs-Alias verschoben wird. Behalten Sie das vorherige Alias-Ziel für die Wiederherstellung bei.

## ECS/Fargate-Deployment {#ecsfargate-deployment}

### Verwaltung von ECS-Tasks {#ecs-task-management}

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

Deklarieren Sie Image-Digest, Task-Rolle und Netzwerk in der geprüften Task-Definition. Stabiles Scheduling allein beweist weder die Release-Identität noch die Datenkompatibilität der Anwendung.

## EKS-Integration {#eks-integration}

### Verwaltung von EKS-Clustern {#eks-cluster-management}

Verwenden Sie eine private temporäre Kubeconfig, statt den globalen aktuellen Kontext der entwickelnden Person zu ändern:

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

Die obigen Befehle dienen der schreibgeschützten Cluster-Inspektion nach lokaler Konfiguration der Zugangsdaten. Nutzen Sie das [Kubernetes-Deployment-Rezept](../deployment/k8s-deploy.md) für einen expliziten Release-Übergang.

## CloudFormation/CDK {#cloudformationcdk}

### Verwaltung von CloudFormation-Stacks {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Die Validierung prüft die Template-Syntax, nicht die Sicherheit der vorgeschlagenen Änderungen. Nutzen Sie für Mutationen den Change-Set-Prüfungs- und Ausführungspfad des Projekts. Wenn CDK diesen Pfad verwaltet, rufen Sie das gesperrte CDK-Projektskript auf, statt in Xec ein weiteres Infrastrukturmodell zu erzeugen.

## Überwachung mit CloudWatch {#monitoring-with-cloudwatch}

### CloudWatch-Metriken und -Alarme {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Dies ist eine begrenzte Diagnoseabfrage, kein dauerhafter Ereigniszähler. Konfigurieren Sie Metrikfilter, Alarmschwellenwerte und Benachrichtigungsziele in der Monitoring-Deklaration.

## Konfiguration {#configuration}

### Xec-Konfiguration für AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Speichern Sie die entsprechenden Beispiele unter diesen Pfaden. Region, Profil und erwartetes Konto sind explizite Eingaben; Xec wählt nicht stillschweigend ein Produktivkonto aus.

## Leistungsmerkmale {#performance-characteristics}

### Leistung der AWS API {#aws-api-performance}

Messen Sie jede Operation in der Zielregion. Eine erfolgreiche asynchrone Anfrage hat die Arbeit möglicherweise nur angenommen; nutzen Sie den passenden Waiter und die Anwendungsabnahme, bevor Sie den Abschluss melden.

### Operationszeiten {#operation-timings}

Setzen Sie Operations-Timeouts über das konfigurierte Budget des Anbieter-Waiters. Das Wiederholen eines Lesevorgangs unterscheidet sich vom Wiederholen einer teilweise angenommenen Mutation; gleichen Sie zuerst die zurückgegebene Ressourcen-/Versionskennung ab.

## Best Practices {#best-practices}

Validieren Sie Konto, Region und Ressourcenidentität vor jeder Mutation. Bevorzugen Sie rollenbasierte, kurzlebige Zugangsdaten. Bewahren Sie unveränderliche Artefakte und zuvor akzeptierte Revisionen auf. Belassen Sie die Zuständigkeiten für Infrastruktur- und Anwendungs-Deployment in ihren bestehenden Deklarationen.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

Prüfen Sie ausgewähltes Profil, Region, Aufruferidentität und die exakt verweigerte API. Erweitern Sie keine unbeteiligten Berechtigungen, deaktivieren Sie kein TLS und verbergen Sie keinen fehlgeschlagenen Waiter. Bewahren Sie die Operationskennung für die Diagnose auf.

## Verwandte Rezepte {#related-recipes}

- [Deployment statischer Websites](../deployment/static-site-deploy.md)
- [Kubernetes-Deployment](../deployment/k8s-deploy.md)
- [Backup und Wiederherstellung](../maintenance/backup-restore.md)

## Siehe auch {#see-also}

- [AWS-CLI-Referenz](https://docs.aws.amazon.com/cli/latest/)
- [Ausführungs-Engine](../../core/execution-engine/overview.md)
