---
title: "Implantação de Site Estático"
description: "Publique um site estático preparado e verifique sua origem real de atendimento"
slug: "/pt-br/docs/recipes/deployment/static-site-deploy"
locale: "pt-br"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Implantação de Site Estático {#static-site-deployment}

## Problema {#problem}

Publicar um artefato estático conhecido sem perder a versão anterior nem confundir o sucesso do upload com o atendimento do novo conteúdo.

## Solução {#solution}

Compile uma única vez, retenha a saída e a identidade da release e, em seguida, use o caminho de implantação do provedor de hospedagem. O Xec orquestra esse caminho e verifica seu resultado. A invalidação de cache e a ativação da origem são operações separadas.

## Exemplo Rápido {#quick-example}

Este exemplo prepara um build pronto em um prefixo imutável do S3. Ele deliberadamente não exclui o site atual nem altera sua origem:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` é a verificação do projeto de que `dist/` pertence àquele commit. Configure as credenciais da AWS fora do script.

## Receitas Completas de Implantação {#complete-deployment-recipes}

### Configuração {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Mantenha o build e o upload distintos para que retentativas não recompilem silenciosamente um artefato diferente.

### Script de Implantação Multiplataforma {#multi-platform-deployment-script}

Use um ponto de entrada revisado do provedor em vez de inventar uma implementação universal de troca de origem. Esses scripts do projeto implementam os contratos de implantação e recuperação do host especificado:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Para o S3, o projeto controla o prefixo do bucket e a origem da CDN. Para o Nginx, controla o diretório imutável e o seletor de atendimento. `site:verify` deve buscar a origem pública e comparar o marcador de release esperado. Retenha o seletor e o artefato anteriores; o rollback de código não reverte dados externos.

### Implantação em CDN com Otimização {#cdn-deployment-with-optimization}

Após a troca de origem ser concluída com sucesso, invalide apenas os caminhos exigidos pela política de cache escolhida e aguarde essa invalidação:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

O [AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) confirma a conclusão da invalidação, não a correção da aplicação. Busque e verifique a release pública em seguida.

## Gerenciamento de Certificados SSL {#ssl-certificate-management}

Use o ciclo de vida de certificados do provedor de hospedagem ou a [receita de renovação de certificados](../maintenance/certificate-renewal.md) para um host gerenciado explicitamente. Não gere uma configuração do Nginx que desabilite silenciosamente a validação de certificado ou substitua o listener de outro site.

## Otimização de Desempenho {#performance-optimization}

Deixe o bundler do site gerenciar a compressão, os hashes de conteúdo e os source maps. Envie ativos imutáveis com sua política de cache revisada e mantenha HTML/metadados de release revalidáveis. Não renomeie nem aplique gzip em arquivos após gerar referências, a menos que a ferramenta de build também atualize essas referências.

## Exemplos de Uso {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Use um commit preparado real e implemente os hooks nomeados do provedor antes da ativação.

## Melhores Práticas {#best-practices}

Verifique caminhos relativos de ativos, redirecionamentos, âncoras de fragmento e a URL base de produção. Retenha um artefato aceito anteriormente. Verifique tanto o HTML quanto ativos representativos através da origem pública real, incluindo os cabeçalhos de cache.

## Solução de Problemas {#troubleshooting}

### Problemas de Cache {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Inspecione a seleção de origem antes de invalidar os caches novamente.

### Erros de CORS {#cors-errors}

Configure apenas as origens, os métodos e os cabeçalhos de que a aplicação precisa. CORS é uma política do navegador; ela não autentica o acesso a um bucket privado nem substitui uma verificação de autorização de arquivo.

## Tópicos Relacionados {#related-topics}

- [Implantação com Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Renovação de Certificados](../maintenance/certificate-renewal.md)
