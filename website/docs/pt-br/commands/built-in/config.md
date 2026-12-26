---
title: "config"
description: "Inspecione e edite a configuração do projeto, alvos, variáveis e tarefas"
slug: "/pt-br/docs/commands/built-in/config"
locale: "pt-br"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` edita a configuração do projeto usando o mesmo carregador, esquema e definições de alvos utilizados pela execução. As alterações preservam os comentários e as configurações não relacionadas no arquivo do projeto.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Ler a configuração {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` lê a configuração resolvida. `--path` seleciona uma subárvore aninhada. `--json` também é aceito por `list`. `get` seleciona um valor usando notação de ponto. `view --defaults` destaca os padrões herdados na visualização legível por humanos.

## Editar valores {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Os valores permanecem como strings, a menos que `--json` faça o parse de um valor JSON. `set` e `unset` aceitam `--dry-run` para exibir a alteração proposta enquanto preservam o arquivo. Uma edição altera o documento do projeto e mantém a configuração herdada em sua origem original.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Edição interativa {#interactive-editing}

Execute `xec config` em um terminal para navegar por alvos, variáveis, tarefas, padrões e configurações personalizadas. O editor interativo utiliza prompts do Kit. O cancelamento encerra a edição atual antes que ela seja gravada.

Comandos interativos exigem tanto entrada quanto saída em terminal. Ambientes de CI, entrada redirecionada, `--quiet` e modos de saída para máquina exigem argumentos explícitos para as operações que os suportam.

## Alvos {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` solicita um host SSH, contêiner Docker ou pod Kubernetes e suas configurações de conexão. `edit` abre a definição nomeada. Um identificador qualificado seleciona sua entrada exata, como `hosts.staging` ou `containers.worker`. Um nome simples é aceito quando identifica uma única definição.

`delete` solicita confirmação. `--force` confirma explicitamente a exclusão da definição nomeada para automação. `add`, `edit` e `delete` suportam `--dry-run`.

## Variáveis {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Fornecer um valor para `vars set` grava esse valor diretamente, incluindo uma string vazia. Omitir o valor abre um prompt. Os nomes de variáveis usam letras maiúsculas, dígitos e sublinhados, começando com uma letra ou sublinhado.

`import` lê atribuições do arquivo `.env` indicado. `export` grava as variáveis atuais no arquivo indicado. Referências `$secret:` armazenadas são emitidas como comentários orientando o leitor a usar `xec secrets get`.

`vars delete` pede confirmação em um terminal, a menos que `--force` seja informado. `set`, `delete` e `import` aceitam `--dry-run`.

## Tarefas {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` exibe a tarefa nomeada. `create` abre um editor interativo de definição. `validate` verifica formatos de tarefas suportados pelo executor. `delete` confirma a tarefa nomeada exata, com `--force` para automação. `create` e `delete` aceitam `--dry-run`.

## Padrões {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Os quatro editores gravam os padrões de alvo ou comando após a conclusão bem-sucedida de todo o fluxo de prompts. Cada um aceita `--dry-run`. Arquivos comuns podem manter os padrões implícitos. Use `config set` para uma alteração explícita e não assistida.

O código-fonte atual deriva o editor de padrões de comandos a partir das opções nativas registradas e dos subcomandos. Ele não anuncia mais esquemas inexistentes como `exec`, `sync` ou `cp` apenas como alias. Chaves desconhecidas e controles exclusivos de invocação são recusados. Essa alteração é mais recente que a versão publicada 0.12.0.

## Validação e doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` carrega a configuração e relata problemas de esquema, alvos e definições de tarefas. Erros de validação produzem um status de saída de falha. `validate --output json` retorna um documento com `valid`, `errors` e `warnings`. `doctor --output json` inclui suas alterações e o resultado da validação em um único documento.

`doctor` normaliza a versão da configuração e propõe metadados de projeto ausentes. No código-fonte atual, ele valida o candidato completo proposto antes de gravar quaisquer correções; opções inválidas de comandos nativos também bloqueiam a gravação. `--dry-run` valida e pré-visualiza esse candidato sem salvá-lo. `--defaults` adiciona a linha de base compartilhada (`version: '1.0'` e o alvo local), e não um segundo inventário de cada padrão da CLI ou de adaptador.

Essas correções de validação e padrões são mais recentes que a versão 0.12.0 do npm. Nessa versão, revise as edições propostas e execute uma validação explícita após editar. Os metadados são opcionais, e um alvo Kubernetes pode legitimamente selecionar pods por rótulo sem um nome de pod explícito.

## Confiança na configuração {#configuration-trust}

Uma configuração contendo substituição de comandos pode executar código durante o carregamento. A aprovação é associada ao conteúdo revisado do arquivo.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` localiza o `.xec/config.yaml` ou `.xec/config.yml` mais próximo sem carregar seus comandos e, em seguida, solicita aprovação. `--list` exibe as aprovações existentes. `--revoke` remove a aprovação para a configuração de projeto selecionada.

## Guias relacionados {#related-guides}

- [Arquivos de configuração](../../configuration/config-file.md)
- [Validação de configuração](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
