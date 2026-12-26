---
sidebar_position: 3
title: "Boas Práticas de Segurança"
description: "Use credenciais do Xec, limites de comando e destinos remotos verificados"
slug: "/pt-br/docs/guides/advanced/security"
locale: "pt-br"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Boas Práticas de Segurança {#security-best-practices}

## Problema {#problem}

A automação carrega a autoridade da conta que a executa. Vincule cada comando
a um destino pretendido, valide as entradas da aplicação e limite as
credenciais à operação que precisa delas.

## Pré-requisitos {#prerequisites}

- Xec CLI e seus pacotes públicos
- Uma conta com as permissões exigidas pela operação
- Identidades de host SSH verificadas de forma independente para destinos remotos
- Um provedor de credenciais configurado para o ambiente

## Solução {#solution}

### Diagnósticos de comando {#command-diagnostics}

O Xec mascara formas reconhecidas de credenciais em erros de comando, saídas
capturadas e eventos. Registre segredos em tempo de execução antes que eles
possam aparecer em um comando ou em sua saída. Use o gerenciador de segredos
existente para recuperar o valor.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

O provedor de ambiente padrão lê `SECRET_SERVICE_PASSWORD` para essa chave.
A redação em diagnósticos cobre o valor registrado. Restrinja separadamente o
acesso à memória do processo, variáveis de ambiente e programas externos.

### Passo 1: Gerenciamento Seguro de Credenciais {#step-1-secure-credential-management}

`SecretManager` fornece o contrato de provedor compartilhado. Os tipos de
provedor implementados são `env`, `local` e `git`. Configure um explicitamente e
deixe que uma credencial ausente falhe antes de iniciar uma operação. O provedor
de ambiente armazena valores para o processo atual. Sua fonte pode ser um
repositório de segredos de CI ou o ambiente de credenciais aprovado pelo operador.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Aqui o token chega ao Docker pela entrada padrão. Limite a conta do registro
aos repositórios e operações de que ela precisa. O armazenamento dos provedores
local e Git tem seus próprios requisitos de chave e acesso. [Configuração do provedor de segredos](../../ops/secrets.md)

### Passo 2: Validação e Sanitização de Entrada {#step-2-input-validation-and-sanitization}

Selecione comandos a partir de operações pertencentes à aplicação. Passe a
entrada como argumentos e use o terminador de opções do executável quando
suportado. `shell: false` preserva o vetor de argumentos local.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Para comandos de shell, a interpolação em template tag escapa os valores para o
shell de destino. O script detém a sintaxe do shell e o nome do executável.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Para acesso a arquivos restrito a um diretório, resolva o caminho real e
verifique a contenção. A leitura a seguir exige que o diretório e seus pais
sejam de propriedade de uma conta confiável para que outro ator não possa
substituir caminhos após a verificação.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Timeouts de comando e limites de saída restringem o uso de recursos. Eles
operam dentro das permissões do processo. Use uma sandbox do sistema
operacional, política de contêiner ou conta dedicada ao executar programas não
confiáveis.

### Passo 3: Conexões SSH e Remotas Seguras {#step-3-secure-ssh-and-remote-connections}

Use um arquivo `known_hosts` preenchido a partir de uma identidade verificada de
forma independente. O modo estrito do Xec rejeita chaves desconhecidas ou alteradas.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Uma mudança na chave de host exige verificação por meio do canal de
gerenciamento confiável do servidor. `ssh-keyscan` pode coletar uma chave
candidata, mas aceitar sua saída sem verificação independente confiaria no
caminho de rede que está sendo testado. Use uma chave de implantação dedicada e
restrinja os privilégios da conta remota.

### Passo 4: Operações Seguras de Arquivos {#step-4-secure-file-operations}

Crie credenciais temporárias dentro de um diretório privado, use criação
exclusiva e aguarde a limpeza. Este exemplo grava uma credencial sintética
apenas em seu próprio novo diretório.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

As permissões mostradas aplicam-se a sistemas de arquivos POSIX. Configure ACLs
equivalentes no Windows. Excluir um arquivo libera sua entrada de diretório. A
criptografia em repouso e as políticas de ciclo de vida de chaves fornecem
proteção para cópias retidas por snapshots, backups e dispositivos de armazenamento.

### Passo 5: Registro de Auditoria e Monitoramento {#step-5-audit-logging-and-monitoring}

Inscreva-se nos eventos do motor e registre um esquema pequeno e explícito. O
núcleo mascara eventos de comando. O contexto adicionado pela aplicação deve
conter identificadores e resultados em vez de credenciais ou ambientes inteiros.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Encaminhe esses registros para o serviço de logs do ambiente e configure sua
retenção, controles de acesso e monitoramento de entrega.

## Boas Práticas {#best-practices}

- Fixe o destino remoto, a identidade do host e o artefato de implantação.
- Mantenha valores secretos no provedor compartilhado e no fluxo de redação.
- Conceda à automação credenciais dedicadas com o escopo necessário.
- Use a entrada padrão para credenciais quando o programa de destino suportar.
- Valide caminhos e nomes de operação antes que um comando possa alterar o estado.
- Aguarde o encerramento do processo e verifique o estado resultante da aplicação.

## Armadilhas Comuns {#common-pitfalls}

Uma lista de bloqueio de comandos deixa sintaxes e executáveis alternativos
disponíveis. Defina a operação permitida e valide seus argumentos. Para código
arbitrário, imponha isolamento no limite do sistema operacional ou do contêiner.

Um timeout de transporte pode deixar desconhecido o resultado de uma mutação
remota. Inspecione o estado durável da aplicação antes de decidir por uma
retentativa. [Tratamento de erros](./error-handling.md)

## Solução de Problemas {#troubleshooting}

### Problema: Erros de Permissão Negada {#issue-permission-denied-errors}

Inspecione a conta pretendida e as permissões do arquivo antes de alterá-las.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Para uma chave de implantação POSIX própria, as permissões usuais são `0700`
em `.ssh` e `0600` na chave privada. Ajuste apenas os arquivos pretendidos.

### Problema: Falha na Autenticação por Chave SSH {#issue-ssh-key-authentication-failing}

Verifique o caminho da chave, o nome de usuário remoto e a entrada de host
verificada. Use a mesma conta e chave na política de acesso do servidor.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problema: Segredo Não Encontrado {#issue-secret-not-found}

Teste a presença sem imprimir o valor.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Este provedor usa `SECRET_REGISTRY_TOKEN`. Inspecione a configuração do provedor
quando a credencial foi armazenada sob outro prefixo ou provedor.

### Problema: Log de Auditoria Crescendo Demais {#issue-audit-log-growing-too-large}

Configure a rotação e a retenção no coletor de logs. Verifique a entrega antes
de aposentar registros locais e preserve registros necessários para recuperação
de implantações.

## Guias Relacionados {#related-guides}

- [Provedores de segredos](../../ops/secrets.md)
- [Tratamento de erros](./error-handling.md)
- [Gerenciamento de servidores](../infrastructure/server-management.md)
