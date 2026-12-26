---
title: "Visão Geral da Configuração"
description: "Escolha o que pertence à configuração, aos scripts e aos comandos nativos de projeto"
slug: "/pt-br/docs/configuration/overview"
locale: "pt-br"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Visão Geral da Configuração {#configuration-overview}

Use `.xec/config.yaml` para nomear alvos de execução, compor tarefas repetíveis
e selecionar valores específicos de ambiente. Mantenha a lógica de aplicação com
ramificações em scripts TypeScript. Dê a uma operação seu próprio comando nativo
de projeto quando ela precisar de opções validadas, ajuda gerada e uma
interface clara para o operador.

A configuração descreve comandos a serem executados. Ela não reconcilia
infraestrutura continuamente, não descobre um procedimento de rollback nem prova
que um deploy remoto foi concluído. Um fluxo de trabalho de deploy deve definir
essas operações e verificar seus resultados. O Omnitron é responsável pelo ciclo
de vida de aplicações gerenciadas pelo Omnitron.

## Comece com uma tarefa executável {#quick-start-example}

Crie `.xec/config.yaml` em um projeto com a [CLI fixada](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

As duas primeiras tarefas são operações independentes. `check` as compõe em
ordem; uma falha interrompe a sequência a menos que a tarefa declare
explicitamente outra política. A mensagem é dado de processo, não um fragmento de
texto de programa shell.

## Escolha o responsável por cada aspecto {#key-concepts}

| Aspecto | Configuração ou API |
| --- | --- |
| Onde um comando é executado | `targets` e o `target` de uma tarefa |
| Comando repetido ou passos ordenados | `tasks` |
| Valores compartilhados por tarefas | `vars` |
| Sobrescritas nomeadas por ambiente | `profiles` |
| Credenciais | Provedor de segredos implementado e referências de segredos |
| Padrões para um comando existente da CLI | `commands.<canonical-name>` |
| Ramificações, dados tipados, recuperação personalizada | `.xec/scripts/*.ts` e APIs Core/Ops |
| Interface de operador específica do projeto | `.xec/commands/*.ts` ou `.js` |

Um script é executado localmente; suas chamadas `$` selecionam motores de
execução locais ou remotos. Carregar um script não equivale a enviar todo o seu
runtime JavaScript para um alvo. O Xec pode invocar o Turbo para usar um grafo
de dependências de pacotes e cache de build existentes; tarefas YAML não
substituem o grafo de pacotes do Turbo.

## Hierarquia de configuração {#configuration-hierarchy}

O gerenciador mescla estas origens, da menor para a maior prioridade:

1. Linha de base integrada compartilhada.
2. Global `~/.xec/config.yaml`, ou `$XEC_HOME_DIR/config.yaml`.
3. O arquivo de projeto descoberto, ou um arquivo selecionado explicitamente por uma opção `--config` suportada.
4. Um arquivo adicional nomeado por `XEC_CONFIG`.
5. Sobrescritas de ambiente baseadas em caminho `XEC_*`.
6. O perfil selecionado, incluindo seus valores herdados.

Objetos são mesclados recursivamente; arrays são substituídos. Parâmetros de
tarefa são fornecidos para uma única invocação e possuem seu próprio namespace
`${params.name}`. Eles não são uma sétima camada de configuração.

Cada sublinhado em uma sobrescrita de ambiente separa um segmento de caminho:
`XEC_VARS_APP_NAME=service` define `vars.app.name`, e não `vars.app_name`. Os
valores dessa origem são strings. Um perfil tem precedência maior que essa
camada de ambiente, portanto pode substituir o valor novamente.

## Organize um projeto {#file-structure}

:::filetree{title="Automação de projeto"}
- `.xec/`
  - `config.yaml` — Alvos, tarefas e valores reutilizáveis
  - `profiles/`
    - `staging.yaml` — Um perfil separado opcional
  - `scripts/`
    - `check.ts` — Orquestração tipada
  - `commands/`
    - `deploy.ts` — Registro e implementação de comando nativo
- `package.json` — Dependência fixada do Xec e aliases de tarefas familiares
- `pnpm-lock.yaml` — Resolução exata de dependências
:::

Faça commit da configuração e do lockfile. Mantenha credenciais no provedor de
segredos ou no ambiente do processo, e não em exemplos, argumentos de tarefas ou
controle de versão.

## Valide antes da execução {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

A validação detecta erros de configuração e de definição de tarefas. Ela não se
conecta a todos os hosts declarados, não verifica permissões remotas nem executa
todos os scripts. Uma verificação de esquema bem-sucedida é evidência de
preparação, não um recibo de deploy.

`${cmd:...}` executa código durante o carregamento da configuração e, portanto,
exige confiança no arquivo exato revisado. Prefira configuração literal somada a
uma tarefa explícita quando uma observação puder ser lenta, falhar ou causar um
efeito.

:::note Escopo da versão
Estes guias descrevem o Xec 0.13.0. Padrões de comandos usam o esquema
registrado da CLI, `doctor` valida alterações propostas e o scaffolding gera
tarefas e perfis suportados. Consulte [validação de configuração](./advanced/validation.md)
para saber sobre a limitação restante do carregador e a verificação estrita
explícita.
:::

## Veja Também {#see-also}

- [Referência do arquivo de configuração](./config-file.md)
- [Alvos](./targets/overview.md)
- [Tarefas](./tasks/simple-tasks.md)
- [Perfis](./profiles/overview.md)
- [Comandos nativos de projeto](../commands/custom/creating-commands.md)
