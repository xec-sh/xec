---
sidebar_position: 4
sidebar_label: "Quando Usar o Xec"
title: "Quando Usar o Xec"
description: "Escolha entre execução de comandos, scripts, tarefas de projeto e orquestração operacional"
slug: "/pt-br/docs/introduction/when-to-use"
locale: "pt-br"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Quando Usar o Xec {#when-to-use-xec}

Escolha o Xec quando comandos operacionais precisarem de uma interface
reutilizável e inspecionável: ferramentas locais para desenvolvedores,
diagnósticos remotos, verificações em contêineres, entrega de releases ou uma
combinação desses cenários. Comece pela menor camada que atenda à sua necessidade.

## Escolha seu ponto de entrada {#choose-your-entry-point}

| Necessidade | Comece aqui | Limite |
| --- | --- | --- |
| Executar uma observação remota | [`xec on` / `xec in`](../commands/overview.md) | O destino e o comando já precisam fazer sentido. |
| Analisar saída e tomar decisões | [Script TypeScript](./quick-start.md) | Valide entradas e gerencie a limpeza explicitamente. |
| Executar comandos dentro de um serviço/ferramenta | [`@xec-sh/core`](../core/execution-engine/overview.md) | Não requer globais da CLI nem configuração de tarefas. |
| Nomear ações repetíveis de projeto | [Tarefas YAML](../configuration/tasks/overview.md) | Execução simples, sem agendamento durável ou rollback automático. |
| Fornecer opções/ajuda estruturadas para humanos e agentes | [Comandos dinâmicos](../commands/custom/creating-commands.md) | O código do comando detém a política e a validação. |
| Coordenar dependências ou execuções em matriz | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Revise o contrato de cache, cancelamento e retentativa da API escolhida. |
| Publicar artefatos npm já aceitos | [Fluxo de trabalho de release](../ops/release.md) | Preparação, aceitação e publicação permanecem separadas. |
| Construir uma interface de terminal | [Kit](../kit/index.md) | A UI acompanha a mesma API de operação subjacente. |

## Automação local de projeto {#development-tooling}

Use uma CLI fixada no projeto para dar a cada desenvolvedor e ao CI os mesmos
comandos. Tarefas podem nomear um build ou uma verificação; TypeScript pode lidar
com caminhos, analisar JSON ou combinar resultados. Você não precisa de
infraestrutura remota para se beneficiar.

Se o Turbo já gerencia um grafo de pacotes e cache, mantenha-o lá. Uma tarefa
do Xec pode invocar o Turbo; adicionar um agendador alternativo de dependências
de pacotes introduziria fontes de verdade concorrentes.

## Diagnósticos remotos e manutenção {#system-administration}

Use destinos explícitos, contas com privilégios mínimos e concorrência limitada.
Uma inspeção somente leitura é um primeiro fluxo útil antes de adicionar mutações.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Isso pressupõe Node e o utilitário POSIX `df` naquele host. Selecionar SSH altera
o local de execução; isso não torna caminhos ou programas locais disponíveis lá.

## Contêineres e ambientes de teste {#container-management}

O Core é útil quando um teste possui um contêiner efêmero ou precisa executar
em um já existente. Use [Testes](../guides/automation/testing.md) para fixtures
descartáveis onde seus auxiliares se encaixam. Distinga o sistema de arquivos do
contêiner do sistema de arquivos do host e não confunda comandos de aplicação
com gerenciamento do daemon Docker.

Uma implantação de aplicação ativa ainda precisa de um proprietário de ciclo de
vida, critérios de prontidão e uma política de recuperação. Um `docker exec`
bem-sucedido é apenas uma observação.

## CI, releases e fluxos de trabalho com agentes {#cicd-pipelines}

Exponha o mesmo comando de projeto para pessoas, CI e agentes. Mantenha a
validação e as verificações de estado na própria operação, com entradas
estruturadas e resultados inspecionáveis. Um agente não deve reconstruir uma
sequência não publicada de comandos shell para realizar uma release normal.

Um fluxo de trabalho de produção deve distinguir preparação de ativação,
identificar artefatos exatos, reter entradas de rollback e reconciliar efeitos
remotos incertos antes de tentar novamente. Essas garantias vêm da implementação
do fluxo de trabalho, e não de envolver comandos arbitrários em uma tarefa
chamada `deploy`.

## Quando outro proprietário é necessário {#when-not-to-use-xec}

- **Estado desejado de infraestrutura:** use um sistema de
  provisionamento/configuração; orquestre sua interface pública a partir do Xec
  quando útil.
- **Supervisão de aplicações de longa duração:** use o Omnitron ou o gerenciador
  de serviços da plataforma para política de reinicialização e propriedade
  persistente do ciclo de vida.
- **Tarefas distribuídas duráveis:** use um agendador que registre e recupere
  tarefas após falhas de processo/máquina. `schedule:` em YAML não fornece isso
  na versão 0.12.0.
- **Computação em processo ou de tempo real estrito:** mantenha cargas sensíveis
  a tempo ou intensivas em dados no runtime apropriado. O Xec pode coordená-las
  na fronteira do processo.
- **Um comando shell trivial e único:** pode não precisar de nenhuma ferramenta
  adicional.

Esses limites não excluem o Xec de scripts locais nem do backend de uma
aplicação. Importar o Core é independente da escolha de um framework de UI ou
de um supervisor.

## Performance e segurança {#performance-considerations}

Meça inicialização, estabelecimento de conexão, tempo de comando e limpeza
separadamente. Reutilize conexões dentro do seu proprietário, limite a
concorrência e evite repetir builds cujas entradas e saídas aceitas não
mudaram. Não existe um valor universal de latência ou memória válido para todo
host e destino.

O escape por template tag protege a construção de argumentos, não a autorização.
Trate módulos de comando de projeto e texto shell em YAML como código. Mantenha
credenciais fora de argumentos e diagnósticos, verifique chaves de host SSH e
restrinja a conta de destino. Não use execução de scripts ou `--dry-run` como
sandbox de segurança.

## Veja também {#see-also}

- [Projetar um fluxo de trabalho de projeto](../guides/automation/workflow-design.md).
- [Conceitos fundamentais](./core-concepts.md).
- [Comparação com outras ferramentas](./comparison.md).
- [Capacidades de tarefas e limitações publicadas](../configuration/tasks/overview.md).
