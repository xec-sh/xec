---
title: "Agregação de Logs"
description: "Inspecione e correlacione logs por meio dos targets configurados no Xec"
slug: "/pt-br/docs/recipes/maintenance/log-aggregation"
locale: "pt-br"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Agregação de Logs {#log-aggregation}

## Problema {#problem}

Um incidente pode abranger arquivos locais, hosts SSH, contêineres Docker e pods Kubernetes. Os operadores precisam de seleção explícita de fontes e timestamps úteis sem reconstruir o sistema de logging da aplicação dentro de um script de deploy.

## Solução {#solution}

Use o comando `logs` do Xec para inspeção. Um serviço de coleta e armazenamento configurado separadamente detém a entrega durável, a retenção e os alertas. Visualizar um stream não é prova de que todos os registros chegaram ao armazenamento durável.

## Exemplo Rápido {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Receitas Completas de Agregação de Logs {#complete-log-aggregation-recipes}

### Configuração {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Provisione as credenciais dos targets e as permissões de leitura separadamente. Comandos de log do Docker e do Kubernetes são executados no controlador que possui o cliente correspondente; eles não são executados dentro do contêiner de destino.

### Agregação de Logs de Múltiplas Fontes {#multi-source-log-aggregation}

Para uma visualização delimitada de incidente, use um padrão de target entre aspas:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

A agregação ordena timestamps reconhecidos; ela não inventa sincronização de relógio. Linhas sem um timestamp reconhecido permanecem associadas à sua fonte. A inspeção de múltiplos targets preserva a saída bem-sucedida e falha o comando se qualquer fonte selecionada falhar. Revise os diagnósticos de cada fonte antes de afirmar cobertura completa.

Para um script estrito, aguarde um comando por fonte declarada. A falha de um único target rejeita o comando:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Para acompanhar as mesmas fontes, deixe o ciclo de vida de execução compartilhado controlar todos os três processos de CLI:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Configurar Pilha de Logging Centralizado {#setup-centralized-logging-stack}

Mantenha uma declaração de deploy revisada na aplicação. Fixe as imagens do coletor e do armazenamento, restrinja os endereços de escuta, configure a autenticação e defina healthchecks e volumes persistentes nela. O Xec inicia e verifica essa declaração:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` verifica os healthchecks declarados nos contêineres. Apenas a sonda de entrega da própria aplicação pode comprovar a ingestão ponta a ponta; nenhuma configuração de ELK ou Loki é gerada implicitamente pelo Xec.

### Análise de Logs e Alertas {#log-analysis-and-alerting}

Para um arquivo NDJSON de aplicação já capturado, valide cada registro antes de contá-lo. Este exemplo relata apenas contagens; ele não encaminha mensagens de log potencialmente sensíveis para outro serviço.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Limiares de alerta, credenciais de notificação e deduplicação pertencem ao sistema de monitoramento. Um arquivo malformado falha nesta análise em vez de reduzir silenciosamente a contagem de erros observada.

## Exemplos de Uso {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Boas Práticas {#best-practices}

- Use registros estruturados de aplicação com fonte, timestamp e ID de correlação.
- Distinga o timestamp do evento do tempo de ingestão e registre a incerteza de relógio.
- Mantenha políticas de retenção e redação no coletor/armazenamento, não em limpezas ad hoc via shell.
- Verifique a entrega usando uma sonda exclusiva antes de aceitar um deploy de logging.
- Limite consultas de incidentes e restrinja o acesso de leitura aos logs.

## Solução de Problemas {#troubleshooting}

### Alto Volume de Logs {#high-log-volume}

Inspecione a contrapressão do coletor, o atraso de ingestão e o uso de disco. Altere o nível de log da aplicação por meio de sua configuração suportada. Não comprima nem exclua arquivos que ainda pertençam a um escritor em execução.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Logs Ausentes {#missing-logs}

Verifique primeiro uma fonte nomeada, depois o coletor e, por fim, a consulta ao armazenamento. Uma fonte com falha, um timestamp inválido e uma consulta bem-sucedida vazia são observações diferentes. Preserve essa distinção nos relatórios de incidentes.

## Tópicos Relacionados {#related-topics}

- [Verificações de Saúde](health-checks.md)
- [Backup e Restauração](backup-restore.md)
- [Integração com GitHub Actions](../integration/github-actions.md)
