---
title: "Supervisión del estado de los servicios"
description: "Supervisa el estado y la disponibilidad de los servicios en múltiples entornos"
slug: "/es/docs/recipes/maintenance/health-checks"
locale: "es"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Supervisión del estado de los servicios {#service-health-monitoring}

## Problema {#problem}

Supervisar el estado y la disponibilidad de los servicios en múltiples entornos (local, contenedores, Kubernetes, servidores remotos) requiere herramientas y enfoques diferentes. Los equipos necesitan comprobaciones de estado coherentes, alertas automatizadas y seguimiento histórico.

## Solución {#solution}

Xec proporciona un enfoque unificado para la supervisión del estado ejecutando comprobaciones en todos los tipos de objetivos mediante la misma API, lo que permite una supervisión coherente con independencia del entorno de despliegue.

## Ejemplo rápido {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Sistema completo de supervisión del estado {#complete-health-monitoring-system}

### 1. Comprobaciones de estado multientorno {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Supervisión del estado de contenedores Docker {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Supervisión del estado de pods de Kubernetes {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Supervisión continua del estado {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Archivo de configuración {#5-configuration-file}

Usa la configuración ordinaria de Xec para nombrar objetivos; el script tipado de `HealthChecker` define las sondas reales. No existe un cargador YAML de estado implícito aparte.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

La sonda SSH personalizada anterior es explícita respecto a su host. Para usar en su lugar el nombre configurado, resuélvelo mediante `ConfigurationManager` y `TargetResolver` como se muestra en la [guía de configuración](../../configuration/overview.md).

### 6. Configuración de tareas de Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

Guarda los ejemplos correspondientes en estas rutas. Un supervisor externo puede hacerse cargo de la tarea continua; `daemon: true` no es una opción de tarea de Xec.

## Buenas prácticas {#best-practices}

### 1. Diseño de comprobaciones de estado {#1-health-check-design}
- **Comprobaciones rápidas**: Mantén las comprobaciones de estado por debajo de 5 segundos
- **Comprobaciones de dependencias**: Verifica dependencias críticas (base de datos, caché, etc.)
- **Degradación elegante**: Distingue entre fallos críticos y no críticos
- **Respuestas detalladas**: Incluye versión, tiempo de actividad y estado de las dependencias

### 2. Estrategia de supervisión {#2-monitoring-strategy}
- **Comprobaciones multinivel**: Estado de la aplicación, del sistema y de la infraestructura
- **Intervalos adecuados**: Equilibra entre actualidad de los datos y carga
- **Seguimiento histórico**: Almacena métricas para análisis de tendencias
- **Recuperación automatizada**: Implementa autorrecuperación cuando sea posible

### 3. Gestión de alertas {#3-alert-management}
- **Alertas inteligentes**: Evita la fatiga de alertas con umbrales adecuados
- **Rutas de escalado**: Define procedimientos claros de escalado
- **Integración con runbooks**: Vincula las alertas a guías de corrección
- **Correlación**: Agrupa alertas relacionadas para identificar causas raíz

## Patrones comunes {#common-patterns}

### Implementación de endpoints de estado {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integración con balanceadores de carga {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

1. **Falsos positivos**: La comprobación de estado pasa, pero el servicio está degradado
   - Añade comprobaciones más exhaustivas
   - Verifica la funcionalidad real, no solo la existencia del proceso

2. **Servicios intermitentes**: Servicios que fallan y se recuperan repetidamente
   - Aumenta los intervalos de comprobación
   - Añade histéresis para evitar cambios rápidos de estado

3. **Fallos en cascada**: Un fallo desencadena múltiples alertas
   - Implementa mapeo de dependencias
   - Usa disyuntores (circuit breakers)

## Temas relacionados {#related-topics}

- [Agregación de registros](./log-aggregation.md) - Registro centralizado
- [Copia de seguridad y restauración](./backup-restore.md) - Protección de datos
- [Renovación de certificados](./certificate-renewal.md) - Gestión de SSL
- [Integración con GitHub Actions](../integration/github-actions.md) - Comprobaciones de estado en CI/CD
