---
title: "Variáveis de Ambiente"
description: "Entradas de configuração, ambientes de processos filhos e segredos sem autoridade implícita"
slug: "/pt-br/docs/configuration/variables/environment"
locale: "pt-br"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Variáveis de Ambiente {#environment-variables}

Use variáveis de ambiente para valores fornecidos por uma estação de trabalho,
runner de CI ou gerenciador de serviços. Mantenha definições de operações,
seleção de alvos e validação na configuração revisada do projeto. Um valor não é
permissão para executar um comando.

Três ambientes são distintos: o processo que executa o Xec, a configuração
resolvida pelo Xec e o processo filho ou alvo remoto. Definir uma variável de
configuração não a exporta automaticamente para um processo filho nem para um
host remoto.

:::note Escopo de versão
O tratamento literal de entradas em tempo de execução, a interpolação segura de
tarefas, as pré-visualizações sem execução de comandos e `envMode: 'replace'`
descrevem a implementação da versão 0.13.0. Não assuma essas garantias na
versão publicada Xec 0.12.0. Mantenha valores não confiáveis fora da configuração
executável nessa versão; atualize antes de depender desses limites. Os exemplos
que apenas leem valores comuns de ambiente não precisam do modo de substituição.
:::

## Tipos de Variáveis de Ambiente {#environment-variable-types}

### Configurações do Xec {#1-xec-system-variables}

| Variável | Finalidade |
| --- | --- |
| `XEC_CONFIG` | Arquivo de configuração adicional, mesclado sobre a configuração do projeto |
| `XEC_PROFILE` | Perfil selecionado quando o chamador não selecionou um explicitamente |
| `XEC_HOME_DIR` | Diretório de configuração global; o padrão é `~/.xec` |
| `XEC_COMMANDS_PATH` | Diretórios adicionais de comandos do projeto |
| `XEC_DEBUG` | Habilita a saída de diagnóstico; remova para operação normal |
| `NO_COLOR` | Solicita saída de terminal sem cores |

Os caminhos de comandos usam o delimitador de lista de caminhos da plataforma em
desenvolvimento: `:` no POSIX, `;` no Windows. O Xec 0.12.0 divide essa
configuração usando `:`, o que é inadequado para um caminho com letra de
unidade no Windows. Diretórios de comandos contêm código executável; adicione
apenas diretórios confiáveis. `XEC_NO_INTERACTIVE` é consumido pelo scaffolding;
ele **não** é uma garantia universal de que todo comando evitará prompts. Use
as opções explícitas não interativas de cada comando e o comportamento
documentado para CI.

### Variáveis de configuração {#2-configuration-variables}

Use `XEC_VARS_` para dados de configuração. Cada sublinhado torna-se um
separador de caminho e os valores permanecem como strings:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Isso sobrescreve `vars.database.host`, e não `vars.database_host`. Para uma chave
que contenha um sublinhado, declare a chave no YAML e referencie uma variável de
ambiente comum com `${env.NAME}`. Não use nomes `XEC_` arbitrários para
configurações da aplicação. O carregador mapeia nomes prefixados para caminhos
de configuração; caminhos sem suporte podem falhar na validação. A versão em
desenvolvimento rejeita tentativas de definir `tasks` ou `profiles` por meio de
sobrescritas de ambiente.

### Segredos {#3-secret-variables}

O provedor de segredos `env` lê `SECRET_` por padrão. Por exemplo,
`${secrets.api-key}` lê `SECRET_API_KEY`: a chave é convertida para maiúsculas e
pontos/hífens tornam-se sublinhados. Forneça o valor por meio do ambiente do
processo Xec, e não em um arquivo versionado ou argumento de linha de comando.
Consulte [gerenciamento de segredos](#secret-management).

### Variáveis de aplicação {#4-user-environment-variables}

Nomes como `APP_API_URL`, `NODE_ENV` e `PATH` pertencem à aplicação ou ao host.
O Xec lê esses valores por meio de `${env.NAME}` na configuração ou
`process.env.NAME` em um script local. Use um prefixo da aplicação em vez do
prefixo reservado `XEC_`. Preserve variáveis do host como `HOME` e `PATH`, a
menos que a operação exija explicitamente um valor diferente.

## Usando Variáveis de Ambiente {#using-environment-variables}

### Valores de configuração {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Um valor não definido sem um padrão resulta em erro. Uma string vazia é um valor
fornecido; ela não ativa o padrão. O interpolador em desenvolvimento aceita tanto
`${env.NAME:default}` quanto `${env.NAME:-default}` com a mesma semântica de
**apenas quando não definido**; isso não equivale ao operador `:-` de vazio ou
não definido do shell.

Valores de ambiente, parâmetros de tarefa, resultados de segredos e saídas de
comandos permanecem literais em desenvolvimento, mesmo quando seu texto contém
`${cmd:...}`. Templates de configuração revisados podem referenciar outras
variáveis; dados em tempo de execução não podem se tornar recursivamente texto
de template executável. Isso não transforma um arquivo de configuração em uma
sandbox: expressões `${cmd:...}` escritas na configuração são código executável
e exigem [confiança de configuração](../../commands/built-in/config.md).

### Tarefas de comando {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Execute `pnpm exec xec run show-mode`. O `env` da tarefa fornece valores ao
processo filho; ele não substitui o ambiente local herdado. Para uma tarefa com
múltiplas etapas, os valores da etapa sobrescrevem os da tarefa, e opções
explícitas de execução sobrescrevem ambos. Os padrões do alvo são aplicados
antes dos valores da tarefa/execução. Um alvo remoto recebe os valores
declarados para ele; não presuma que todo o seu ambiente local é encaminhado.

Para argumentos de comando interpolados, deixe o Xec gerenciar o escape. Em
desenvolvimento, `${params.name}` é tratado como dado, inclusive dentro de
palavras comuns entre aspas POSIX/PowerShell. Referências após escapes de
shell, em comentários ou programas de shell aninhados ambíguos são rejeitadas;
arrays de argumentos não podem aparecer dentro de aspas. Prefira interpolação
sem aspas e `argv` explícito sempre que possível. Não construa texto de comando
de shell a partir de strings não confiáveis.

### Scripts {#in-scripts}

O campo `script` de uma tarefa é um caminho de arquivo, não um corpo JavaScript
inline. Este script verifica a presença de variáveis sem imprimir credenciais:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Execute `pnpm exec xec run ./verify-environment.ts`. Scripts são executados
localmente no processo do Xec. Os padrões de ambiente da tarefa/alvo aplicam-se
ao seu motor de comandos `$target`; eles não reescrevem `process.env`, não
realocam o script para uma máquina remota nem isolam suas importações. Use uma
tarefa de comando para um processo filho com propriedade separada.

## Precedência de Variáveis de Ambiente {#environment-variable-precedence}

As fontes de configuração são mescladas da menor para a maior prioridade:

1. Padrões integrados.
2. Configuração global em `XEC_HOME_DIR` (normalmente `~/.xec`).
3. Configuração do projeto.
4. O arquivo selecionado por `XEC_CONFIG`.
5. Sobrescritas de ambiente prefixadas, como `XEC_VARS_PORT`.
6. Sobrescritas de variáveis e alvos do perfil ativo.

Valores de perfil podem, portanto, sobrescrever `XEC_VARS_PORT`. Esta é a
precedência de configuração, distinta da mesclagem de ambiente de processos
filhos. Para um valor não secreto, inspecione o resultado com
`pnpm exec xec config get vars.port`; não despeje configurações resolvidas que
contenham credenciais em logs de CI.

## Definindo Variáveis de Ambiente {#setting-environment-variables}

### Invocação ou shell atual {#shell-export}

Em shells POSIX, prefixe uma única invocação:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

No PowerShell, defina o ambiente do processo antes de invocar o mesmo comando:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Esses exemplos assumem a tarefa `show-mode` acima. Eles não criam uma
configuração persistente no host nem implantam uma aplicação.

### Arquivos `.env` {#env-files}

O Xec não carrega arquivos `.env` automaticamente, e `dotenv` não é um provedor
de segredos implementado. Use a injeção de ambiente do seu sistema de
CI/gerenciador de serviços ou um carregador explícito e confiável de arquivos de
ambiente antes de iniciar o Xec. O comando `source` do shell executa um arquivo
como código; ele não é um parser seguro de dotenv. Evite
`export $(cat .env | xargs)`, que perde aspas e pode expor valores. Mantenha
arquivos `.env` reais fora do controle de versão; um arquivo `.env.example` deve
conter apenas nomes e padrões inofensivos.

### Jobs de CI {#cicd-systems}

Forneça segredos usando o ambiente protegido do sistema de CI, com escopo
restrito à etapa que precisa deles. Instale dependências fixadas do projeto
antes de `pnpm exec xec run <task>`. Revise quais revisões de workflow e
contribuições não confiáveis podem acessar esses valores. O Xec não configura
permissões de CI, não provisiona segredos nem torna uma implantação repetida
segura apenas por ser uma tarefa.

### GitHub Actions {#github-actions}

Defina entradas não secretas no mapa `env` do job/etapa e injete credenciais a
partir do armazenamento de segredos do repositório ou do ambiente. Restrinja
ambientes de implantação e permissões independentemente do Xec. Um checkout,
instalação de dependências e uma etapa `run` explícita são obrigatórios; um bloco
`env` sozinho não constitui um workflow.

### GitLab CI {#gitlab-ci}

Use variáveis de CI protegidas com escopo restrito ao ambiente e job
pretendidos. O mascaramento de logs não impede um job de ler seu ambiente;
revise o código do job e a confiança do runner antes de fornecer credenciais.

### Jenkins {#jenkins}

Vincule credenciais dentro do estágio de pipeline relevante. Invoque lá o mesmo
comando de projeto Xec fixado; não coloque valores de credenciais em strings de
comando shell nem os persista em arquivos de configuração gerados do projeto.

## Seleção de Perfil via Ambiente {#profile-selection-via-environment}

### Padrão da sessão {#default-profile}

`XEC_PROFILE` seleciona um perfil declarado para comandos que carregam a
configuração do projeto. Ele não afeta um script independente apenas por estar
definido. Use um ambiente explícito ou um job de CI revisado em vez de adivinhar
um perfil de produção a partir do nome de usuário, nome da branch ou presença de
`CI`.

### Uma única invocação {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Isso assume que existe um perfil `staging`. Um perfil explícito passado por um
chamador de API tem precedência sobre `XEC_PROFILE`. Consulte
[perfis](../profiles/overview.md) para declarações e herança.

### Seleção explícita em automação {#dynamic-profile-selection}

Um job de CI pode escolher um perfil revisado a partir da entrada de ambiente
declarada. Valide essa escolha antes de invocar o Xec e rejeite valores
desconhecidos; não use produção como fallback para uma branch ou usuário não
reconhecido.

## Gerenciamento de Segredos {#secret-management}

### Provedor de ambiente {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Forneça `SECRET_API_KEY` antes de carregar esta configuração. Um valor vazio no
provedor é tratado como ausente; não use um segredo vazio como sentinela. Os
provedores implementados são `local`, `env` e `git`; Vault, AWS Secrets Manager,
1Password e dotenv não estão implementados. A busca de segredos também possui um
fallback de ambiente `SECRET_`; um prefixo de provedor personalizado não é um
limite de isolamento.

Gravações do provedor em `env` alteram apenas o processo atual. Elas não
persistem entre invocações nem atualizam um armazenamento de segredos de CI.
Não coloque segredos em `vars`, a menos que um consumidor precise desse valor
resolvido, e nunca imprima o resultado completo.

## Depurando Variáveis de Ambiente {#debugging-environment-variables}

### Rastrear uma entrada não secreta {#trace-variable-resolution}

Acompanhe a entrada nomeada através do ambiente do host, da referência de
configuração e da atribuição `env` do processo filho. Inspecione a presença em
cada limite em vez de imprimir todos os valores de ambiente ou configuração. A
[lista de precedência](#environment-variable-precedence) explica qual perfil
definido pode sobrescrevê-la.

### Testar uma sobrescrita {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Use um valor inofensivo e o perfil pretendido do projeto. Isso verifica a
resolução, não se a aplicação aceita essa porta ou se um processo remoto a
recebeu.

## Padrões Comuns {#common-patterns}

### Desenvolvimento {#development-environment}

Mantenha endereços de API locais e modos em um perfil de desenvolvimento ou em
padrões não secretos. Exija credenciais explicitamente. Evite um `DEBUG=*`
genérico em exemplos que possam ser copiados para ambientes compartilhados.

### Produção {#production-environment}

Deixe o gerenciador de serviços ou o ambiente protegido de CI fornecer segredos
em tempo de execução. Selecione explicitamente o alvo de implantação e o perfil.
Não salve uma configuração resolvida contendo credenciais como um artefato de
release reutilizável.

### Docker {#docker-environment}

Declare o ambiente do contêiner por meio do alvo Docker ou de sua configuração
de implantação proprietária. Não embuta segredos em instruções `ENV` do
Dockerfile ou em camadas de imagem. O `process.env` local não é o ambiente do
contêiner.

### Kubernetes {#kubernetes-environment}

Use as referências de ambiente/Secret revisadas da carga de trabalho e os
controles de acesso do Kubernetes. Passar valores para um comando `kubectl exec`
não atualiza um Deployment nem rotaciona seus pods. O Xec não fornece esses
efeitos de ciclo de vida implicitamente.

## Melhores Práticas de Segurança {#security-best-practices}

### Mantenha credenciais fora do código-fonte {#1-never-commit-secrets}

Mantenha credenciais, arquivos de ambiente reais e configurações resolvidas fora
do Git. Ignorar um arquivo após commitá-lo não remove seu histórico; rotacione
credenciais expostas por meio do seu provedor/proprietário. Use
[provedores de segredos](#secret-management) para fornecer dados sem embuti-los
no texto do comando.

### Escolha o proprietário do segredo {#2-use-secret-management}

Use o provedor que detém a credencial, com acesso restrito à operação. Uma
variável de ambiente é transporte para um valor, não armazenamento criptografado
ou um serviço persistente de gerenciamento de segredos.

### Valide antes dos efeitos {#3-validate-required-variables}

Verifique nomes obrigatórios, formatos de valor e o alvo selecionado antes de
iniciar uma mutação. Uma dependência de tarefa ou uma verificação explícita em
script pode assumir essa validação; não existe contrato `hooks.before` em
tarefas. Um dry-run é uma pré-visualização, não permissão para pular validação
ou prova de que uma implantação terá sucesso.

### Limite a saída {#4-sanitize-output}

Relate nomes de variáveis ausentes, não seus valores. A redação em diagnósticos
é uma camada de proteção adicional, não uma garantia de que todo segredo
específico da aplicação seja reconhecido. `stdout`/`stderr` brutos da API ficam
intencionalmente disponíveis ao chamador; sanitize o que você publica em logs
ou relatórios.

### Limite as entradas do processo filho {#5-use-minimal-exposure}

Um mapa `env` normalmente é **mesclado** com as variáveis locais herdadas. Ele
não é uma lista de permissões (allowlist). O Core em desenvolvimento oferece
suporte explícito a `envMode: 'replace'` local, também encaminhado por Pipeline
e operações de release. Esse modo passa apenas o mapa fornecido, incluindo um
`PATH` explícito quando necessário; um mapa omitido significa um ambiente vazio.
Adaptadores remotos rejeitam o modo de substituição antes da execução. Consulte
[ambientes de Pipeline](../../ops/pipeline.md) e
[entradas de release](../../ops/release.md).

O modo de substituição limita entradas do processo; ele não cria sandbox de
sistema de arquivos, rede ou acesso ao kernel. O campo `env` de tarefas YAML não
o habilita. Escolha a API de execução apropriada e a identidade de
processo/contêiner com privilégio mínimo para a operação.

## Solução de Problemas {#troubleshooting}

### Valores ausentes {#variable-not-found}

Verifique a presença sem expor um valor:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Se o carregamento da configuração falhar, verifique se a variável está exportada
para o processo do Xec e se as maiúsculas/minúsculas coincidem. Um valor em um
arquivo de shell pai ou serviço remoto não fica automaticamente disponível
localmente. Inspecione apenas chaves de configuração sabidamente não secretas.

### Precedência inesperada {#variable-not-overriding}

Verifique o perfil ativo e a ordem das fontes de configuração acima.
`XEC_VARS_APP_NAME` significa `vars.app.name`, não `vars.app_name`. Sobrescritas
de ambiente são strings; valide/converta entradas numéricas ou booleanas da
aplicação em sua camada proprietária. Remova `XEC_DEBUG` após o diagnóstico e
revise qualquer log de depuração antes de compartilhá-lo.

### Caracteres especiais {#special-characters}

Coloque valores entre aspas de acordo com o shell do host antes de o Xec
iniciar. Por exemplo, aspas simples POSIX preservam `$`, crases e espaços
literalmente:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

A interpolação do Xec e o parsing do shell são etapas diferentes. Evite uma
segunda interpretação de shell sobre dados em tempo de execução; use argumentos
de template ou `argv` explícito através do Core.

## Notas Específicas de Plataforma {#platform-specific-notes}

### Linux e macOS {#linuxmacos}

`export` afeta o shell atual e seus descendentes. Um gerenciador de serviços pode
usar um ambiente diferente do de um shell interativo. Não presuma que editar um
arquivo de inicialização de shell atualiza um serviço já em execução.

### Windows {#windows}

`$env:NAME` do PowerShell e `set NAME=value` do CMD afetam a árvore de processos
atual. Configurações persistentes de usuário/máquina afetam processos futuros,
não uma instância do Xec em execução. Use `;` para listas de diretórios de
comandos com a CLI em desenvolvimento.

### WSL {#wsl}

Processos Windows e WSL têm convenções distintas de ambiente e caminhos.
Encaminhe apenas os valores nomeados de que você precisa; não compartilhe um
ambiente inteiro contendo segredos nem misture caminhos de comando do Windows
com os do Linux.

## Configuração Sustentável {#best-practices}

### Documente nomes obrigatórios {#1-document-required-variables}

Para cada entrada, documente seu proprietário, formato esperado, se é
obrigatória e se pode aparecer em logs. Uma lista em um README é documentação,
não validação executável; a tarefa ou aplicação deve realizar a verificação.

### Forneça exemplos inofensivos {#2-provide-example-configuration}

Um `.env.example` pode listar padrões locais não secretos e marcadores vazios
para credenciais obrigatórias. Explique como o runtime escolhido o carrega; o
Xec não carrega arquivos implicitamente apenas por terem esse nome.

### Mantenha namespaces claros {#4-use-consistent-naming}

Reserve `XEC_` para configurações e sobrescritas do Xec. Use um prefixo de
aplicação estável para valores comuns e o prefixo configurado do provedor de
segredos para credenciais.

### Agrupe a configuração deliberadamente {#5-group-related-variables}

Use objetos `vars` aninhados para configurações relacionadas e valide-os em
conjunto. Lembre-se de que `XEC_VARS_DATABASE_HOST` endereça um caminho
aninhado; sublinhados são separadores, não caracteres literais nessa sintaxe de
sobrescrita.

## Veja Também {#see-also}

- [Variáveis](./overview.md): referências e interpolação.
- [Perfis](../profiles/overview.md): configuração revisada específica por ambiente.
- [Comandos de configuração](../../commands/built-in/config.md): inspeção e confiança.
- [Tarefas](../tasks/overview.md): operações executáveis e dependências.
