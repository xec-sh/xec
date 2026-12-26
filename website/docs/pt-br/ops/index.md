---
sidebar_position: 1
sidebar_label: "Visão geral"
title: "@xec-sh/ops — Biblioteca de Operações DevOps"
description: "Deploy, pipelines, workflows, verificações de integridade e descoberta — tudo como biblioteca"
slug: "/pt-br/docs/ops"
locale: "pt-br"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Use o Ops diretamente em um programa Node.js ou importe as mesmas funções em um [comando de projeto Xec](../guides/automation/workflow-design.md). Coloque as entradas do projeto no chamador e compartilhe a implementação entre repositórios.

## Instalação {#installation}

Configure o [registro do projeto](../introduction/installation.md#project-installation) para o pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Módulos {#modules}

| Módulo | Finalidade | Ponto de entrada |
|--------|---------|-----------|
| [Deploy](./deploy) | Implantação com estratégias e rollback | `Deployer` |
| [Pipeline](./pipeline) | Pipeline de CI/CD com builds em matriz | `Pipeline` |
| [Workflow](./workflow) | Orquestração de tarefas baseada em DAG | `Workflow` |
| [Health](./health) | Verificações de integridade HTTP/TCP/comando | `HealthChecker` |
| [Discovery](./discovery) | Descoberta de infraestrutura Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Prepara pacotes imutáveis e reconcilia publicação | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Verifica um site compilado contra um contrato de rotas | `@xec-sh/ops/site` |
| [Auditoria de dependências](#design-principles) | Verifica cada documento de lockfile pnpm contra o OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Políticas de repetição com backoff | `RetryPolicy` |
| [Config](./config) | Gerenciamento de configuração | `ConfigurationManager` |
| [Secrets](./secrets) | Armazenamento criptografado de segredos | `SecretManager` |

## Exemplo rápido {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Para operações remotas, vincule explicitamente um executor SSH, Docker ou Kubernetes. Nomes de alvos de deploy são rótulos; eles não transformam um executor local em uma conexão remota. Veja [vinculação de alvos de deploy](./deploy.md).

## Reutilize operações do projeto {#design-principles}

Use uma [tarefa](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) para uma sequência fixa. Quando vários repositórios precisarem da mesma validação, chame sua API pública a partir de um comando de projeto. Por exemplo, esta verificação online lê o lockfile pnpm commitado no diretório de trabalho.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

A auditoria inclui o gerenciador de pacotes e os pacotes de plataforma, mesmo quando a máquina atual não os instalou. Ela envia nomes e versões de pacotes para o OSV. Confirme se isso é permitido para nomes de pacotes privados. Achados, uma resposta incompleta ou um erro de rede rejeitam a operação. No checkout do Xec, `pnpm exec xec verify --audit` executa essa verificação.

O [exemplo de site](../guides/automation/workflow-design.md) verifica HTML gerado offline. Para uma release de workspace pnpm, declare o workflow e a política de arquivos uma vez com [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) de `@xec-sh/cli/release`. Sua implementação usa as mesmas APIs de release do Ops.

## Caches de build locais compartilhados {#shared-local-build-caches}

`withKernelFileLock` serializa processos que usam o mesmo arquivo de bloqueio local. Ele suporta macOS com `lockf` e Linux com `flock`. Outras plataformas recebem um erro explícito.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

O diretório pai deve pertencer ao usuário atual e ter permissões privadas. Symlinks, arquivos de bloqueio com hard link e arquivos graváveis por outros usuários são rejeitados. O timeout de aquisição é fornecido em segundos. Zero solicita uma tentativa imediata.

O descritor de arquivo aberto mantém o bloqueio até o callback concluir. O encerramento do processo o libera no kernel. Mantenha o arquivo de bloqueio no lugar entre operações para que cada participante adquira o mesmo inode. O resultado e a falha do callback propagam para o chamador.


## Utilitários de script {#script-utilities}

Scripts Xec recebem os mesmos utilitários expostos por `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

A partir da versão 0.12.0, `which` é assíncrono. Ele usa o motor de execução compartilhado e retorna `null` apenas para ausência confirmada. Falhas de execução e de transporte propagam. `ps` também relata falhas de comando e de parsing para seu chamador.

`parseArgs` preserva argumentos posicionais em `_`, valores contendo `=`, valores numéricos negativos e argumentos após `--`. Seu dicionário não tem protótipo de objeto. O nome de opção `_` é reservado para argumentos posicionais. Para um esquema de opções declarado e grupos de opções curtas, use `util.parseArgs` do Node.
