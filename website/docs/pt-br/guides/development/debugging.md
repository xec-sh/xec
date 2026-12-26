---
sidebar_position: 4
title: "Técnicas de Depuração"
description: "Técnicas avançadas de depuração para scripts e automação Xec"
slug: "/pt-br/docs/guides/development/debugging"
locale: "pt-br"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Técnicas de Depuração {#debugging-techniques}

## Problema {#problem}

Depurar scripts distribuídos em múltiplos ambientes (local, SSH, Docker, Kubernetes) é desafiador. Depuradores tradicionais não funcionam bem com execução remota, e entender o que deu errado exige visibilidade sobre a execução de comandos, o estado do ambiente e a propagação de erros.

## Pré-requisitos {#prerequisites}

- CLI do Xec instalada com dependências de desenvolvimento
- Ferramentas de depuração do Node.js (`node --inspect`)
- Compreensão do modelo de execução do Xec
- Chrome DevTools ou VS Code para depuração

## Solução {#solution}

### Passo 1: Habilitar o modo de depuração {#step-1-enable-debug-mode}

Habilite os diagnósticos detalhados da CLI para o script que você está investigando.

```bash
xec --verbose run scripts/check.ts
```

Para saída em nível de comando dentro de um script, defina `$.verbose = true`. Para depurar o
processo Node que executa o Xec, use o inspetor do Node na entrada instalada da CLI.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Conecte o depurador ao endpoint de loopback do inspetor e defina breakpoints no
script. Use um túnel SSH ao acessar um inspetor remoto.

### Passo 2: Depuração em nível de comando {#step-2-command-level-debugging}

Depure comandos individuais com saída detalhada:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Passo 3: Depuração remota {#step-3-remote-debugging}

Depure scripts em execução em alvos remotos:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Passo 4: Depuração interativa {#step-4-interactive-debugging}

Para um projeto com `tsx` instalado como dependência de desenvolvimento, o VS Code pode
iniciar um script independente que importa os pacotes públicos do Xec. Use o comando do inspetor da CLI
acima para scripts que também precisem das variáveis globais injetadas pela CLI.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Depure o script com breakpoints:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Passo 5: Logging e rastreamento {#step-5-logging-and-tracing}

Inscreva-se nos eventos estruturados do motor. Isso preserva a API chamável e
encadeável e utiliza a redação de diagnósticos existente.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Passo 6: Análise de erros {#step-6-error-analysis}

Preserve um erro classificado e um pequeno contexto da operação. O chamador de nível superior
pode encaminhar esse registro para seu logger existente e definir o código de saída.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Boas práticas {#best-practices}

1. **Use logging estruturado**
   - Formato JSON para parsing automatizado
   - Níveis de log consistentes
   - Informações contextuais

2. **Depure incrementalmente**
   - Comece com saída detalhada
   - Adicione depuração direcionada
   - Use o depurador interativo por último

3. **Preserve informações de depuração**
   - Salve saídas de comandos
   - Capture o estado do ambiente
   - Registre informações de tempo

4. **Teste scripts de depuração**
   - Tenha casos de teste específicos para depuração
   - Verifique o tratamento de erros
   - Confira o formato da saída de log

5. **Documente flags de depuração**
   - Liste todas as opções de depuração
   - Forneça exemplos
   - Explique o formato de saída

## Armadilhas comuns {#common-pitfalls}

1. **Depuração em produção**
   - ❌ Deixar o modo de depuração habilitado
   - ✅ Usar configurações de depuração específicas por ambiente

2. **Dados sensíveis em logs**
   - ❌ Registrar senhas ou tokens
   - ✅ Sanitizar informações sensíveis

3. **Impacto de desempenho**
   - ❌ Logging excessivo em loops
   - ✅ Usar logging condicional

4. **Saída de depuração perdida**
   - ❌ Não capturar stderr
   - ✅ Redirecionar todos os streams adequadamente

## Solução de problemas {#troubleshooting}

### Problema: Depurador não conecta {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problema: Stack traces ausentes {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problema: Erros assíncronos não capturados {#issue-async-errors-not-caught}
Aguarde o ponto de entrada do script para que suas falhas cheguem a um único manipulador final.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Comandos travados ou fora de controle {#issue-hung-or-runaway-commands}

Defina um prazo limite no comando e inspecione a falha classificada. Uma saída diferente de
zero e um timeout são desfechos distintos.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problema: Falha na conexão de depuração remota {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Guias relacionados {#related-guides}

- [Ambientes de desenvolvimento](./dev-environments.md) - Configuração do desenvolvimento
- [Tratamento de erros](../advanced/error-handling.md) - Tratamento de erros robusto
- [Testes](../automation/testing.md) - Testando scripts Xec
