---
title: "Instalação"
description: "Instale uma CLI reproduzível por projeto ou use as bibliotecas do Xec diretamente"
slug: "/pt-br/docs/introduction/installation"
locale: "pt-br"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Instalação {#installation}

Para um repositório compartilhado, instale a CLI como uma dependência de
desenvolvimento exata e faça commit do lockfile do gerenciador de pacotes.
Engenheiros, CI e agentes passarão então a usar a mesma versão publicada. Uma
instalação global é útil para uso pontual no terminal.

## Requisitos de sistema {#system-requirements}

- A **CLI requer Node.js 22.18.0 ou posterior**. Core e SSH requerem
  Node.js 20.19.0 ou posterior; os requisitos mínimos de outras bibliotecas estão em
  seus manifestos; importar uma biblioteca não reduz o requisito da CLI.
- Linux, macOS e Windows são alvos suportados. O fluxo principal atual de testes
  unitários executa em Linux e Windows; isso não afirma que todo alvo nativo seja
  testado em todos os sistemas operacionais em cada execução de CI.
- Use npm ou pnpm. Um checkout de contribuição usa a versão definida em `packageManager`.
- O SSH precisa de um servidor acessível, credenciais e uma política de chave de host.
  O pacote `@xec-sh/ssh` gerencia conexões sem um cliente OpenSSH do sistema.
- Operações com Docker precisam de um daemon Docker e da CLI do Docker acessíveis.
  Operações com Kubernetes precisam de `kubectl`, de um contexto e de permissões
  adequadas no cluster.

A CLI carrega TypeScript; executá-la não exige uma instalação global de `tsx` ou
`ts-node`. Execução não é verificação de tipos: execute a verificação de TypeScript
do seu projeto separadamente.

## Instalação no projeto {#project-installation}

Comece no diretório que contém `package.json`. Para um novo projeto, crie-o com
`npm init -y`. Escolha a configuração para o seu gerenciador de pacotes.

O registro Omnitron distribui `@xec-sh/*`, `@kysera/*` e `@omnitron-dev/*`
e atua como proxy para dependências públicas de terceiros. Você pode ler metadados
de pacotes e baixar arquivos sem conta nem token.

Se o seu projeto também usa pacotes privados, mantenha seus escopos atribuídos a um
registro autorizado antes de alterar o padrão.

Para npm, defina o registro padrão e os três escopos no `.npmrc` do projeto.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Para pnpm 12, mescle esta entrada em `pnpm-workspace.yaml` na raiz do projeto.
A entrada `"@"` seleciona o registro padrão para outras dependências.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Faça commit da configuração do projeto sem tokens junto com seu manifesto e
lockfile. Use os mesmos arquivos no CI.

Estes exemplos fixam a CLI no Xec 0.13.10. Selecione uma versão publicada
que atenda à política de dependências do seu projeto. Instale-a localmente com npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Ou use pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Use `npm ci` ou `pnpm install --frozen-lockfile` para reproduzir a instalação.

Depois de definir a [verificação de catálogo](../guides/automation/first-automation.md),
você pode manter um ponto de entrada `npm run check` existente. O executável local
já está no `PATH` dentro dos scripts do pacote.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Faça a tarefa chamar o executor de testes diretamente. Chamar `npm run check` dentro
dessa tarefa a iniciaria novamente. Se todos os chamadores já usam `xec run check`,
omita o alias. Use `pnpm exec xec inspect tasks` para descobrir tarefas configuradas
e `pnpm exec xec --help` para comandos integrados e de projeto.

Para [CI com pnpm travado](../recipes/integration/github-actions.md#xec-action-setup),
faça commit também de um `packageManager` exato como `"pnpm@12.31.0"` em
`package.json`. Revise a entrada correspondente do gerenciador de pacotes e os hashes
de arquivo de plataforma em `pnpm-lock.yaml` antes de usar esse commit em runners.

## Instalação de bibliotecas {#package-overview}

Use as mesmas [configurações de registro do projeto](#project-installation) para bibliotecas.
Instale apenas os pacotes que sua aplicação utiliza.

| Pacote | Responsabilidade |
| --- | --- |
| `@xec-sh/core` | Execução de comandos local, SSH, Docker e Kubernetes |
| `@xec-sh/ssh` | Conexões SSH, canais, SFTP e encaminhamento |
| `@xec-sh/linux-fs` | Publicação atômica sem substituição de arquivos e verificação de árvore Linux |
| `@xec-sh/ops` | Configuração, tarefas, pipelines, workflows e releases |
| `@xec-sh/loader` | Carregamento de scripts/módulos e utilitários de runtime |
| `@xec-sh/kit` | Prompts de terminal, progresso e formatação |
| `@xec-sh/testing` | Fixtures descartáveis e integração com Vitest |
| `@xec-sh/cli` | O executável `xec` e descoberta de comandos de projeto |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Para um projeto ESM (`"type": "module"` em `package.json`), crie `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

A biblioteca não injeta variáveis globais de script da CLI. Importe as APIs usadas
pela sua aplicação. Os helpers de teste exigem uma instalação compatível do Vitest;
consulte as dependências de pares declaradas daquele pacote antes de adicioná-lo.

## Instalação global {#global-installation-recommended}

Instalações globais do npm ignoram o `.npmrc` do projeto. Defina o registro para
este comando sem alterar o padrão de outros projetos.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Uma CLI instalada globalmente pode diferir da CLI fixada de um projeto. Use
`npm exec -- xec` ou `pnpm exec xec` dentro de um projeto quando a reprodutibilidade
for importante.

## Comportamento por plataforma {#platform-specific-setup}

A sintaxe do shell não é portável apenas porque a API de execução é compartilhada.
Por exemplo, o `cmd.exe` do Windows suporta `&&`, mas usa `%NAME%` em vez da
expansão POSIX `$NAME`. Utilitários POSIX não são instalados automaticamente no
Windows. Use APIs do Node.js para operações portáveis de arquivos ou selecione um
shell explicitamente quando sua presença fizer parte do contrato do seu ambiente.
Consulte [scripts portáveis](./portable-scripts.md).

## Instalação em contêiner {#docker-installation}

Use uma imagem Node que atenda ao requisito da CLI. Este exemplo pressupõe um
lockfile de projeto que já fixa `@xec-sh/cli`, um arquivo `inspect.ts` e um `.npmrc`
de projeto contendo apenas as configurações públicas de registro mostradas acima.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Mantenha perfis de usuário e credenciais fora do contexto de build. Se uma
dependência privada separada precisar de credenciais, monte um segredo BuildKit
dedicado para a etapa de instalação.

Um contêiner não obtém acesso ao daemon Docker nem ao cluster automaticamente.
Conceda essas capacidades somente quando o fluxo de trabalho exigir.

## Instalação para contribuição {#development-installation}

O checkout do Xec já inclui sua
[configuração de registro](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Você pode instalar e verificar o código-fonte localmente sem credenciais.
Publicar exige um [papel de publicador](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Instale o Bun para o Kit. Builds completos do workspace também exigem Zig 0.15.2
para compilar os helpers de Linux. O repositório de desenvolvimento fixa uma versão
publicada do Xec para seus próprios comandos `.xec` de projeto. Compilar pacotes
candidatos testa o produto em desenvolvimento; isso não é pré-requisito para a CLI
publicada gerenciar o repositório. Siga o
[guia de contribuição](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
atual do repositório para verificações focadas.

## Verificar e solucionar problemas {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Se uma instalação pública pedir credenciais ou contatar outro registro, inspecione
sobrescritas de escopo, variáveis de ambiente e URLs absolutas de arquivo no
lockfile. Uma sessão de usuário salva também pode enviar credenciais obsoletas.
Experimente um perfil de usuário limpo. O comando a seguir lista as versões
disponíveis sem instalar nada.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Se o pnpm bloquear uma nova versão por causa da data de publicação, aguarde até que
ela atenda à política de idade de lançamento do seu projeto. Mantenha as
verificações de integridade habilitadas.

Se a inicialização falhar, verifique a versão do Node, o executável resolvido e se
as dependências locais foram instaladas a partir do lockfile. Um módulo de projeto
ausente deve ser instalado nesse projeto; limpar todo o cache ou adicionar um
transpilador global não corrige sua declaração de dependência.

Se uma instalação global exigir privilégios elevados, prefira uma instalação por
projeto ou um gerenciador de versões do Node com um diretório de instalação
pertencente ao usuário.

## Atualização e desinstalação {#updating-xec}

Atualize de forma deliberada, revise o lockfile e execute as verificações afetadas
do projeto:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Substitua `0.13.10` pela versão que pretende adotar. Atualize apenas os pacotes que
seu projeto realmente utiliza. Para desinstalar, use `npm uninstall @xec-sh/cli` ou
`npm uninstall --global @xec-sh/cli`; mantenha a configuração do projeto e os dados
operacionais, a menos que pretenda removê-los de forma independente.

## Veja também {#see-also}

- [Início rápido](./quick-start.md): um primeiro fluxo de trabalho completo.
- [Ecossistema de pacotes](./ecosystem.md): fronteiras entre pacotes e pontos de entrada.
- [Solução de problemas de configuração](../configuration/advanced/troubleshooting.md).
