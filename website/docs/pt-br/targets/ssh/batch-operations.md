---
sidebar_position: 5
title: "Operações em Lote via SSH"
description: "Executando comandos em múltiplos hosts SSH"
slug: "/pt-br/docs/targets/ssh/batch-operations"
locale: "pt-br"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Operações em Lote via SSH {#ssh-batch-operations}

## Visão Geral {#overview}

Não há uma API dedicada do tipo "executar isto em N hosts". A execução em múltiplos hosts é feita com `Promise.all`/`Promise.allSettled` simples sobre uma lista de contextos `$.ssh(host)`, ou pelo comando `xec on` da CLI com um padrão de alvo. (`$.batch()` existe, mas não tem relação com isso: ela paraleliza um array de strings de comando ou objetos `Command` contra um único alvo e retorna uma `Promise` diretamente, em vez de poder ser chamada como tagged template — `$.batch(hosts)\`cmd\`` não funciona.)

## Executando em Todos os Hosts {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` costuma ser uma escolha melhor do que `Promise.allSettled` quando você só quer o resultado de cada host sem precisar desembrulhar uma promise rejeitada:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Limitando a Concorrência {#limiting-concurrency}

Executar `Promise.all` sobre centenas de hosts abre essa mesma quantidade de conexões SSH de uma vez. Em vez disso, divida o trabalho em lotes:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Tentando Novamente em Hosts com Falha {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` tenta executar novamente o comando de um único host em caso de falha (veja [Visão Geral de SSH](./overview.md)). Use retentativas para operações cujos efeitos possam ser repetidos com segurança. Aqui, `command` é um script de shell pertencente à aplicação. Para tentar novamente apenas os hosts que falharam em um lote, inspecione cada resultado liquidado.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Execução Gradual / Sequencial {#rolling--sequential-execution}

Para alterações que não devem atingir todos os hosts de uma vez, execute em ordem e pare na primeira falha:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Envolva o corpo do laço em `try`/`catch` se os hosts seguintes ainda precisarem executar após a falha de um deles.

## Pela CLI {#from-the-cli}

`xec on` executa um comando contra um ou mais hosts configurados. Um padrão de alvo contendo `*` ou `{...}` é expandido contra `targets.hosts` de `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` executa nos hosts correspondentes de forma concorrente (o padrão é no máximo 10 concorrentes, configurado com `--max-concurrent`); sem essa flag, os hosts executam um por vez. `--fail-fast` interrompe o início de novos hosts assim que um falha (os hosts já em execução não são cancelados). Padrões de alvo correspondem a nomes de hosts — não há seleção baseada em tags.

## Documentação Relacionada {#related-documentation}

- [Visão Geral de SSH](./overview.md) - `.retry()` e outros métodos encadeados por comando
- [Configuração de Conexão](./connection-config.md) - dimensionamento do pool ao distribuir para muitos hosts
- [Autenticação](./authentication.md) - credenciais por host
