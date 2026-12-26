---
title: "Migrando de Scripts npm"
description: "Mova uma verificação do npm para o Xec preservando a ordem dos comandos, as falhas e os chamadores existentes."
slug: "/pt-br/docs/migration/from-npm-scripts"
locale: "pt-br"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migrando de Scripts npm para Xec {#migrating-from-npm-scripts-to-xec}

## Visão geral {#overview}

Uma loja verifica os preços do catálogo antes de testar o checkout. Um preço
inválido deve interromper a execução. Mova essa decisão para uma tarefa Xec e
mantenha ambas as regras de negócio nos testes existentes.

## Por que migrar? {#why-migrate-to-xec}

### Onde os scripts npm ficam difíceis de manter {#limitations-of-npm-scripts}

Suponha que `package.json` contenha este script e ambos os arquivos existam.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

O encadeamento funciona. O problema começa quando o CI o repete com flags
diferentes ou outra pessoa desenvolvedora adiciona um comando de limpeza que
oculta o status de saída.

### O que o Xec adiciona {#xec-advantages}

Uma tarefa dá a cada etapa um nome, uma ordem e uma política de falha. O CI e as
pessoas desenvolvedoras podem inspecionar e executar essa tarefa a partir da
mesma raiz do projeto.

## Escolha uma estratégia de migração {#migration-strategies}

### Manter chamadores existentes {#strategy-1-gradual-migration}

[Instale a CLI localmente](../introduction/installation.md#project-installation)
e faça commit do lockfile. Compare o comando antigo e o novo tanto em entradas
que passam quanto em entradas que falham. Em seguida, substitua a implementação
antiga pelo [alias de compatibilidade](#compatibility-bridge).

### Mudar todos os chamadores de uma vez {#strategy-2-full-migration}

Se o projeto for dono de todos os chamadores, atualize o CI, as instruções para
desenvolvedores e as tarefas do editor juntos. Remova o script antigo na mesma
alteração.

## Migre padrões comuns {#common-patterns-migration}

### Um comando {#1-simple-commands}

Um único executável cabe no campo `command` da tarefa.
[Sua primeira automação](../guides/automation/first-automation.md) inclui um
teste de catálogo completo que você pode executar a partir de um projeto vazio.

### Comandos em ordem {#2-sequential-commands}

Para a loja, salve ambas as etapas em `.xec/config.yaml`. O padrão é execução
sequencial com falha interrompendo as demais etapas comuns.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Use a CLI instalada localmente. Pré-visualize a ordem das etapas e depois execute
os testes.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Torne inválido um preço do catálogo. O segundo comando deve falhar antes do
início do checkout. Restaure o preço e confirme que ambos os testes passam.

### Comandos independentes {#3-parallel-commands}

Para etapas independentes, defina `parallel: true` e `maxConcurrent` na tarefa.
Mantenha as verificações da loja sequenciais porque o checkout depende de preços
válidos.

### Variáveis de ambiente {#4-environment-variables}

Mova configurações compartilhadas para `env` da tarefa. Use `env` da etapa para
um único comando, por exemplo `env: { NODE_ENV: test }`. Forneça segredos por
meio do runner.

### Hooks de ciclo de vida {#5-prepost-hooks}

Verifique a existência de `precheck` e `postcheck` antes de trocar os
chamadores. Uma invocação direta do Xec ignora os hooks de ciclo de vida do
npm. Mova a preparação necessária para uma etapa anterior. Use `alwaysRun: true`
para limpeza que também precisa executar após falha. Ela deve tolerar uma
preparação incompleta.

### Comandos multiplataforma {#6-cross-platform-commands}

Use o mesmo executável e os mesmos argumentos em cada runner suportado.
Verifique separadamente comandos específicos de shell como `cp` ou `export`.

## Fluxos de trabalho complexos {#complex-workflows}

### Build e implantação {#build-and-deploy-pipeline}

Use um [pipeline](../ops/pipeline.md) quando várias verificações dependerem de
um único build. Verifique o artefato resultante antes da implantação. Para
pacotes, siga o [fluxo de trabalho de release](../ops/release.md) para retomar a
publicação dos mesmos arquivos que passaram na verificação.

## Trabalhando com monorepos {#working-with-monorepos}

Execute a tarefa a partir da raiz do workspace. Se o Turbo já determina quais
pacotes devem ser compilados primeiro, invoque seu grafo uma vez. Mantenha essa
ordem de dependências em `turbo.json`.

## Lista de verificação da migração {#migration-checklist}

### 1. Registre a linha de base {#phase-1-setup}

Registre o diretório de trabalho, as ferramentas, as entradas, as saídas e os
códigos de saída.

### 2. Verifique um comando {#phase-2-migrate-simple-scripts}

Compare uma falha conhecida e um sucesso conhecido com o script npm original.

### 3. Verifique a ordenação {#phase-3-migrate-complex-workflows}

Faça uma etapa inicial falhar. Verifique se o trabalho dependente para e se a
limpeza executa.

### 4. Verifique cada ambiente {#phase-4-migrate-environment-specific-scripts}

Teste a partir de um checkout limpo com `npm ci` e a mesma versão do Node do CI.

### 5. Troque os chamadores {#phase-5-complete-migration}

Procure por chamadas `npm run check` restantes. Mantenha um alias apenas
enquanto um chamador ainda precisar dele.

## Ponte de compatibilidade {#compatibility-bridge}

Se outros projetos invocarem `npm run check`, substitua o script original por
este alias depois de migrar eventuais hooks.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Mantenha os comandos de teste no Xec. Chamar `npm run check` dentro da tarefa Xec
causaria recursão.

## Para onde ir a seguir {#advanced-features-after-migration}

### Vários alvos {#1-multi-target-deployment}

Defina [alvos](../configuration/overview.md) nomeados. Verifique onde ficam os
arquivos de entrada antes de mover um comando para outro host.

### Execução condicional {#2-conditional-execution}

Use o campo `when` de uma etapa para trabalho opcional. Mantenha as verificações
obrigatórias incondicionais.

### Prompts interativos {#3-interactive-prompts}

Use o [Kit](../kit/index.md) para coletar escolhas locais. Aceite entradas
explícitas no CI, onde ninguém pode responder a um prompt.

### Acompanhamento de progresso {#4-progress-tracking}

Nomeie cada etapa de acordo com seu resultado observável. Uma verificação que
falhou deve indicar ao operador qual teste executar diretamente.

## Solução de problemas {#common-gotchas}

### Caminhos {#1-path-differences}

Se um arquivo estiver faltando, compare o diretório original do pacote com o
diretório de onde você invocou o Xec.

### Shells {#2-shell-differences}

Se o uso de aspas alterar os argumentos, use a
[API de argumentos diretos](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Ambiente {#3-environment-variables}

Se um comando depender de `npm_package_*` ou `npm_lifecycle_event`, forneça o
valor necessário explicitamente. Verifique o nome da variável sem registrar seu
conteúdo nos logs.

## Obtendo ajuda {#getting-help}

Use `npm exec -- xec inspect tasks` para verificar a descoberta e a
[referência do run](../commands/built-in/run.md) para conferir as opções.

## Resumo {#summary}

A migração está concluída quando as execuções locais e de CI concordam quanto às
entradas, ao resultado e às etapas ignoradas após uma falha. Ambas usam a mesma
tarefa.
