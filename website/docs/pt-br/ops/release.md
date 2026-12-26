---
title: "Releases de pacotes verificados"
description: "Declare uma política de release uma única vez. Prepare arquivos selados, confirme os bytes no registro e reconcilie o GitHub a partir da mesma tag Git."
slug: "/pt-br/docs/ops/release"
locale: "pt-br"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Releases de pacotes verificados {#verified-package-releases}

Um workspace possui um único comando de release. Suas entradas são a versão pretendida, um commit limpo e uma política. Um release concluído tem duas saídas verificadas de forma independente: o inventário de pacotes publicado e um release público no GitHub para a mesma tag. Uma tag enviada ao repositório por si só não comprova nenhum dos dois.

Para um novo projeto, [registre o comando do workspace](#use-the-library-in-another-workspace) primeiro. Execute-o a partir da raiz do repositório, junto ao lockfile do projeto.

## Fazer release do Xec {#release-xec}

Use o driver publicado e fixado a partir da raiz do workspace. A CLI descobre `.xec/commands/release.ts`. Mantenha o grafo de pacotes no pnpm e o build na tarefa existente do projeto. Git, npm, pnpm, tar e uma CLI do GitHub autenticada devem estar disponíveis. O próprio Xec também compila com Bun e Zig 0.15.2.

### Publicar no registro Omnitron {#private-registry}

Um projeto define seu destino na receita. O adaptador Omnitron usa leituras públicas e um publicador local para gravações aprovadas. O registro aceita todos os três escopos do projeto para leitura sem token. Use as [instruções de instalação](../introduction/installation.md#project-installation) para consumidores.

Para um release gerenciado estável, passe `--managed-registry` na etapa de publicação. Um controlador local fornece uma credencial de curta duração apenas para um upload aprovado. Mantenha o publicador fora da CI, do repositório e do build do pacote.

### Concluir um release no GitHub e no registro {#full-release}

Escolha uma versão não utilizada e revise o inventário e o plano. Estes comandos assumem que o projeto usa o registro Omnitron. Substitua VERSION pela versão exata, sem o v inicial.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

A preparação faz commit das atualizações de versão e changelog. Ela instala um snapshot congelado com scripts de instalação desabilitados, executa o build selecionado e verifica os arquivos compactados antes de criar a tag. Passe `--offline` para a preparação se a store do pnpm contiver todas as dependências. Revise o commit resultante e os digests antes de fazer push. O push envia a branch e a tag exata atomicamente. Aguarde a aprovação do workflow de push configurado nesse commit.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Um dry run reporta evidências locais. Ele não pode prever permissões remotas, o status da CI nem o estado de um registro. O envio verifica essas condições separadamente, envia pacotes ausentes, verifica os arquivos compactados e reconcilia o release no GitHub. O recibo final registra ambas as fontes, a versão, o commit, a contagem de pacotes e a URL.

Para o Xec, o GitHub Release estável mais recente também solicita uma implantação separada no Pages. Verifique o job **verify** na execução **Deploy Website** em `main` para confirmar que o site está no ar. Para tentar novamente ou atualizar a documentação, siga o [guia de implantação do site](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog e notas de release {#changelog-and-release-notes}

Faça commit das alterações sob o primeiro cabeçalho `## Unreleased` em cada `CHANGELOG.md` aplicável. Quando as versões mudam, a preparação move essas entradas para uma seção datada. Revise o resultado no commit de versão.

As notas do GitHub vêm do histórico do Git e do inventário de pacotes. Sem uma linha de base, elas cobrem todo o histórico de commits. Para um delta de release, passe `--notes-from` com o ID completo do commit do release publicado anterior ao enviar ou recuperar. Mantenha a mesma linha de base para novas tentativas. Um corpo diferente em um release já existente no GitHub interrompe a operação.

## Driver publicado e reutilização do produtor {#published-driver}

Mantenha o driver fixado de forma independente dos pacotes que estão sendo compilados. Retenha `.release-artifacts/VERSION/COMMIT` e seu journal até que a verificação seja concluída. A recuperação consome os arquivos compactados originais. Projetos que precisam de reutilização custosa do produtor entre tentativas de aceitação podem usar a opção de nível mais baixo `retainProducer` de `prepareReleaseArtifacts`. Ela exige um digest de todas as entradas externas e uma função de aceitação separada em um snapshot apenas de código-fonte.

## Falha e recuperação {#failure-and-recovery}

| Evidência | Ação |
| --- | --- |
| A preparação falhou antes do selamento | Corrija a causa, inspecione o commit de versão e repita a preparação. |
| Um candidato enviado falhou na CI obrigatória | Corrija a causa. Use uma nova versão para o código-fonte alterado e mantenha a tag antiga imutável. |
| Uma resposta de upload ou do GitHub foi perdida | Repita o comando de envio idêntico ou use `--resume` no lugar de `--ship`. Mantenha as flags de registro e o intervalo de notas. |
| Todos os pacotes já existem no registro, mas o GitHub está ausente | Use `--github-only --yes` com o lote selado original. Todo artefato do registro precisa ser verificado antes que o GitHub possa ser gravado. |

Use `--github-only` apenas quando todos os uploads já tiverem sido bem-sucedidos. Essa operação verifica a tag exata e todos os bytes do registro antes de reconciliar o GitHub. Ela pula a verificação do workflow de push e nunca solicita um publicador de registro. Omita `--managed-registry` mesmo para o registro Omnitron.

Para recuperação histórica, execute o driver instalado com `--workspace` apontando para o checkout limpo na tag que contém a evidência original do release.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Uma pré-visualização bem-sucedida ainda precisa dos arquivos selados, da tag remota exata e da leitura de confirmação no registro quando você confirmar.

### Um upload ainda está aguardando o registro {#an-upload-is-still-awaiting-the-registry}

Mantenha o journal. Compare a integridade e os bytes baixados do registro com o arquivo selado. Um timeout de rede deixa um resultado desconhecido. Reconcilie antes de tentar outra gravação. Nunca substitua uma versão existente com bytes diferentes.

Se um pacote submetido ainda estiver ausente após um timeout, `--resume` pode parar com `Upload outcome unknown`. Aguarde o registro expor o arquivo e tente novamente o mesmo comando. Um pacote ausente por si só não autoriza outro upload. Apenas uma recusa de autorização correspondente (`E401`, `ENEEDAUTH`, `E403` ou `EOTP`) permite uma nova tentativa. Se o journal contiver resultados conflitantes, retenha o journal e os arquivos originais para investigação. Nunca apague entradas para forçar uma nova tentativa.

### Retomar quando o GitHub rejeitar a chave SSH {#resume-when-github-rejects-the-ssh-key}

Verifique `git ls-remote --tags origin` e `gh auth status` separadamente. O transporte Git e o acesso à API do GitHub são independentes. Restaure a identidade aprovada e repita a etapa interrompida com as entradas originais.

## Usar a biblioteca em outro workspace {#use-the-library-in-another-workspace}

Suponha que um workspace pnpm publique `@example/catalog` no npm. Marque sua raiz como `private` se ela apenas gerenciar o workspace. Dê a cada pacote público uma versão e um script `build`. Mantenha as evidências geradas fora do Git adicionando `node_modules/`, `.release-artifacts/`, `.xec/cache/` e `.xec/.tmp/` ao `.gitignore`. Mantenha os arquivos aceitos e o journal disponíveis para novas tentativas.

[Configure a leitura de pacotes](../introduction/installation.md#project-installation) e fixe o driver na raiz do workspace.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Salve o seguinte código em `.xec/commands/release.ts`. Substitua juntos o escopo, o pacote obrigatório e o repositório do GitHub. Selecione um workflow que seja executado em pushes para a branch de release. Um workflow acionado apenas por tags ou pull requests não satisfaz essa verificação.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

O build padrão executa os workspaces públicos em ordem de dependência. Forneça `build` apenas para substituir esse build. Para verificar os arquivos reais empacotados antes do selamento, use um [verificador de arquivos tipado](../scripting/basics/typescript-setup.md#complete-typescript-example) como `verifyArtifact`.

O destino do release usa o npm como padrão, mesmo quando o pnpm instala dependências a partir de um espelho. Para um escopo Omnitron aprovado, defina `registry` como `https://registry.omnitron.dev/` e siga as etapas de [release gerenciado](#full-release). A publicação gerenciada requer uma versão estável e é executada fora da CI.

## Executar a receita pelo Xec {#run-the-recipe-through-xec}

Faça commit do comando, dos manifestos, do lockfile e das regras de ignore. Execute as verificações locais a seguir a partir de um checkout limpo. Substitua `1.2.0` pela versão proposta.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Verifique o inventário, o repositório, o registro e o workflow. A lista mostra todos os workspaces públicos. O plano também verifica o escopo e os pacotes obrigatórios. Confirme cada etapa separadamente. Para o destino npm do exemplo, use esses comandos com um publicador npm configurado e uma CLI do GitHub autenticada.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Escolher uma API pública {#public-release-api}

| Necessidade | API Pública |
| --- | --- |
| Registrar o workflow pnpm completo com ajuda e opções nativas | `workspaceRelease` de `@xec-sh/cli/release` |
| Inspecionar evidências locais do Git e de pacotes programaticamente | `planRelease(root, version)` de `@xec-sh/ops/release`. Verifique `blockers` no resultado. |
| Aceitar um arquivo compactado específico do projeto | `PrepareReleaseOptions['verifyArtifact']` de `@xec-sh/ops/release` |
| Integrar um produtor existente sob sua própria trava de release | `shipRelease` de `@xec-sh/ops/release` |

Para o último caso, forneça o inventário aceito, o commit exato, o repositório, as notas e a política de CI. O callback `publish` do chamador reconcilia uploads ausentes. O callback separado `verifyRegistry` deve verificar o lote inteiro e lançar um erro em qualquer divergência. A criação no GitHub só é executada após o sucesso dessa verificação.

### Inspecionar um arquivo compactado ou aceitar um lote {#accept-a-batch}

Essas APIs estão disponíveis no Xec 0.13.10. Atualize o driver fixado e a biblioteca Ops juntos antes de usá-las.

Use `verifyArtifact` quando a verificação pertencer a um único pacote. Seu `manifest` e `files` vêm da mesma passagem de validação que verificou os pontos de entrada empacotados. Por exemplo, `files.has('binding.gyp')` detecta uma entrada nativa implícita de instalação sem iniciar outro processo tar. Os caminhos são relativos à raiz do pacote e excluem diretórios. Um consumidor independente pode chamar `inspectPackedPackage(root, file, pkg, run)` para obter o mesmo par. Verifique o SHA-512 esperado com `verifyReleaseArtifact(artifact)` ao ler um arquivo selado anteriormente.

Use `verifyArtifacts({ workspace, artifacts, run, signal })` para uma verificação de integração que exija vários pacotes de um único build. Ela é executada uma única vez após todos os verificadores individuais terem êxito. Selecione os arquivos compactados pelo nome do pacote na lista imutável, execute o consumidor por meio de `run` e lance uma exceção em caso de falha. O Xec verifica novamente o inventário e a integridade de cada arquivo antes da retenção. Uma verificação cancelada ou com falha impede o selamento. Ao usar `retainProducer`, coloque a aceitação em seu callback `verify`. Esse callback recebe um novo snapshot do código-fonte e não pode ser combinado com nenhum dos verificadores de workspace.

### Verificar o progresso local e as evidências de CI {#release-evidence}

`publicationProgress(prepared, registry)` lê o journal local para um único destino. Ele retorna contagens para `total`, `confirmed` e `unattempted`, nomes para `waiting` e `uncertain`, e o nome do pacote e o código de recusa para cada entrada `rejected`. Ele nunca faz upload nem contata o registro. Use `verifyPublishedRelease` para uma leitura independente de confirmação do registro.

Quando um workflow puder ter êxito com jobs ignorados, forneça os nomes de exibição exatos dos jobs em `requiredCI.jobs`. O Xec verifica um resultado bem-sucedido por nome no push mais recente e confirma que a execução e a tentativa permanecem inalteradas antes da publicação. Para uma tentativa de workflow selecionada separadamente, chame `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` após verificar sua origem. Correspondências duplicadas, listas de jobs incompletas e workflows com mais de 100 jobs interrompem a verificação.

## Veja também {#see-also}

- [Módulos Ops](./index.md)
- [Primeira automação](../guides/automation/first-automation.md)
