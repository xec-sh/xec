---
title: "Receptura integracji z AWS"
description: "Korzystanie z AWS CLI za pośrednictwem Xec z jawną tożsamością, celami i akceptacją"
slug: "/pl/docs/recipes/integration/aws-integration"
locale: "pl"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receptura integracji z AWS {#aws-integration-recipe}

## Odwołanie do implementacji {#implementation-reference}

Xec wykonuje polecenia AWS CLI za pośrednictwem `packages/core/src/core/execution-engine.ts`; nie zawiera wbudowanego AWS SDK ani nie aprowizuje poświadczeń chmurowych.

## Przegląd {#overview}

Zainstaluj wersję AWS CLI wspieraną przez projekt i skonfiguruj rolę lub profil o ograniczonych uprawnieniach. Przekazuj identyfikatory zasobów jawnie i weryfikuj operacje asynchroniczne po tym, jak początkowe żądanie zakończy się powodzeniem. Poniższe przykłady są oddzielnymi skryptami, a nie jednym programem do aprowizacji konta.

## Konfiguracja AWS CLI {#aws-cli-setup}

### Podstawowa konfiguracja AWS {#basic-aws-configuration}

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

Korzystaj z przepływu ról, SSO lub tożsamości obciążenia (workload identity) dostawcy. Nie zapisuj długotrwałych kluczy w generowanych plikach projektu.

## Zarządzanie EC2 {#ec2-management}

### Operacje na instancjach EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Przed operacją uruchomienia lub zatrzymania sprawdź konkretne instancje. Stan instancji nie zastępuje kontroli kondycji aplikacji. Aprowizację i nieodwracalne wycofanie zasobów utrzymuj w zweryfikowanej deklaracji infrastruktury projektu.

## Operacje S3 {#s3-operations}

### Zarządzanie zasobnikami S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Szyfrowanie, polityka dostępu oraz cykl życia zasobnika są aprowizowane oddzielnie. Przesłanie prefiksu wydania nie upoważnia do usuwania istniejących obiektów ani do aktywacji tego wydania.

## Funkcje Lambda {#lambda-functions}

### Wdrażanie Lambda {#lambda-deployment}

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

Projekt weryfikuje środowisko uruchomieniowe oraz architekturę archiwum zip i wywołuje nową kwalifikowaną wersję przed przesunięciem aliasu serwującego. Zachowaj poprzedni cel aliasu na potrzeby odzyskiwania.

## Wdrażanie ECS/Fargate {#ecsfargate-deployment}

### Zarządzanie zadaniami ECS {#ecs-task-management}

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

Zadeklaruj skrót obrazu, rolę zadania oraz sieć w zweryfikowanej definicji zadania. Samo stabilne zaplanowanie (scheduling) nie dowodzi zgodności tożsamości wydania aplikacji ani kompatybilności danych.

## Integracja z EKS {#eks-integration}

### Zarządzanie klastrami EKS {#eks-cluster-management}

Używaj prywatnego, tymczasowego pliku kubeconfig zamiast modyfikować globalny bieżący kontekst programisty:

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

Powyższe polecenia wykonują inspekcję klastra wyłącznie do odczytu po lokalnej konfiguracji poświadczeń. Do jawnego przejścia między wydaniami użyj [receptury wdrażania w Kubernetes](../deployment/k8s-deploy.md).

## CloudFormation/CDK {#cloudformationcdk}

### Zarządzanie stosami CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Walidacja sprawdza składnię szablonu, a nie bezpieczeństwo proponowanych zmian. Dla mutacji korzystaj ze ścieżki przeglądu i wykonywania zestawów zmian (change-set) w projekcie. Jeśli ścieżką tą zarządza CDK, wywołuj zablokowany skrypt projektu CDK zamiast tworzyć kolejny model infrastruktury w Xec.

## Monitorowanie za pomocą CloudWatch {#monitoring-with-cloudwatch}

### Metryki i alarmy CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Jest to ograniczone zapytanie diagnostyczne, a nie trwały licznik zdarzeń. Filtry metryk, progi alarmów oraz miejsca docelowe powiadomień konfiguruj w deklaracji monitorowania.

## Konfiguracja {#configuration}

### Konfiguracja Xec dla AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Zapisz odpowiednie przykłady pod tymi ścieżkami. Region, profil oraz oczekiwane konto są jawnymi danymi wejściowymi; Xec nie wybiera po cichu konta produkcyjnego.

## Charakterystyka wydajności {#performance-characteristics}

### Wydajność AWS API {#aws-api-performance}

Mierz każdą operację w docelowym regionie. Pomyślne żądanie asynchroniczne mogło jedynie przyjąć zadanie do kolejki; przed zaraportowaniem ukończenia użyj odpowiedniego mechanizmu oczekiwania (waiter) oraz akceptacji aplikacji.

### Czasy trwania operacji {#operation-timings}

Ustawiaj limity czasu operacji powyżej skonfigurowanego budżetu mechanizmu oczekiwania dostawcy. Ponowienie odczytu różni się od ponowienia częściowo zaakceptowanej mutacji — w pierwszej kolejności uzgodnij zwrócony identyfikator zasobu lub wersji.

## Najlepsze praktyki {#best-practices}

Przed mutacją zweryfikuj konto, region oraz tożsamość zasobu. Preferuj krótkotrwałe poświadczenia oparte na rolach. Zachowuj niezmienne artefakty i uprzednio zaakceptowane rewizje. Utrzymuj podział odpowiedzialności między wdrażaniem infrastruktury a wdrażaniem aplikacji w ich dotychczasowych deklaracjach.

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

Sprawdź wybrany profil, region, tożsamość wywołującego (caller identity) oraz dokładnie to wywołanie API, któremu odmówiono dostępu. Nie rozszerzaj niepowiązanych uprawnień, nie wyłączaj TLS ani nie ukrywaj nieudanego oczekiwania (waiter). Zachowuj identyfikator operacji do diagnostyki.

## Powiązane receptury {#related-recipes}

- [Wdrażanie stron statycznych](../deployment/static-site-deploy.md)
- [Wdrażanie w Kubernetes](../deployment/k8s-deploy.md)
- [Kopia zapasowa i odzyskiwanie](../maintenance/backup-restore.md)

## Zobacz także {#see-also}

- [Dokumentacja AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Silnik wykonywania](../../core/execution-engine/overview.md)
