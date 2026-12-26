---
sidebar_position: 3
sidebar_label: "Filosofia"
title: "Filosofia e Princípios de Design"
description: "Decida o que pertence a um teste, uma tarefa ou um comando e como lidar com falhas de execução."
slug: "/pt-br/docs/introduction/philosophy"
locale: "pt-br"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Filosofia e Princípios de Design {#philosophy--design-principles}

Uma loja aceita amostras grátis, mas rejeita centavos fracionários. Onde
essa regra deve ficar? Coloque-a no teste de catálogo. Dê ao teste um nome estável
com uma tarefa do Xec. Desenvolvedores e CI agora podem executar `xec run check` sem
reimplementar a regra.

## Filosofia central {#core-philosophy}

### Escreva uma vez, execute em qualquer lugar {#write-once-execute-anywhere}

O Xec oferece a comandos locais, SSH, Docker e Kubernetes uma API de execução
comum. Um alvo ainda determina quais programas, arquivos e permissões estão
disponíveis. Para reproduzir um resultado, leve as mesmas entradas e ferramentas para cada
destino.

## Princípios de design {#design-principles}

### 1. Comece pequeno {#1-simplicity-without-sacrifice}

Uma tarefa nomeada com um `command` é suficiente para executar um teste. Introduza
TypeScript quando a próxima ação depender do resultado.

### 2. Mantenha dados separados dos comandos {#2-safety-by-default}

Use um array de argumentos para valores como nomes de arquivos. Verifique quais arquivos
o chamador pode selecionar antes de passá-los para um programa.

### 3. Componha ferramentas existentes {#3-composability}

Deixe o executor de testes reportar asserções e a ferramenta de build ordenar pacotes.
O Xec coordena as operações que cruzam essas fronteiras.

### 4. Torne as execuções reproduzíveis {#4-predictable-behavior}

Faça commit da tarefa, do teste e do lockfile juntos. Documente o diretório de
trabalho e o runtime necessário.

### 5. Deixe o próximo passo claro {#5-developer-ergonomics}

Nomeie a regra que falhou e o item afetado. "Invalid price for mug" informa
ao editor de catálogo onde procurar.

### 6. Adicione capacidades conforme necessário {#6-progressive-enhancement}

Adicione um parâmetro de tarefa quando a loja ganhar um segundo catálogo. Adicione um
[comando personalizado](../commands/custom/creating-commands.md) quando os chamadores
precisarem de suas próprias flags e ajuda.

### 7. Pare em falhas obrigatórias {#7-fail-fast-fail-clearly}

Uma verificação de catálogo reprovada deve impedir a publicação. Um relatório opcional
pode ter uma política diferente. Deixe essa escolha visível no ponto de chamada.

### 8. Limpe os recursos próprios {#8-resource-management}

Registre a limpeza ao adquirir um recurso. Feche um motor que você possui
após seus comandos finalizarem. Deixe um motor compartilhado para seu proprietário.

### 9. Reutilize a interface pública {#9-extensibility}

Use [Kit](../kit/index.md) para um seletor de terminal e
[Ops](../ops/pipeline.md) para etapas dependentes. Mantenha escolhas específicas do projeto
no projeto.

### 10. Meça antes de adicionar concorrência {#10-performance-consciousness}

Cronometre as verificações individuais. Execute verificações independentes juntas apenas quando
elas tiverem memória suficiente e caminhos de saída separados.

## O jeito Xec {#the-xec-way}

### Escolha o executável {#think-in-commands-not-apis}

A [primeira automação](../guides/automation/first-automation.md) usa uma
tarefa. Quando uma aplicação Node existente precisa executar esse mesmo teste,
ela pode chamar o Core diretamente. Este exemplo independente executa a partir da raiz do
projeto com `@xec-sh/core` instalado.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Componha uma operação por vez {#compose-dont-complicate}

O exemplo usa o executável Node atual e o mesmo arquivo de teste.
A regra de negócio tem uma única implementação.

### Conheça os padrões {#trust-the-defaults}

Uma saída diferente de zero rejeita o comando por padrão. Deixe essa rejeição
propagar quando o chamador exigir sucesso.

### Trate saídas esperadas {#handle-errors-explicitly}

Se uma ferramenta documenta um status diferente de zero como resposta esperada, use
`.nothrow()` e inspecione o resultado. Trate outras falhas separadamente.
Veja [tratamento de erros](../core/execution-engine/features/error-handling.md).

### Verifique tipos e comportamento {#leverage-type-safety}

O TypeScript pode verificar as opções que você passa para o Core. Execute o comando
contra uma falha conhecida para testar a política que você construiu em torno dele.

## Erros comuns {#anti-patterns-to-avoid}

### Dar a duas ferramentas o mesmo trabalho {#dont-fight-the-abstraction}

Se o CI repete os comandos de uma tarefa, uma correção local pode deixar o CI para trás.
Faça o CI invocar a tarefa diretamente.

### Perder uma falha {#dont-ignore-errors}

Um bloco catch que registra log e retorna pode deixar um lançamento continuar após
uma verificação falha. Preserve a falha ao adicionar contexto.

### Iniciar a limpeza cedo demais {#dont-assume-synchronous-behavior}

Uma promise rejeitada pode deixar outro trabalho em execução. Aguarde todos os gravadores
finalizarem antes de excluir seu workspace.

### Confiar em entrada arbitrária {#dont-bypass-security-features}

Um programa pode tratar um nome de arquivo iniciado por `-` como uma opção, mesmo
quando nenhum shell é executado. Valide entradas e use um marcador de fim de opções
onde o executável suportar.

## Conclusão {#conclusion}

Comece com uma [verificação funcional](../guides/automation/first-automation.md).
Use o [guia de fluxo de trabalho](../guides/automation/workflow-design.md) para
decidir quando adicionar um alvo, um grafo de build ou uma etapa de implantação.
