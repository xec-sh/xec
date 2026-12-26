---
title: "Monitoramento de Integridade de Serviços"
description: "Monitore a integridade e disponibilidade de serviços em múltiplos ambientes"
slug: "/pt-br/docs/recipes/maintenance/health-checks"
locale: "pt-br"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Monitoramento de Integridade de Serviços {#service-health-monitoring}

## Problema {#problem}

Monitorar a integridade e a disponibilidade de serviços em múltiplos ambientes (local, contêineres, Kubernetes, servidores remotos) exige ferramentas e abordagens diferentes. As equipes precisam de verificações de integridade consistentes, alertas automatizados e rastreamento histórico.

## Solução {#solution}

O Xec fornece uma abordagem unificada para monitoramento de integridade ao executar verificações em todos os tipos de alvos usando a mesma API, permitindo monitoramento consistente independentemente do ambiente de implantação.

## Exemplo rápido {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Sistema completo de monitoramento de integridade {#complete-health-monitoring-system}

### 1. Verificações de integridade multiambiente {#1-multi-environment-health-checks}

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

### 2. Monitoramento de integridade de contêineres Docker {#2-docker-container-health-monitoring}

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

### 3. Monitoramento de integridade de pods Kubernetes {#3-kubernetes-pod-health-monitoring}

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

### 4. Monitoramento contínuo de integridade {#4-continuous-health-monitoring}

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

### 5. Arquivo de configuração {#5-configuration-file}

Use a configuração comum do Xec para nomear alvos; o script tipado com `HealthChecker` define as sondas reais. Não há um carregador YAML implícito separado para integridade.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

A sonda SSH personalizada acima é explícita quanto ao seu host. Para usar o nome configurado em vez disso, resolva-o por meio de `ConfigurationManager` e `TargetResolver`, como mostrado no [guia de configuração](../../configuration/overview.md).

### 6. Configuração de tarefa do Xec {#6-xec-task-configuration}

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

Salve os exemplos correspondentes nesses caminhos. Um supervisor externo pode gerenciar a tarefa contínua; `daemon: true` não é uma opção de tarefa do Xec.

## Boas práticas {#best-practices}

### 1. Design de verificações de integridade {#1-health-check-design}
- **Verificações rápidas**: Mantenha as verificações de integridade abaixo de 5 segundos
- **Verificações de dependências**: Verifique dependências críticas (banco de dados, cache, etc.)
- **Degradação graciosa**: Distinga entre falhas críticas e não críticas
- **Respostas detalhadas**: Inclua versão, uptime e status das dependências

### 2. Estratégia de monitoramento {#2-monitoring-strategy}
- **Verificações em múltiplos níveis**: Integridade da aplicação, do sistema e da infraestrutura
- **Intervalos adequados**: Equilibre atualidade e carga
- **Rastreamento histórico**: Armazene métricas para análise de tendências
- **Recuperação automatizada**: Implemente autocura (self-healing) sempre que possível

### 3. Gerenciamento de alertas {#3-alert-management}
- **Alertas inteligentes**: Evite fadiga de alertas com limiares adequados
- **Caminhos de escalonamento**: Defina procedimentos claros de escalonamento
- **Integração com runbooks**: Vincule alertas a guias de remediação
- **Correlação**: Agrupe alertas relacionados para identificar causas raiz

## Padrões comuns {#common-patterns}

### Implementação de endpoint de integridade {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integração com balanceador de carga {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Solução de problemas {#troubleshooting}

### Problemas comuns {#common-issues}

1. **Falsos positivos**: A verificação de integridade passa, mas o serviço está degradado
   - Adicione verificações mais abrangentes
   - Verifique a funcionalidade real, não apenas a existência do processo

2. **Serviços oscilando (flapping)**: Serviços falhando e recuperando repetidamente
   - Aumente os intervalos de verificação
   - Adicione histerese para evitar mudanças rápidas de estado

3. **Falhas em cascata**: Uma falha dispara múltiplos alertas
   - Implemente mapeamento de dependências
   - Use disjuntores (circuit breakers)

## Tópicos relacionados {#related-topics}

- [Agregação de logs](./log-aggregation.md) - Logging centralizado
- [Backup e restauração](./backup-restore.md) - Proteção de dados
- [Renovação de certificados](./certificate-renewal.md) - Gerenciamento de SSL
- [Integração com GitHub Actions](../integration/github-actions.md) - Verificações de integridade em CI/CD
