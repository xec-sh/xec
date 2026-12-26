---
title: "Livro de Receitas do Xec"
description: "Receitas práticas e exemplos do mundo real para casos de uso comuns do Xec"
slug: "/pt-br/docs/recipes"
locale: "pt-br"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Livro de Receitas do Xec {#xec-recipes-cookbook}

Bem-vindo ao Livro de Receitas do Xec — uma coleção de receitas adaptáveis para tarefas comuns de automação usando o sistema universal de execução de comandos do Xec.

## 📚 Categorias de Receitas {#-recipe-categories}

### 🚀 [Implantação](deployment/node-app-deploy.md) {#-deployment}
Estratégias de implantação e verificações explícitas de aceitação

- **[Implantação de Aplicação Node.js](deployment/node-app-deploy.md)** - Implante aplicações Node.js com uma transição revisada
- **[Implantação de Site Estático](deployment/static-site-deploy.md)** - Implante para CDNs, S3, Nginx e mais
- **[Implantação de Contêineres Docker](deployment/docker-deploy.md)** - Orquestração e gerenciamento de contêineres
- **[Implantação no Kubernetes](deployment/k8s-deploy.md)** - Implante em clusters Kubernetes com Helm

### 🔧 [Manutenção](maintenance/backup-restore.md) {#-maintenance}
Manutenção de sistemas e excelência operacional

- **[Agregação de Logs](maintenance/log-aggregation.md)** - Inspecione fontes e verifique a entrega centralizada
- **[Backup e Restauração](maintenance/backup-restore.md)** - Estratégias abrangentes de backup
- **[Verificações de Saúde](maintenance/health-checks.md)** - Monitoramento de serviços e alertas
- **[Renovação de Certificados](maintenance/certificate-renewal.md)** - Gerenciamento de certificados SSL/TLS

### 💻 [Desenvolvimento](development/database-setup.md) {#-development}
Fluxos de trabalho de desenvolvimento e configuração de ambiente

- **[Configuração de Banco de Dados](development/database-setup.md)** - Configuração de banco de dados local
- **[Simulação de API](development/api-mocking.md)** - Servidores simulados (*mock*) para desenvolvimento
- **[Geração de Dados de Teste](development/test-data.md)** - Gere fixtures determinísticas de teste
- **[Fluxos de Hot Reload](development/hot-reload.md)** - Desenvolvimento ao vivo com hot reload

### 🔌 [Integração](integration/github-actions.md) {#-integration}
Integrações com serviços e ferramentas de terceiros

- **[GitHub Actions](integration/github-actions.md)** - CI/CD com GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Pipelines de CI/CD no GitLab
- **[Jenkins](integration/jenkins.md)** - Automação com Jenkins
- **[Serviços AWS](integration/aws-integration.md)** - Integração com serviços da AWS

## 🎯 Como usar este livro de receitas {#-how-to-use-this-cookbook}

### Estrutura das receitas {#recipe-structure}

Cada receita segue uma estrutura consistente:

1. **Problema** - O desafio sendo abordado
2. **Solução** - Como o Xec resolve o problema
3. **Exemplo Rápido** - Exemplo mínimo funcional
4. **Receita Completa** - Implementação completa com todos os detalhes
5. **Exemplos de Uso** - Padrões comuns de utilização
6. **Boas Práticas** - Abordagens recomendadas
7. **Solução de Problemas** - Problemas comuns e soluções
8. **Tópicos Relacionados** - Links para receitas relacionadas

### Verificação de código {#code-verification}

Exemplos em JavaScript e TypeScript são verificados em relação aos tipos públicos do Xec. Comandos que usam serviços remotos, bancos de dados ou provedores de nuvem também exigem as ferramentas nomeadas, credenciais e scripts pertencentes à aplicação. A verificação de tipos não estabelece garantia de implantação ou restauração em produção: execute as verificações de aceitação de cada receita no ambiente pretendido.

### Primeiros passos {#getting-started}

1. **Escolha uma receita** que corresponda ao seu caso de uso
2. **Copie a configuração** para o seu `.xec/config.yaml`
3. **Adapte os scripts** às suas necessidades específicas
4. **Execute os comandos** conforme mostrado nos exemplos de uso

## 🔍 Encontrando a receita certa {#-finding-the-right-recipe}

### Por caso de uso {#by-use-case}

**Implantação de Aplicações:**
- Aplicações web → [Implantação de Node.js](deployment/node-app-deploy.md)
- Sites estáticos → [Implantação de Site Estático](deployment/static-site-deploy.md)
- Apps em contêineres → [Implantação com Docker](deployment/docker-deploy.md)
- Microsserviços → [Implantação no Kubernetes](deployment/k8s-deploy.md)

**Gerenciamento de Infraestrutura:**
- Gerenciamento de logs → [Agregação de Logs](maintenance/log-aggregation.md)
- Proteção de dados → [Backup e Restauração](maintenance/backup-restore.md)
- Monitoramento → [Verificações de Saúde](maintenance/health-checks.md)
- Certificados SSL → [Renovação de Certificados](maintenance/certificate-renewal.md)

**Fluxos de Trabalho de Desenvolvimento:**
- Desenvolvimento local → [Hot Reload](development/hot-reload.md)
- Configuração de banco de dados → [Configuração de Banco de Dados](development/database-setup.md)
- Desenvolvimento de APIs → [Simulação de API](development/api-mocking.md)
- Testes → [Geração de Dados de Teste](development/test-data.md)

**Automação de CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Integração com Jenkins](integration/jenkins.md)
- AWS → [Integração com AWS](integration/aws-integration.md)

### Por tecnologia {#by-technology}

**Tecnologias de Contêineres:**
- Docker → [Implantação com Docker](deployment/docker-deploy.md)
- Kubernetes → [Implantação no Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Veja as receitas de Implantação com Docker

**Plataformas de Nuvem:**
- AWS → [Integração com AWS](integration/aws-integration.md), [Implantação de Site Estático](deployment/static-site-deploy.md)
- Google Cloud → Veja as receitas de Kubernetes e Docker
- Azure → Adaptável a partir dos padrões da AWS

**Bancos de Dados:**
- PostgreSQL → [Backup e Restauração](maintenance/backup-restore.md)
- MySQL → [Configuração de Banco de Dados](development/database-setup.md)
- MongoDB → [Configuração de Banco de Dados](development/database-setup.md)
- Redis → [Configuração de Banco de Dados](development/database-setup.md)

## 💡 Padrões comuns {#-common-patterns}

### Execução paralela {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Tratamento de erros {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Acompanhamento de progresso {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Reuso de conexões {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Contribuindo com receitas {#-contributing-recipes}

Contribuições são bem-vindas! Para adicionar uma nova receita:

1. **Siga a estrutura** - Use receitas existentes como modelo
2. **Teste seu código** - Garanta que todos os exemplos funcionem
3. **Documente minuciosamente** - Inclua todos os detalhes necessários
4. **Referencie implementações** - Aponte para os arquivos reais do código-fonte do Xec
5. **Envie um PR** - Inclua uma descrição do caso de uso

## 🔗 Links rápidos {#-quick-links}

- [Documentação do Core do Xec](../core/execution-engine/overview.md)
- [Referência de Comandos](../commands/overview.md)
- [Guia de Configuração](../configuration/overview.md)
- [Conceitos Principais](../introduction/core-concepts.md)

## 📊 Estatísticas das receitas {#-recipe-statistics}

O livro de receitas agrupa as receitas em implantação, manutenção, desenvolvimento e integração. Os exemplos usam APIs compartilhadas de execução, configuração e ciclo de vida do Xec; schemas específicos da aplicação e políticas de serviço permanecem como entradas explícitas.

## 🚦 Maturidade das receitas {#-recipe-maturity}

Escolha critérios de aceitação para o destino real: uma saída de processo bem-sucedida, um contêiner saudável, um endpoint HTTP alcançável e dados de aplicação validados são garantias distintas. Adapte e teste a receita escolhida antes de habilitar alterações automatizadas em produção. Preserve um caminho de recuperação adequado aos dados e ao serviço sendo alterados.

## 🎓 Trilha de aprendizado {#-learning-path}

### Iniciante {#beginner}
1. Comece com [Hot Reload](development/hot-reload.md) para desenvolvimento local
2. Aprenda [Implantação de Site Estático](deployment/static-site-deploy.md)
3. Explore a integração com [GitHub Actions](integration/github-actions.md)

### Intermediário {#intermediate}
1. Domine a [Implantação de Node.js](deployment/node-app-deploy.md)
2. Implemente a [Agregação de Logs](maintenance/log-aggregation.md)
3. Configure [Backup e Restauração](maintenance/backup-restore.md)

### Avançado {#advanced}
1. Implante com [Docker](deployment/docker-deploy.md)
2. Orquestre com [Kubernetes](deployment/k8s-deploy.md)
3. Construa pipelines completos de CI/CD

## 🆘 Obtendo ajuda {#-getting-help}

- **Documentação**: Consulte a documentação detalhada de cada receita
- **Exemplos**: Observe os exemplos completos em cada receita
- **Solução de Problemas**: Cada receita inclui uma seção de solução de problemas
- **Suporte**: Abra uma issue para problemas específicos de uma receita

---

*Este livro de receitas é atualizado continuamente com novas receitas e melhorias. Todas as receitas são testadas em relação à implementação atual do Xec e seguem o requisito de precisão cirúrgica para exatidão da documentação.*
