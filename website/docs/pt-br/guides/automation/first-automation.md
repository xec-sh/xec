---
sidebar_position: 1
title: "Sua primeira automação com Xec"
description: "Transforme uma regra de preço de catálogo em uma verificação reproduzível para desenvolvedores e CI."
slug: "/pt-br/docs/guides/automation/first-automation"
locale: "pt-br"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Sua primeira automação com Xec {#your-first-xec-automation}

Uma loja importa preços em centavos. Um valor de `12.50` significaria doze centavos e meio, então a equipe quer detectar esse problema antes de publicar o catálogo. Dê aos desenvolvedores e à CI um único comando, `xec run check`, que falha com dados inválidos.

## Pré-requisitos {#prerequisites}

Comece em um projeto com Node.js 22.18 ou posterior, pnpm e a [CLI instalada localmente](../../introduction/installation.md#project-installation). Execute os exemplos a partir do diretório que contém o `package.json`. Confirme se `pnpm exec xec --version` imprime a versão que você fixou.

Crie dois diretórios, `test` e `.xec`. Os três arquivos abaixo compõem a verificação completa. O Node executa as asserções e o Xec fornece à equipe uma tarefa nomeada. Não há build nem serviço para iniciar.

## Escreva o teste do catálogo {#your-first-script}

### 1. Crie um catálogo pequeno {#1-create-a-simple-script}

Salve esta lista como `catalog.json`. Um item gratuito é válido.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Faça dados inválidos reprovarem a verificação {#2-add-error-handling}

Crie `test/catalog.test.mjs`. Coloque a regra de preço no teste para que ele possa explicar exatamente qual produto falhou.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Decida onde a interação pertence {#3-make-it-interactive}

O mesmo arquivo deve passar ou falhar de forma idêntica em um terminal e na CI. Mantenha o teste não assistido. Se um editor precisar de ajuda para escolher um catálogo, coloque essa escolha em um [prompt do Kit](../../kit/index.md) separado antes de iniciar a verificação.

## Usando arquivos de configuração {#using-configuration-files}

### Crie `.xec/config.yaml` {#create-xecconfigyaml}

Dê um nome e um prazo limite à verificação. O Xec executa o teste diretamente.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Execute a tarefa configurada {#use-configuration-in-scripts}

Execute `pnpm exec xec inspect tasks` e procure por `check`. Pré-visualize a tarefa e, em seguida, execute-a.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

O primeiro comando mostra o plano. O segundo executa o teste e termina com sucesso para o catálogo de exemplo. Altere o `priceCents` da caneca (`mug`) de `1250` para `12.50` e execute o segundo comando novamente. Espere uma saída diferente de zero. Execute `node --test test/catalog.test.mjs` para ver a asserção diretamente. Restaure `1250` e repita a verificação.

## Automação multiambiente {#multi-environment-automation}

### Execução local e remota {#local-and-remote-execution}

Para a CI, faça o checkout da mesma revisão e execute `pnpm install --frozen-lockfile`. Use `pnpm exec xec run check` na etapa de verificação da [receita de GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). A receita usa `ci` para uma suíte maior, portanto substitua pelo nome da tarefa deste projeto.

Se o catálogo residir em outro host, decida qual cópia validar. Um `readFile` local lê a cópia local mesmo quando um script também executa [comandos SSH](../../targets/ssh/overview.md).

### Automação em contêiner Docker {#docker-container-automation}

Para um teste em contêiner, forneça o Node, o teste e o catálogo na mesma estrutura de diretório de trabalho. Execute a verificação dentro desse ambiente. Passar apenas o nome de um contêiner não copia arquivos nem instala ferramentas.

## Execução paralela {#parallel-execution}

Uma segunda verificação independente de catálogo pode viver na mesma suíte de testes. Mantenha a publicação após o sucesso de todas as verificações obrigatórias. Para comandos separados com pré-requisitos diferentes, use um [pipeline](../../ops/pipeline.md).

## Boas práticas {#best-practices}

### 1. Preserve a falha {#1-always-handle-errors}

Uma asserção não capturada já faz o executor falhar. Capture-a apenas para adicionar contexto útil e, em seguida, propague o erro.

### 2. Limite o ambiente {#2-use-environment-variables-safely}

O teste lê dados públicos de fixture. Ele não precisa de token de registro nem de implantação.

### 3. Forneça feedback de progresso {#3-provide-progress-feedback}

Nomeie cada teste pela regra que ele impõe. Inclua o identificador do produto nas falhas para que um editor possa corrigir a linha certa.

### 4. Torne reexecuções seguras {#4-make-scripts-idempotent}

A verificação deixa a entrada inalterada. Execute-a duas vezes contra o mesmo arquivo antes de adicioná-la à CI.

## Padrões comuns {#common-patterns}

### Limpeza ao sair {#cleanup-on-exit}

Se um teste posterior criar uma cópia temporária, registre a limpeza no executor de testes assim que a cópia existir. Remova apenas a cópia pertencente àquele teste.

### Execução condicional {#conditional-execution}

Decida se um catálogo ausente é um erro. Aqui ele é obrigatório, então uma falha na leitura interrompe a verificação.

### Modelos com variáveis {#template-with-variables}

Mantenha o nome do arquivo fixo até haver um segundo catálogo. Quando você adicionar um [parâmetro de tarefa](../../commands/built-in/run.md#task-parameters), valide o catálogo selecionado contra um conjunto permitido.

## Solução de problemas {#troubleshooting}

### Comando não encontrado {#command-not-found}

Verifique `node --version` e `pnpm exec xec --version`. Use `pnpm exec xec inspect tasks` para confirmar que o Xec encontrou `check`.

### Permissão negada {#permission-denied}

O executor precisa de acesso de leitura a ambos os arquivos. Verifique a propriedade deles e o diretório de trabalho antes de alterar permissões.

### Depurando scripts {#debugging-scripts}

Execute o teste do Node diretamente a partir da raiz do projeto. Se ele passar lá, compare a prévia da tarefa com o comando que você acabou de executar.

## Resumo {#summary}

O teste é dono de uma regra de negócio. A tarefa dá a ela um nome estável e um prazo limite. A CI executa a mesma verificação contra a revisão que pretende publicar.

## Próximos passos {#next-steps}

- [Adicione um comando de projeto tipado usando uma verificação Ops existente](./workflow-design.md)
- [Execute várias verificações em ordem](./ci-cd-pipelines.md#simple-build-pipeline)
- [Migre um script npm existente](../../migration/from-npm-scripts.md)
- [Verifique uma release de pacote](../../ops/release.md)
