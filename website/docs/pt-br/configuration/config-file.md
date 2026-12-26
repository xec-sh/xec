---
title: "Estrutura do Arquivo de Configuração"
description: "Campos de configuração, precedência de fontes e limites de execução implementados"
slug: "/pt-br/docs/configuration/config-file"
locale: "pt-br"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Estrutura do Arquivo de Configuração {#configuration-file-structure}

O arquivo de projeto descreve valores reutilizáveis, alvos de execução e tarefas. A
versão do formato é `version: '1.0'`; ela é independente da versão instalada do pacote
Xec. `name` e `description` são metadados opcionais.

## Localização do arquivo {#file-location}

A partir do diretório de trabalho, a descoberta dá preferência ao ancestral mais próximo que contém
`.xec/config.yaml` ou `.xec/config.yml`, depois ao `package.json` mais próximo com
`workspaces` e, em seguida, à raiz `.git` mais próxima. Se nenhum for encontrado, usa o diretório de trabalho.

Dentro da raiz escolhida, `.xec/config.yaml` e `.xec/config.yml` têm precedência sobre os arquivos
`xec.yaml` e `xec.yml` na raiz. Se o diretório de trabalho for diferente, seus
candidatos em `.xec` também são verificados antes dos arquivos no nível da raiz. O primeiro arquivo
de projeto encontrado é usado; esses candidatos não são mesclados entre si.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Um `--config` explícito substitui a descoberta de projeto para um comando que suporte
essa opção. Já `XEC_CONFIG` adiciona um arquivo de maior prioridade à configuração
descoberta. Nenhum dos dois remove as camadas global, de ambiente ou de perfil.

## Estrutura raiz {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Formato do arquivo {#file-format}

Use YAML em UTF-8 e coloque aspas nos valores que precisam permanecer como strings. A indentação com dois espaços
mantém os mapeamentos legíveis. Evite chaves de mapeamento duplicadas: elas não podem representar
camadas de configuração separadas.

## Variáveis {#variables-section}

Variáveis são dados de configuração reutilizáveis: strings, números, booleanos, arrays
e objetos aninhados.

### Interpolação {#variable-interpolation}

| Referência | Significado |
| --- | --- |
| `${vars.app.name}` ou `${app.name}` | Uma variável de configuração |
| `${env.HOME}` | Uma variável de ambiente do processo |
| `${env.DEPLOY_ENV:staging}` | Variável de ambiente com um valor padrão literal |
| `${params.message}` | Um parâmetro de tarefa, resolvido para aquela invocação |
| `${secrets.api_key}` ou `${secret:api_key}` | Um valor do provedor de segredos selecionado |
| `${cmd:git rev-parse --short HEAD}` | Saída stdout sem espaços extras de um comando de shell em tempo de carregamento |

O separador de valor padrão é `:`, e não `:-` como no Bash. Uma referência não resolvida falha;
ela não é substituída silenciosamente por um valor vazio. Não nomeie uma variável de configuração como
`env`, `params`, `cmd` ou `secret`, pois são namespaces reservados.

### Substituição de comandos {#command-substitution}

Uma referência de comando é uma configuração executável. Revise e aprove o arquivo
exato antes de carregá-lo usando a [confiança de configuração](../commands/built-in/config.md#configuration-trust).
Um comando que falha impede o carregamento. Salvar por meio de `ConfigurationManager` preserva
o template original em vez de gravar segredos resolvidos ou stdout em disco.

O código-fonte atual trata parâmetros, sobrescritas de ambiente, segredos e stdout de comandos
como dados terminais; ele não os avalia recursivamente como novos templates.
Essa correção de segurança é mais recente do que a versão publicada 0.12.0. Até atualizar, não
forneça valores não confiáveis em definições de comandos de shell interpolados.

## Alvos {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Estas são declarações; este exemplo não cria o host, contêiner ou pod.
Use referências qualificadas como `hosts.staging` quando outro alvo puder ter
o mesmo nome curto. Para configuração SSH, o campo é `user`; a API programática do
Core usa `username`. Revise a chave do host verificada antes de conectar.

Defina um prazo de execução em `targets.defaults.timeout` ou na tarefa específica.
Não existe uma configuração de execução de nível raiz `timeout` ou `XEC_TIMEOUT`. Padrões específicos
de adaptadores pertencem a `targets.defaults.ssh`, `.docker` ou `.kubernetes`; consulte a
[referência de alvos](./targets/overview.md) para ver os campos suportados.

## Tarefas {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Uma tarefa usa um comando, um script ou uma lista de etapas. As etapas podem executar comandos,
scripts ou outra tarefa nomeada. Não se deve inferir um recurso não suportado
a partir de uma chave YAML arbitrária: agendamento, cache de tarefas, hooks de eventos e rollback
automático não são implementados pelo executor de tarefas de configuração. O código-fonte atual
rejeita explicitamente essas declarações anteriormente aceitas.

Os padrões de tarefas e etapas, fan-out, cancelamento e políticas de falha são detalhados
no [guia de tarefas](./tasks/simple-tasks.md). Um script pode implementar um fluxo de trabalho
mais rico por meio do Ops. Um comando de recuperação não é prova de que a recuperação teve sucesso;
verifique a pós-condição antes de relatar sucesso.

## Perfis {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Um perfil sobrescreve `vars` e `targets`. Selecione um com `XEC_PROFILE=staging`,
com a opção `profile` da biblioteca ou com a opção `--profile` declarada de um comando da CLI.
Não é uma flag universal de raiz; `xec run` usa `XEC_PROFILE`.
Um arquivo separado `.xec/profiles/staging.yaml` contém o corpo do perfil, sem um
invólucro `profiles:`. Perfis herdados devem existir; mantenha sua relação
explícita.

## Padrões de comandos {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

O código-fonte atual valida estes campos contra a mesma árvore de opções do Commander que
analisa a CLI. Use nomes de comandos canônicos (`copy`, e não `cp`), nomes de opções em camelCase
e nomes reais de subcomandos aninhados. Os valores configurados sobrescrevem os padrões
do parser; valores explícitos da CLI, incluindo `false`, `0` e string vazia, vencem.
Chaves desconhecidas falham antes que a operação proprietária seja iniciada.

Os comandos que consomem esta seção são `on`, `in`, `copy`, `forward`, `watch`,
`logs` e `docker`. Controles de invocação como `config`, `profile`, `dryRun` e
`output` devem ser selecionados na linha de comando. Não há um `commands.defaults`
genérico. Essas correções de precedência e validação não estão na versão 0.12.0 do npm; nessa
versão, passe opções críticas explicitamente e verifique o comportamento efetivo.

## Scripts {#scripts-section}

O schema existente contém `scripts.env`, `scripts.globals` e
`scripts.sandbox`, mas o carregador de scripts não implementa esses controles.
`profile.env` também alimenta `scripts.env` e não é uma forma confiável de configurar
processos. Não use nenhum deles como limite de segurança.

Defina os valores de processo explicitamente no script ou em um mapeamento `env` de tarefa/alvo.
Importe módulos explicitamente. Para isolamento, use um contêiner real ou outro
limite de execução e verifique suas restrições.

## Segredos {#secrets-section}

```yaml
secrets:
  provider: env
```

Os provedores implementados são `local`, `env` e `git`. O provedor de ambiente lê
variáveis `SECRET_*` por padrão. O provedor local armazena segredos criptografados;
configure seu armazenamento através do [comando secrets](../commands/built-in/secrets.md).
Nomes declarados como `vault`, `aws-secrets`, `1password` e `dotenv` não possuem
implementação e são rejeitados.

A configuração do provedor é selecionada antes da interpolação geral de variáveis; não
assuma que uma expressão `${...}` dentro da configuração do provedor já tenha sido resolvida.
Passe ao provedor a configuração concreta exigida pela sua API.

## Extensões não suportadas {#extensions-section}

A versão publicada 0.12.0 aceitava um array `extensions`, mas não carregava nada a partir dele.
O código-fonte atual remove esse schema e recusa a chave antes da inicialização ou da
substituição de comandos. Coloque um comando nativo em `.xec/commands/`, importe um pacote
normal a partir de um script ou declare as tarefas diretamente. Não existe um manifesto de extensão
nem ciclo de vida de instalação de extensões.

## Precedência de configuração {#configuration-precedence}

| Prioridade, da menor para a maior | Fonte |
| --- | --- |
| 1 | Linha de base integrada |
| 2 | Configuração global |
| 3 | Arquivo de projeto ou arquivo `--config` explícito |
| 4 | Arquivo adicional `XEC_CONFIG` |
| 5 | Sobrescritas baseadas em caminho `XEC_*` |
| 6 | Perfil ativo |

Por exemplo, `XEC_VARS_APP_NAME=web` grava a string `web` em `vars.app.name`.
Todos os underscores separam componentes do caminho; esse mecanismo não consegue escrever um underscore
literal em uma chave. Parâmetros de tarefa são dados de invocação separados. O código-fonte atual
também recusa definições executáveis de tarefas/perfis fornecidas por meio de caminhos de ambiente
em vez de arquivos de configuração revisados.

## Validação {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

A CLI verifica a configuração e o schema nativo de padrões de comandos. Ela não
comprova acesso remoto, correção de scripts ou integridade de implantação. `doctor` é uma
edição explícita: revise as alterações propostas antes de aplicá-las. Não há nenhuma
migração automática prometida a partir de um formato de configuração mais antigo inventado.

## Veja também {#see-also}

- [Visão geral da configuração](./overview.md)
- [CLI de configuração](../commands/built-in/config.md)
- [Variáveis](./variables/overview.md)
- [Tarefas](./tasks/simple-tasks.md)
- [Alvos](./targets/overview.md)
