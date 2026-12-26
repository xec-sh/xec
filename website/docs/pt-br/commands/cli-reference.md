---
title: "Referência da CLI"
description: "Sintaxe de comandos instalados, escopo de opções, ambiente e contratos de falha"
slug: "/pt-br/docs/commands/cli-reference"
locale: "pt-br"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Referência da CLI {#cli-reference}

Use a CLI fixada pelo projeto, por exemplo `pnpm exec xec`. Os exemplos abaixo assumem essa instalação. Os nomes e aliases de comandos integrados são declarados em `apps/xec/src/utils/command-manifest.ts`; cada comando é dono de seu esquema nativo de opções.

## Sinopse {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Um atalho de tarefa (`xec check`) só fica disponível quando nenhum comando registrado possui esse nome. `deploy`, `build` e `test` são definições do projeto, não workflows integrados. Verifique a ajuda ou a definição da tarefa no projeto antes de usá-los.

## Opções globais {#global-options}

| Opção | Significado |
| --- | --- |
| `-h, --help` | Exibe a ajuda raiz ou do comando selecionado |
| `-V, --version` | Exibe a versão instalada da CLI |
| `--cwd <path>` | Define o diretório de trabalho antes da descoberta e execução |
| `-v, --verbose` | Habilita diagnósticos detalhados |
| `-q, --quiet` | Suprime a apresentação não essencial do Xec |
| `--no-color` | Desabilita a apresentação colorida |
| `-e, --eval <code>` | Avalia código no runtime de scripts do Xec |
| `--repl` | Abre o runtime interativo de scripts |

### Escopo das opções {#output-control}

Coloque as opções raiz antes da palavra do comando. Flags curtas podem ter um significado diferente dentro de um comando: `-v` na raiz significa verbose; `logs -v` significa inverter seu filtro. O modo silencioso (`--quiet`) não consegue suprimir saídas arbitrárias emitidas pelo código do projeto.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Para execução local explícita, `xec -- <executable> [arguments]` preserva cada argumento como dado literal. Espaços, aspas, cifrões e operadores de shell não são reinterpretados. Solicite um shell explicitamente quando essa for a operação pretendida, por exemplo `xec -- sh -c 'printf "%s\\n" hello | wc -l'` em POSIX. O código-fonte atual ignora a descoberta de comandos/configuração do projeto para esse formato e nunca adivinha um host, contêiner ou pod. Use `on` ou `in` para execução remota. Essas correções de argv e descoberta são mais recentes que a versão 0.12.0 do npm.

## Opções de comando {#command-options}

Use `xec <command> --help` e a ajuda dos subcomandos para consultar o esquema instalado. `--config`, `--profile`, `--dry-run` e `--output` não são flags raiz. Seu suporte e escopo pertencem à operação selecionada.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Concorrência {#parallel-execution}

`copy` recebe exatamente dois endpoints e não possui opção `--timeout`. `on` é sequencial, a menos que `--parallel` seja fornecido; seu limite de concorrência tem padrão 10. `copy` usa um limite de 4 quando cópia paralela é solicitada. Os limites descrevem trabalho concorrente, não uma garantia de ganho linear de velocidade.

### Scripts {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Parâmetros de tarefa {#3-task-execution}

Os exemplos de tarefa exigem uma tarefa `hello` declarada com um parâmetro `message`. Argumentos desconhecidos de script são encaminhados; parâmetros de tarefa devem ser nomeados e são validados contra a definição da tarefa. Um parâmetro de tarefa chamado `profile` não é um seletor de perfil. Selecione a configuração da tarefa com `XEC_PROFILE`.

Um arquivo `.ts`, `.js` ou `.mjs` também pode ser invocado diretamente. O script é executado localmente com `args`, `argv`, `$` e os utilitários de script documentados. Seu motor de execução seleciona onde os comandos de shell são executados. A transformação de TypeScript usa o carregador do Xec; um bootstrap separado com `tsx` ou `ts-node` é desnecessário.

### Comandos dinâmicos {#5-dynamic-commands}

O projeto mantém comandos em `.xec/commands/`. A função de registro exportada por eles recebe o programa Commander nativo. Coloque validação e ajuda nesse esquema e chame APIs públicas de Core/Ops na ação. Um comando dinâmico é código de programa confiável e pode produzir efeitos mesmo durante o carregamento do módulo; `--help` ou uma flag `--dry-run` personalizada não constitui uma sandbox geral.

## Precedência de configuração {#configuration-precedence}

As camadas de configuração, da menor para a maior prioridade, são: linha de base integrada, arquivo global, arquivo do projeto, arquivo adicional `XEC_CONFIG`, valores `XEC_*` e perfil ativo. Opções explícitas de comando são então aplicadas pelo comando da CLI proprietário. Parâmetros de tarefa formam um namespace de invocação separado.

### Padrões da CLI e de comandos {#1-command-line-options}

O código-fonte atual resolve os padrões de comandos a partir do esquema real daquele comando: valores explícitos da CLI prevalecem sobre a configuração, que prevalece sobre os padrões do parser. Ele preserva valores explícitos `false`, `0` e strings vazias e recusa chaves desconhecidas. Essas correções não estão na versão 0.12.0 do npm; passe valores críticos explicitamente nessa versão. Veja [campos de configuração](../configuration/config-file.md#commands-section).

## Variáveis de ambiente {#environment-variables}

| Variável | Significado |
| --- | --- |
| `XEC_HOME_DIR` | Diretório global de configuração em vez de `~/.xec` |
| `XEC_CONFIG` | Arquivo de configuração adicional, acima do arquivo do projeto |
| `XEC_PROFILE` | Perfil de configuração ativo |
| `XEC_COMMANDS_PATH` | Diretórios adicionais de comandos dinâmicos |
| `XEC_DEBUG` | Diagnósticos adicionais no subsistema relevante |
| `XEC_NO_INTERACTIVE` | Desabilita prompts de scaffolding; execuções sem terminal também não podem exibir prompts |
| `NO_COLOR`, `FORCE_COLOR=0` | Controles padrão de cor |

Sobrescritas de caminho usam letras minúsculas e substituem cada sublinhado por um ponto: `XEC_VARS_APP_NAME=web` significa `vars.app.name = 'web'`. Os valores permanecem como strings. Não existem controles universais de execução chamados `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` ou `XEC_VERBOSE`. Use as opções reais do comando ou as configurações do alvo/tarefa.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Essas atribuições usam sintaxe de shell POSIX. No Windows, defina variáveis de ambiente do processo usando a sintaxe do shell chamador; o Xec não reescreve o shell do host.

## Pré-visualização e saída para máquina {#preview-and-machine-output}

Um dry run suportado deve identificar o que é conhecido sem executar o efeito. O código-fonte atual recusa a substituição de comandos na configuração durante um dry run; pré-visualizações de script/eval não avaliam o programa e, portanto, não conseguem enumerar seus efeitos. `new` recusa explicitamente pré-visualizações não suportadas em vez de gravar arquivos por trás de uma flag `--dry-run`. Essas proteções são mais recentes que a versão 0.12.0 do npm.

Use saída estruturada apenas onde o comando define um resultado estruturado. `xec config --output json validate` retorna `valid`, `errors` e `warnings`. Não faça parse de texto colorido como recibo de deploy nem assuma que uma flag genérica de saída serializa tudo o que um script do projeto imprime.

### Release de workspace {#workspace-release}

Após [registrar o comando](../ops/release.md#use-the-library-in-another-workspace), execute `pnpm exec xec release --help`. Selecione uma operação por invocação.

| Operação | Efeito com confirmação |
| --- | --- |
| `--list-packages` | Imprime o inventário público em ordem de dependência. Não exige versão nem confirmação. |
| `--prepare` | Faz commit das versões, compila, verifica pacotes e cria a tag local. Adicione `--offline` para dependências em cache. |
| `--push` | Faz push atômico da branch configurada e da tag exata. |
| `--ship` ou `--resume` | Exige a CI de push configurada, reconcilia uploads de registro e verifica o GitHub. Adicione `--managed-registry` apenas para publicação no Omnitron. |
| `--github-only` | Verifica todos os uploads existentes e recupera o GitHub. Apenas esta operação aceita `--workspace <path>`. |

Informe uma versão exata sem o prefixo `v`. Use `--dry-run` para um plano local e `--yes` para executar a operação selecionada. O plano não consulta serviços remotos. Mantenha a mesma [linha de base de notas](../ops/release.md#changelog-and-release-notes) entre tentativas de envio e recuperação.

## Códigos de saída {#exit-codes}

O manipulador de erros compartilhado mapeia erros reconhecidos conforme a tabela a seguir. Erros nativos do parser, erros simples lançados e códigos de saída explícitos do projeto podem ter outra procedência; o código `1` por si só não classifica o desfecho remoto de uma operação.

| Código | Significado |
| --- | --- |
| 0 | Comando concluído com sucesso |
| 1 | Falha genérica ou não classificada |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Cancelamento por `SIGINT` / `SIGTERM` |

Um comando filho concluído retém seu código de saída diferente de zero, inclusive no modo silencioso. Para um comando direto bem-sucedido, stdout e stderr preservam seu fluxo e espaçamento; o modo silencioso suprime ambos os fluxos capturados. Comandos com falha usam stderr para diagnósticos. O código-fonte atual inclui uma prévia redigida de cada fluxo capturado, limitada a 16 KiB, e marca explicitamente o truncamento. Erros em JSON/YAML preservam `exitCode`, `signal`, `stdout`, `stderr` e `outputTruncated` quando disponíveis; o modo de depuração não adiciona texto ao redor desse documento. Causas de comandos aninhados usam a mesma prévia. Isso corrige a ausência de saída/status na versão 0.12.0 do npm. O limite se aplica à exibição de diagnósticos, não ao contrato de captura de resultado do Core.

### Cancelamento {#cancellation}

O código-fonte atual aborta o escopo de execução proprietário no primeiro sinal de encerramento e aguarda sua limpeza. Os prazos próprios da operação continuam válidos. Um segundo sinal força a saída e relata limpeza incompleta. Esse caminho de cancelamento coordenado é mais recente que a versão publicada 0.12.0.

Prefira retornar ou lançar um erro em um script em vez de chamar `process.exit()`, que ignora a limpeza aguardada. O cancelamento local ou a perda de transporte não comprovam que uma mutação remota foi revertida. Reconcilie o estado do alvo antes de tentar novamente.

## Solução de problemas {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Substitua `<command>` pelo comando que você está diagnosticando. Compare a versão instalada e sua ajuda com o lockfile do projeto. Não exclua um cache compartilhado nem reinicie serviços apenas para diagnosticar o parsing de comandos.

### Medindo desempenho {#performance-profiling}

Para um relatório de latência, registre o comando, a versão instalada, o runtime, a plataforma, o estado de cache frio/quente e medições repetidas. Não existe garantia universal de milissegundos ou memória para handshakes SSH, compilação de módulos ou descoberta de projeto.

## Veja também {#see-also}

- [Escolhendo uma interface de comando](./overview.md)
- [Arquivos de configuração](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Comandos personalizados](./custom/creating-commands.md)
- [Scripts portáteis](../introduction/portable-scripts.md)
