---
title: "Validação de Configuração"
description: "Verifique a configuração, entenda o resultado e adicione verificações prévias explícitas sem executar um deploy."
slug: "/pt-br/docs/configuration/advanced/validation"
locale: "pt-br"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Validação de Configuração {#configuration-validation}

Verifique a configuração antes de executar uma operação. Separe três perguntas:
o documento pode ser carregado, a sua configuração é suportada e o alvo
pretendido consegue executar a operação? Uma verificação de configuração
bem-sucedida responde apenas pelas verificações que realmente executou; ela não é
um recibo de deploy.

:::warning Limitação do Xec 0.13.0
A CLI pode relatar uma configuração padrão válida depois que um arquivo YAML
malformado foi ignorado pelo carregador não estrito. Não use `xec config validate`
sozinho como uma verificação de admissão fail-closed para um arquivo não
confiável ou recém-editado. A verificação estrita explícita via biblioteca abaixo
rejeita falhas de carregamento. Essa limitação permanece na versão 0.13.0. A
próxima versão rejeita arquivos de configuração malformados ou ilegíveis em todos
os modos do carregador e rejeita um arquivo ausente selecionado explicitamente.
Caminhos de descoberta opcionais ainda podem estar ausentes. Até que essa versão
seja instalada, use a verificação estrita abaixo.
:::

## O que é verificado {#validation-levels}

| Camada | Verifica | Não estabelece |
| --- | --- | --- |
| Carregamento | Parsing YAML, seleção de origem, resolução de perfis e interpolação de valores | Que todos os arquivos esperados foram carregados por um chamador não estrito |
| Configuração | Sintaxe de versão, campos de alvo, definições de tarefas, herança de perfis, provedores de segredos suportados e padrões de comandos da CLI | Conectividade remota ou prontidão da aplicação |
| Verificação prévia de operação | Verificações explicitamente implementadas pela sua tarefa ou aplicação | Rollback automático, execução exactly-once ou autorização para alterar um alvo |

A validação pode carregar a configuração. Um `${cmd:...}` declarado é código
executável, e provedores de segredos podem ler estado externo. Use
`evaluateCommands: false` para uma verificação de biblioteca que precise recusar
essas avaliações. Uma recusa significa que o valor não pôde ser estabelecido
sob essa política.

### Validação de esquema {#1-schema-validation}
O validador verifica os campos de configuração suportados. Ele não garante uma
verificação completa em JSON Schema de todos os valores arbitrários em `vars`.

### Validação semântica {#2-semantic-validation}
O parsing de tarefas, a herança de perfis e os esquemas de padrões de comandos
fornecem verificações diferentes. Valores de runtime ausentes ou a resolução de
alvos podem falhar mais tarde durante a execução.

### Validação em runtime {#3-runtime-validation}
Execute sondagens explícitas e delimitadas contra o alvo pretendido. A
validação de configuração em si não executa um teste de prontidão remoto.

## Formato da configuração {#configuration-schema}

### Estrutura {#schema-structure}
Uma configuração possui `version` e os campos opcionais `vars`, `targets`,
`tasks`, `profiles`, `scripts`, `commands` e `secrets`. Consulte a
[referência de configuração](../config-file.md) para ver cada contrato suportado.

### Tipos {#type-validation}
Mantenha números e booleanos tipados no YAML. Sobrescritas via ambiente são
strings; valide conversões específicas da aplicação em vez de presumir coerção.

## Inspecione uma configuração {#validation-commands}

### Validação básica {#basic-validation}

Execute estes comandos em um projeto com uma configuração revisada:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` seleciona o arquivo e `--profile` seleciona o ambiente. `tasks
validate` verifica definições de tarefas; não as executa. `config validate`
não possui as opções `--runtime`, `--strict`, `--targets`, `--errors-only` nem
`--report`. Use `xec config --help` e a ajuda dos subcomandos para consultar o
esquema do comando instalado.

### Validação detalhada {#detailed-validation}
O resultado em JSON separa erros e avisos. É o mesmo caminho de validação da
saída legível por humanos, com os mesmos limites.

Inspecione os valores resolvidos separadamente:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

A configuração resolvida pode conter valores sensíveis. Evite coletar uma
configuração inteira em um log de CI compartilhado; selecione apenas os campos
necessários para o diagnóstico.

### Validação seletiva {#selective-validation}
`config tasks validate` verifica definições de tarefas. Para outra seção,
selecione-a com `config list --path` e adicione a verificação tipada da
aplicação responsável; não existe uma opção genérica `--targets` ou
`--variables` para validação.

## Rejeite falhas de carregamento explicitamente {#custom-validation}

### Scripts de validação {#validation-scripts}

Instale `@xec-sh/ops` como uma dependência fixada do projeto. Salve o código
abaixo como `.xec/check-config.ts` e execute `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Um arquivo selecionado ausente ou malformado causa rejeição. O carregamento
estrito rejeita avisos de validação assim como erros. Essa verificação do Ops
não substitui a validação da CLI para opções de comandos integrados; use ambas
quando a configuração declarar `commands`. Se a validação precisar de um
provedor de segredos ou executável, decida explicitamente seu escopo permitido
em vez de substituí-lo por um valor vazio.

### Validação pré-execução {#pre-execution-validation}

Uma tarefa YAML de script referencia esse arquivo; ela não contém JavaScript
inline:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Regras da aplicação {#validation-rules}

Use um primeiro passo explícito para a verificação prévia. Os campos de tarefa
`hooks`, `dependsOn`, `schedule` e regras arbitrárias de `validation` não são
implementados. Para grafos de dependência, use a [API Pipeline](../../ops/pipeline.md);
para regras específicas da aplicação, escreva uma função tipada chamada pela
tarefa.

## Diagnostique uma configuração rejeitada {#common-validation-errors}

| Diagnóstico | Verificar |
| --- | --- |
| Falha ao carregar YAML | A sintaxe e o arquivo exato selecionado por `--config` ou `configFilePath` |
| Versão ausente ou inválida | Uma `version` de configuração como `"1.0"`; isso é separado da versão do pacote Xec |
| Porta SSH inválida | Um número entre 1 e 65535 |
| Referência de contêiner ou pod ausente | Os campos de alvo `container`/`image` ou `pod`/`selector` |
| Tarefa inválida | Exatamente um de `command`, `script` ou `steps`, além dos campos de tarefa suportados |
| Erro de herança de perfil | Se o perfil base nomeado existe e a herança é acíclica |
| Provedor de segredos não suportado | Um provedor implementado: `local`, `env` ou `git` |
| Padrão de comando inválido | O nome e o tipo da opção no esquema real desse comando na CLI |

### Campos obrigatórios ausentes {#missing-required-fields}
Valide a configuração efetiva e confirme que a origem pretendida foi carregada.
Padrões podem fornecer valores; a presença deles não prova que o arquivo os
declarou.

### Referências inválidas {#invalid-references}
Verifique o identificador de alvo ou de tarefa aninhada na configuração
pretendida. Um formato válido por si só não prova que um recurso remoto exista.

### Dependências circulares {#circular-dependencies}
Remova ciclos na herança de perfis e em chamadas de tarefas aninhadas. Para um
DAG de dependências, use a API Pipeline em vez de campos `dependsOn` sem
suporte em passos de tarefas.

### Incompatibilidades de tipo {#type-mismatches}
Use o tipo de parâmetro declarado na tarefa e converta entradas externas
explicitamente. Uma string como `"8080"` não é automaticamente um valor de porta
no nível da aplicação.

Variáveis são dados, não uma declaração de esquema: definir `vars.port` não
estabelece um mínimo, máximo ou regra de negócio. Declare tipos de parâmetros de
tarefa quando aplicável e valide restrições de domínio no código. Para valores
indefinidos, use um padrão deliberado apenas quando ele tiver um significado
operacional válido.

## Variáveis {#variable-validation}

### Variáveis indefinidas {#undefined-variables}
Forneça valores obrigatórios explicitamente. Um padrão deve representar uma
escolha válida, não ocultar uma credencial, alvo ou identidade de release
ausente.

### Resolução {#variable-resolution}
Use `config get vars.NAME` para um valor selecionado. Os parâmetros de tarefa são
resolvidos no contexto de invocação; inspecionar uma definição não fornece suas
entradas de runtime.

### Referências circulares {#circular-references}
Mantenha acíclicas as referências de variáveis declaradas. A verificação direta
de autorreferência do validador não é uma prova de que todo grafo de
interpolação possível será resolvido.

## Alvos {#target-validation}

### Conectividade {#connectivity-testing}
Escolha explicitamente uma sondagem somente leitura e um prazo limite. Uma
sondagem bem-sucedida comprova apenas a capacidade e o alvo observados naquele
momento.

### SSH {#ssh-target-validation}
O esquema verifica o host e a porta. Autenticação, confiança de chave de host e
permissões de comando são estabelecidas pela operação SSH, não pela validação do
YAML.

### Docker {#docker-target-validation}
Declare um contêiner ou imagem e listas de volumes/portas tipadas corretamente.
O adaptador Docker é responsável pelo inventário, erros do daemon e prontidão; a
validação não faz pull de imagens.

### Kubernetes {#kubernetes-target-validation}
Declare um pod ou seletor e o namespace/contexto pretendido. A operação
Kubernetes estabelece acesso ao cluster, seleção de recursos e permissões.

## Tarefas {#task-validation}

### Forma de execução {#task-structure}
Cada tarefa seleciona uma forma: um comando, um caminho de script ou uma lista
de passos. Campos executáveis não suportados são rejeitados em vez de tratados
como capacidades.

### Dependências de passos {#step-dependencies}
Use passos ordenados ou o modo paralelo delimitado da tarefa. Um passo YAML não
possui um contrato de DAG `dependsOn`; a API Pipeline separada possui.

### Parâmetros {#parameter-validation}
Declare `required`, `type` e restrições aplicáveis, como enum `values` ou
`min`/`max` numéricos. Verifique regras de negócio entre campos na função
responsável.

## Perfis {#profile-validation}

### Herança {#inheritance-chain}
Mantenha o perfil base definido e a cadeia `extends` acíclica. Valide o perfil
realmente selecionado pelo operador, incluindo arquivos de perfil separados.

### Mesclagem {#profile-merging}
Use `config --profile staging view` para inspecionar a visão efetiva
selecionada. Perfis sobrescrevem a configuração de projeto e a derivada de
ambiente neste carregador; veja a
[precedência de origens](../../ops/config.md#config-sources-priority-order).

## Verifique o ambiente pretendido {#environment-validation}

### Verificações de ambiente {#environment-checks}

A validação de configuração não se conecta a servidores SSH, não faz pull de
imagens Docker, não consulta o Kubernetes e não inspeciona a saúde da aplicação.
Adicione verificações somente leitura usando o mesmo alvo explícito que
executará a operação. Por exemplo, após revisar e registrar a chave de host SSH:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Este script autônomo libera seu motor padrão no bloco `finally`. Em uma
aplicação compartilhada, quem possui esse motor controla o seu descarte. Sonde
apenas as capacidades de que a operação precisa. Um servidor alcançável não
implica espaço em disco disponível, permissões suficientes ou um serviço saudável;
estabeleça isso por meio da API da aplicação responsável. Uma sondagem que falhe
não deve recorrer à execução local.

### Verificações de recursos {#resource-validation}
Meça o espaço em disco, a memória ou a capacidade de serviço necessária por meio
da API comum do alvo. Não use a capacidade da máquina local como evidência para
um alvo remoto.

## Automação e relatórios {#continuous-validation}

### Feedback de pré-commit {#pre-commit-hooks}
Uma verificação de pré-commit pode acelerar o feedback após uma edição.
Mantenha-a restrita às entradas alteradas; seu sucesso não autoriza um deploy
posterior.

### Integração de CI {#cicd-integration}

Execute a verificação estrita explícita e as verificações dos projetos afetados
antes de qualquer mutação. Fixe a CLI e as bibliotecas no lockfile, instale
dependências congeladas e reutilize resultados bem-sucedidos apenas para as
entradas exatas que eles verificaram. Uma verificação de pré-commit é um
feedback útil; o caminho de deploy ainda é o responsável por sua decisão de
admissão.

### Aceitação da operação {#automated-testing}
Verifique caminhos de falha assim como os de sucesso: arquivos ausentes, YAML
malformado, campos de tarefa não suportados, confiança recusada e alvos
indisponíveis. Use fixtures descartáveis; testes de configuração não devem
fazer deploy em produção como efeito colateral.

### Resultado estruturado da CLI {#validation-reports}

#### Salve um relatório {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Campos do relatório {#report-format}

O resultado tem este formato:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

A CLI define um código de saída diferente de zero para erros relatados. Avisos
são separados de erros. Preserve o status de saída e os diagnósticos; nunca
infira sucesso a partir da existência do arquivo de saída. A limitação do
carregador da versão 0.13.0 acima também se aplica a este resultado JSON. Não há
relatório HTML integrado nem teste implícito de conectividade.

## Política de validação {#best-practices}

### Valide na fronteira de entrada {#1-validate-early-and-often}
Rejeite entradas inválidas antes de iniciar um efeito e, em seguida, leve os
valores validados até a operação em vez de reanalisar dados diferentes depois.

### Use um carregador estrito explícito {#2-use-strict-mode}
Na versão 0.13.0, use a verificação via biblioteca acima quando um arquivo
ignorado precisar ser tratado como falha rígida. Não há equivalente na CLI a
`config validate --strict`.

### Mantenha as verificações reproduzíveis {#3-automate-validation}
Fixe a toolchain e as dependências. Vincule resultados de aceitação
reutilizáveis às identidades reais da configuração e do artefato, não apenas a
um timestamp.

### Explique cada regra {#4-document-validation-rules}
Descreva a falha e a ação corretiva ao lado da tarefa ou API responsável. Não
declare dados arbitrários em `vars.validation` como uma política executável.

### Separe verificações estáticas e ao vivo {#5-progressive-validation}
Execute verificações estáticas durante a preparação. Verifique o estado mutável
do alvo próximo à operação que depende dele, sem repetir builds ou testes
inalterados.

## Solução de problemas {#troubleshooting}

### Localize a falha {#validation-failures}

Primeiro confirme a versão instalada, o arquivo selecionado e o perfil ativo.
Reduza uma falha à camada responsável: carregamento YAML, validação de
configuração, resolução de alvo e, por fim, execução da operação. Uma
pré-visualização não executa a operação e não pode comprovar seu resultado em
runtime. Mantenha segredos fora de anexos de diagnóstico.

### Corrija a entrada responsável {#common-solutions}
Corrija o documento, o alvo ou o parâmetro selecionado. Não repita uma mutação
para testar se um erro de configuração desapareceu e não silencie avisos de
carregamento.

## Aplique o resultado {#next-steps}
Prossiga apenas quando as entradas necessárias e as observações do alvo
estiverem estabelecidas. Mantenha uma decisão explícita de recuperação para
resultados de operação desconhecidos; uma validação bem-sucedida não pode
transformar um deploy não confirmado em uma falha conhecida.

## Veja Também {#see-also}

- [Origens e campos de configuração](../config-file.md)
- [Comandos de configuração da CLI](../../commands/built-in/config.md)
- [Tarefas e seus limites de execução](../tasks/overview.md)
- [Valores de ambiente](../variables/environment.md)
- [Solução de problemas de configuração](./troubleshooting.md)
