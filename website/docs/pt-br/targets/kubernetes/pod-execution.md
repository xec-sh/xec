---
sidebar_position: 2
title: "Execução em Pods"
description: "Executando comandos dentro de pods Kubernetes com o Xec"
slug: "/pt-br/docs/targets/kubernetes/pod-execution"
locale: "pt-br"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Execução em Pods {#pod-execution}

A execução de comandos em um pod passa por `kubectl exec`. Esta página aborda as opções que moldam essa chamada: seleção de pod, TTY/stdin, shell vs. raw, ambiente e diretório de trabalho, timeouts e tratamento de erros. Consulte [Visão Geral do Alvo Kubernetes](./overview.md) para os fundamentos de `$.k8s(...)` e [Pods Multicontêiner](./multi-container.md) para direcionar um contêiner específico.

## Execução Direta em Pod {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Usando uma Instância de Pod {#using-a-pod-instance}

Para múltiplos comandos no mesmo pod, obtenha uma referência (handle) uma única vez:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Seleção de Pod por Label {#pod-selection-by-label}

Um valor `pod` que começa com `-l` é resolvido para um nome de pod correspondente antes de a chamada exec ser executada — o adaptador procura o primeiro pod que corresponde ao seletor e executa o exec nele, e não no próprio seletor:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Não há correspondência por glob ou regex em nomes de pod — um valor `pod` sem o prefixo `-l` é usado como um nome literal de pod.

## TTY e Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` recebe `-i` por padrão sempre que `stdin` não é explicitamente `false` — comandos simples já são executados com `stdin` anexado. `tty: true` adiciona `-t` também e sempre implica `-i`, independentemente da opção `stdin`.

## Flags Personalizadas do kubectl {#custom-kubectl-flags}

`execFlags` anexa argumentos brutos à invocação de `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Execução Shell vs. Raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Ambos ainda são executados através de um shell dentro do pod (pipes, `&&`, redirecionamentos funcionam em qualquer um dos dois) — a diferença está apenas em se os valores interpolados `${}` são escapados antes. `exec` é o padrão e seguro para valores não confiáveis; use `raw` apenas para valores nos quais você já confia ou que devem ser interpretados como sintaxe de shell.

## Ambiente e Diretório de Trabalho {#environment-and-working-directory}

`namespace` e `container` são definidos uma vez, no momento de `$.k8s(...)` ou do atalho — eles não podem ser alterados por encadeamento. `env` e `cwd` podem:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Ambos chegam ao pod como um prelúdio de shell (`cd ... && export ... && <command>`) — eles são executados dentro do pod, e não na máquina que executa o Xec.

## Timeouts e Retentativas {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Streaming de Saída {#streaming-output}

`ProcessPromise` oferece suporte à iteração assíncrona por linha para qualquer comando de longa duração, incluindo Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Saia do loop com `break` e chame `tail.kill()` para interrompê-lo. Para logs de pod especificamente (em oposição a um comando de streaming arbitrário), prefira `pod.streamLogs()` / `pod.follow()` — consulte [Streaming de Logs](./log-streaming.md).

## Tratamento de Erros {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Use `.nothrow()` para obter um resultado em vez de uma exceção lançada:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Verificando a Prontidão do Pod {#checking-pod-readiness}

`isPodReady` e `getPodFromSelector` ficam no adaptador, não no contexto do pod — acesse-os por meio de `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
