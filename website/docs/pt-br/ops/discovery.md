---
sidebar_position: 6
sidebar_label: "Descoberta"
title: "Descoberta de Infraestrutura"
description: "Descoberta assíncrona limitada de contêineres Docker, pods Kubernetes e alvos TCP"
slug: "/pt-br/docs/ops/discovery"
locale: "pt-br"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Descoberta de Infraestrutura {#infrastructure-discovery}

`Discovery` lê fontes configuradas e retorna descrições tipadas de alvos. Ele executa comandos locais de Docker e kubectl por meio do motor de execução comum do Xec, usando vetores literais de argumentos. Ele não implanta recursos nem seleciona alvos automaticamente para comandos posteriores.

## Uso {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Fontes {#sources}

### Docker {#docker}

As opções são `label`, `name`, `status` (`running`, `exited` ou `all`) e `network`. Elas se tornam argumentos individuais de filtro do Docker. Solicitar contêineres `exited` ou `all` inclui contêineres parados na consulta.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

As opções são `namespace`, `label`, `fieldSelector` e `context`. O Discovery faz o parse da resposta da lista de pods e preserva namespace, identidade do pod, rótulos, fase, nó e nomes dos contêineres. Uma resposta malformada é uma falha, não um cluster vazio.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` testa conectividade TCP para cada host explícito. A porta padrão é 22 e o timeout por host é de dois segundos. Ele não expande faixas CIDR, não realiza handshake SSH, não autentica e não verifica chave de host. Uma descoberta bem-sucedida, portanto, não comprova que um comando SSH será autorizado.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Personalizada {#custom}

Uma fonte personalizada recebe o sinal de cancelamento da operação e retorna `DiscoveredTarget[]`. Ela deve concluir seu trabalho e sua limpeza antes de retornar.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Resultados agrupados {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Cancelamento e falhas {#cancellation-and-failures}

`scan` e `scanGrouped` aceitam `timeout` (padrão de 30 segundos), `signal`, `env` e `cwd`. O ambiente pode selecionar uma instalação específica da ferramenta; `context` do Kubernetes seleciona o cluster explicitamente. Comandos e sockets são finalizados antes de a operação retornar.

As fontes executam de forma concorrente. Se alguma fonte falhar, a descoberta aguarda todas as fontes iniciadas e rejeita; inspecione as causas do erro. Um resultado vazio bem-sucedido significa que as fontes consultadas não retornaram alvos correspondentes. Ele não oculta mais binários ausentes, erros de permissão, saídas de comando diferentes de zero nem JSON malformado. Fontes personalizadas devem cooperar com o sinal fornecido.

## Estrutura do alvo {#target-structure}

Todo alvo contém `id` e `type` (`docker`, `kubernetes`, `ssh` ou `custom`). Dependendo da fonte, também pode conter `host`, `port`, `container`, `pod`, `namespace`, `labels` e `meta`. Valores de protocolo são preservados exatamente, incluindo rótulos; erros e eventos de diagnóstico são sanitizados separadamente.
