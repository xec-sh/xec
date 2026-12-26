---
title: "Receta de integración con AWS"
description: "Use la CLI de AWS a través de Xec con identidad explícita, destinos y aceptación"
slug: "/es/docs/recipes/integration/aws-integration"
locale: "es"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receta de integración con AWS {#aws-integration-recipe}

## Referencia de implementación {#implementation-reference}

Xec ejecuta comandos de la CLI de AWS mediante `packages/core/src/core/execution-engine.ts`; no incluye un SDK de AWS ni aprovisiona credenciales en la nube.

## Resumen {#overview}

Instale la CLI de AWS compatible con el proyecto y configure un rol o perfil limitado. Pase las identidades de recursos explícitamente y verifique las operaciones asíncronas después de que la solicitud inicial tenga éxito. Los ejemplos siguientes son scripts independientes, no un único programa de aprovisionamiento de cuenta.

## Configuración de la CLI de AWS {#aws-cli-setup}

### Configuración básica de AWS {#basic-aws-configuration}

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

Use el flujo de rol/SSO/identidad de carga de trabajo del proveedor. No escriba claves de larga duración en los archivos generados del proyecto.

## Gestión de EC2 {#ec2-management}

### Operaciones de instancias EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Inspeccione las instancias exactas antes de una operación de inicio/detención. El estado de una instancia no es una comprobación de salud de la aplicación. Mantenga el aprovisionamiento y el retiro irreversible en la declaración de infraestructura revisada del proyecto.

## Operaciones en S3 {#s3-operations}

### Gestión de buckets S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

El cifrado, la política de acceso y el ciclo de vida del bucket se aprovisionan por separado. Subir un prefijo de lanzamiento no autoriza la eliminación de objetos existentes ni la activación de ese lanzamiento.

## Funciones Lambda {#lambda-functions}

### Despliegue de Lambda {#lambda-deployment}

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

El proyecto verifica el entorno de ejecución y arquitectura del zip e invoca la nueva versión calificada antes de mover un alias de servicio. Conserve el destino anterior del alias para recuperación.

## Despliegue en ECS/Fargate {#ecsfargate-deployment}

### Gestión de tareas ECS {#ecs-task-management}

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

Declare el resumen de imagen (digest), el rol de tarea y la red en la definición de tarea revisada. Una programación estable por sí sola no demuestra la identidad de lanzamiento de la aplicación ni la compatibilidad de datos.

## Integración con EKS {#eks-integration}

### Gestión de clústeres EKS {#eks-cluster-management}

Use un archivo kubeconfig temporal privado en lugar de cambiar el contexto actual global del desarrollador:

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

Los comandos anteriores son inspecciones de clúster de solo lectura tras la configuración local de credenciales. Use la [receta de despliegue en Kubernetes](../deployment/k8s-deploy.md) para una transición de lanzamiento explícita.

## CloudFormation/CDK {#cloudformationcdk}

### Gestión de pilas CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

La validación comprueba la sintaxis de la plantilla, no la seguridad de los cambios propuestos. Use la ruta de revisión y ejecución de conjuntos de cambios del proyecto para las mutaciones. Si CDK posee esa ruta, invoque el script fijado del proyecto CDK en lugar de generar otro modelo de infraestructura en Xec.

## Monitoreo con CloudWatch {#monitoring-with-cloudwatch}

### Métricas y alarmas de CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Esta es una consulta de diagnóstico acotada, no un contador de eventos duradero. Configure filtros de métricas, umbrales de alarma y destinos de notificación en la declaración de monitoreo.

## Configuración {#configuration}

### Configuración de Xec para AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Guarde los ejemplos correspondientes bajo estas rutas. La región, el perfil y la cuenta esperada son entradas explícitas; Xec no selecciona silenciosamente una cuenta de producción.

## Características de rendimiento {#performance-characteristics}

### Rendimiento de la API de AWS {#aws-api-performance}

Mida cada operación en la región de destino. Una solicitud asíncrona exitosa puede haber aceptado únicamente el trabajo; use el esperador adecuado y la aceptación de la aplicación antes de informar la finalización.

### Tiempos de operación {#operation-timings}

Establezca los tiempos de espera de operación por encima del presupuesto configurado del esperador del proveedor. Reintentar una lectura es distinto de reintentar una mutación parcialmente aceptada; concilie primero el identificador de recurso o versión devuelto.

## Mejores prácticas {#best-practices}

Valide la cuenta, la región y la identidad del recurso antes de realizar mutaciones. Prefiera credenciales de corta duración basadas en roles. Conserve artefactos inmutables y revisiones previamente aceptadas. Mantenga las responsabilidades de infraestructura y despliegue de aplicaciones en sus declaraciones existentes.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

Compruebe el perfil seleccionado, la región, la identidad del invocador y la API exacta denegada. No amplíe permisos no relacionados, no desactive TLS ni oculte un esperador fallido. Conserve el identificador de operación para el diagnóstico.

## Recetas relacionadas {#related-recipes}

- [Despliegue de sitios estáticos](../deployment/static-site-deploy.md)
- [Despliegue en Kubernetes](../deployment/k8s-deploy.md)
- [Copia de seguridad y restauración](../maintenance/backup-restore.md)

## Véase también {#see-also}

- [Referencia de la CLI de AWS](https://docs.aws.amazon.com/cli/latest/)
- [Motor de ejecución](../../core/execution-engine/overview.md)
