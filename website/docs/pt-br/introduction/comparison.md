---
title: "Comparação com Outras Ferramentas"
description: "Como o Xec se compara a ferramentas semelhantes e quando usar cada uma"
slug: "/pt-br/docs/introduction/comparison"
locale: "pt-br"
canonicalId: "introduction/comparison"
canonicalSha256: "fc29a1a78b4c55e0"
---

# Comparação com Outras Ferramentas {#comparison-with-other-tools}

Entender como o Xec se compara a outras ferramentas ajuda você a escolher a solução certa para suas necessidades.

## Matriz Rápida de Comparação {#quick-comparison-matrix}

Escolha por responsabilidade em vez de contar caixas de seleção. O Xec oferece execução tipada e orquestração; ele pode invocar uma ferramenta existente sem assumir a posse do modelo de estado dessa ferramenta.

| Responsabilidade | Papel do Xec | Ferramenta complementar |
| --- | --- | --- |
| Scripts e comandos de projeto | Execução em TypeScript, targets, CLI dinâmica e prompts do Kit | Shell nativo para pequenos comandos locais |
| Grafo de build de pacotes e reuso de artefatos | Coordenar verificações e invocar o comando de build do repositório | [Turbo](https://turborepo.com/docs/crafting-your-repository/caching) gera fingerprints de entradas e restaura saídas de tarefas em cache |
| Configuração de hosts | Executar fluxos operacionais tipados e verificação explícita | [Ansible](https://docs.ansible.com/ansible/latest/getting_started/index.html) gerencia o estado desejado por meio de inventários e módulos |
| Provisionamento de infraestrutura | Invocar etapas de planejar/aplicar e verificações específicas da aplicação | [Terraform](https://developer.hashicorp.com/terraform/intro) detém o estado dos recursos e os planos de provisionamento |
| Contêineres e pods | Fornecer APIs consistentes de execução/resultados, transferência e encaminhamento | Docker e Kubernetes continuam detendo o estado dos contêineres/clusters |
| Ciclo de vida da aplicação | Executar hooks de deploy e inspecionar seu resultado | Um supervisor de processos ou plataforma detém os serviços de longa duração |

A matriz de `Pipeline` do Xec expande parâmetros no executor atual. Ela não provisiona sistemas operacionais nem instala versões do Node. Seu campo `cache` é reservado; use o cache de artefatos da ferramenta de build. O cache de resultados de comandos está disponível separadamente no Core e exige uma política de invalidação adequada.

## Comparações Detalhadas {#detailed-comparisons}

## Xec vs SSH/Scripts Shell {#xec-vs-sshshell-scripts}

### Scripts Shell Tradicionais {#traditional-shell-scripts}
```bash
# Shell script
ssh user@server1 "cd /app && git pull && npm install"
ssh user@server2 "cd /app && git pull && npm install"
docker exec container1 "python manage.py migrate"
```

### Abordagem com Xec {#xec-approach}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const servers = ['server1', 'server2'];
await parallel(servers.map(s => $.ssh(s)`
  cd /app
  git pull
  npm install
`));
await $.docker({ container: 'container1' })`python manage.py migrate`;
```

**Quando usar Scripts Shell:**
- Tarefas simples e pontuais
- Sistemas sem Node.js
- Dependências mínimas exigidas

**Quando usar Xec:**
- Fluxos de trabalho complexos em múltiplos ambientes
- Necessidade de tratamento de erros e retentativas
- Segurança de tipos e suporte de IDE desejados
- Pool de conexões necessário

## Xec vs Ansible {#xec-vs-ansible}

### Playbook do Ansible {#ansible-playbook}
```yaml
# ansible-playbook.yml
- hosts: webservers
  tasks:
    - name: Update code
      git:
        repo: https://github.com/example/app
        dest: /app
    - name: Install dependencies
      npm:
        path: /app
```

### Equivalente no Xec {#xec-equivalent}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const webservers = ['deploy@web-1', 'deploy@web-2'];
await parallel(webservers.map(host => $.ssh(host)`
  cd /app
  git pull
  npm install
`));
```

O Ansible normalmente controla os hosts gerenciados a partir do seu nó de controle; ele não exige um agente do Ansible instalado permanentemente.

**Quando usar Ansible:**
- Gerenciamento de configuração em larga escala
- Operações idempotentes necessárias
- Gerenciamento complexo de inventários
- Equipe prefere abordagem YAML/declarativa

**Quando usar Xec:**
- Automação centrada no desenvolvedor
- Equipes de TypeScript/JavaScript
- Fluxos de deploy mais simples
- Execução mais rápida sem sobrecarga de agente

## Xec vs Terraform {#xec-vs-terraform}

### Configuração do Terraform {#terraform-configuration}
```hcl
# main.tf
resource "null_resource" "deploy" {
  provisioner "remote-exec" {
    inline = [
      "cd /app",
      "git pull",
      "docker-compose up -d"
    ]
  }
}
```

### Abordagem com Xec {#xec-approach-1}
```typescript
// Xec script
await $.ssh('server')`
  cd /app
  git pull
  docker-compose up -d
`;
```

**Quando usar Terraform:**
- Provisionamento de infraestrutura
- Gerenciamento de recursos em nuvem
- Estado declarativo de infraestrutura
- Deploys multinuvem

**Quando usar Xec:**
- Deploy e automação de aplicações
- Fluxos de trabalho de execução de comandos
- Configuração pós-provisionamento
- Automação imperativa de tarefas

## Xec vs CLI do Docker/Kubernetes {#xec-vs-dockerkubernetes-cli}

### Comandos de CLI Tradicionais {#traditional-cli-commands}
```bash
# Docker commands
docker exec app-container npm run migrate
docker logs -f app-container

# Kubernetes commands
kubectl exec -it app-pod -- npm run migrate
kubectl logs -f app-pod
```

### Abordagem Unificada do Xec {#xec-unified-approach}
```typescript
// Xec - same API for both
await $.docker({ container: 'app-container' })`npm run migrate`;
await $.k8s('app-pod')`npm run migrate`;

// Fetch logs from both
const dockerLogs = await $.docker().container('app-container').logs();
const k8sLogs = await $.k8s().pod('app-pod').logs();
```

**Quando usar CLIs nativas:**
- Comandos simples e pontuais
- Sessões interativas de depuração
- Gerenciamento direto de clusters

**Quando usar Xec:**
- Operações em múltiplos contêineres/pods
- Fluxos de trabalho automatizados
- Consistência entre ambientes
- Processamento programático de logs

## Xec vs zx/shelljs {#xec-vs-zxshelljs}

### Script zx {#zx-script}

<!-- doc-check: skip — comparison uses zx, which is not an Xec workspace dependency -->
```javascript
// zx script
import 'zx/globals';

await $`npm install`;
await $`npm run build`;
// No built-in remote execution
```

### Script Xec {#xec-script}
```typescript
// Xec script
import { $ } from '@xec-sh/core';

await $`npm install`;
await $`npm run build`;
// Plus remote execution
await $.ssh('server')`npm run deploy`;
await $.docker({ container: 'container' })`npm run migrate`;
```

**Quando usar zx/shelljs:**
- Automação apenas local
- Scripting simples de shell em JS
- Configuração mínima necessária

**Quando usar Xec:**
- Execução em múltiplos ambientes necessária
- Integração com SSH/Docker/K8s necessária
- Pool de conexões e recursos avançados
- Fluxos de deploy corporativos

## Xec vs Fabric (Python) {#xec-vs-fabric-python}

### Script Fabric {#fabric-script}
```python
# fabfile.py
from fabric import Connection

def deploy(c):
    c.run('cd /app && git pull')
    c.run('npm install')
    c.run('pm2 restart app')

# Run with: fab -H server1,server2 deploy
```

### Script Xec {#xec-script-1}
```typescript
// deploy.ts
import { $, parallel } from '@xec-sh/core';

async function deploy(servers: string[]) {
  await parallel(servers.map(host => $.ssh(host)`
    cd /app
    git pull
    npm install
    pm2 restart app
  `));
}

// Run with: xec deploy.ts
```

**Quando usar Fabric:**
- Equipes baseadas em Python
- Infraestrutura existente em Fabric
- Automação específica de Python

**Quando usar Xec:**
- Equipes de JavaScript/TypeScript
- Padrões modernos de async/await
- Requisitos de segurança de tipos
- Execução entre múltiplos ambientes

## Xec vs GitHub Actions / CI/CD {#xec-vs-github-actions--cicd}

### GitHub Actions {#github-actions}

Deixe o workflow selecionar o evento, o runner, as permissões e a matriz. Um
job específico do provedor, como o upload de um artefato, pode permanecer inteiramente no
workflow. Se vários jobs repetirem a mesma sequência de testes, mova essa
sequência para uma [tarefa do projeto](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).

### Xec em CI/CD {#xec-in-cicd}

Após a [instalação travada](../recipes/integration/github-actions.md#complete-cicd-workflow),
execute as mesmas verificações que os desenvolvedores usam localmente.

```yaml
- name: Check the project
  run: pnpm exec xec run ci
```

Use um [comando do projeto](../guides/automation/workflow-design.md) quando o
operador precisar escolher uma entrada ou inspecionar um relatório estruturado. Mantenha a aprovação
e a vinculação de credenciais de produção em um job protegido.

## Xec vs Make {#xec-vs-make}

### Makefile {#makefile}
```makefile
deploy:
	ssh server1 'cd /app && git pull && npm install'
	ssh server2 'cd /app && git pull && npm install'
	docker exec container 'npm run migrate'
```

### Tarefa Xec {#xec-task}
```yaml
# .xec/config.yaml
tasks:
  deploy:
    targets: [server1, server2]
    steps:
      - command: cd /app && git pull && npm install
      - target: container
        command: npm run migrate
```

**Quando usar Make:**
- Projetos C/C++
- Orquestração simples de comandos
- Ambientes apenas POSIX

**Quando usar Xec:**
- Projetos JavaScript/TypeScript
- Tarefas complexas em múltiplos ambientes
- Necessidade de lógica de programação
- Execução assíncrona moderna

## Matriz de Decisão {#decision-matrix}

### Escolha o Xec quando você precisar de: {#choose-xec-when-you-need}

✅ **Execução em múltiplos ambientes** - Local, SSH, Docker, Kubernetes
✅ **TypeScript/JavaScript** - Suporte nativo à linguagem
✅ **Segurança de tipos** - IntelliSense completo e verificação de tipos
✅ **Pool de conexões** - Reuso eficiente de conexões SSH
✅ **Padrões assíncronos modernos** - Promises, async/await, streaming
✅ **API unificada** - Mesmo código para todos os ambientes
✅ **Experiência de desenvolvimento** - Ótimo suporte de IDE e depuração

### Considere alternativas quando: {#consider-alternatives-when}

❌ **Provisionamento de infraestrutura** - Use Terraform/Pulumi
❌ **Gerenciamento de configuração** - Use Ansible/Puppet/Chef
❌ **Ecossistema Python** - Use Fabric/Invoke
❌ **Scripts locais simples** - Use scripts shell ou zx
❌ **Apenas Kubernetes** - Use Helm/Kustomize
❌ **Apenas CI/CD** - Use recursos nativos de CI/CD

## Caminhos de Migração {#migration-paths}

### De Scripts Shell para Xec {#from-shell-scripts-to-xec}
```bash
# Before: shell script
ssh user@server "deploy.sh"

# After: Xec
await $.ssh('server')`deploy.sh`;
```

### De Ansible para Xec {#from-ansible-to-xec}
```yaml
# Before: Ansible
- command: deploy.sh
  delegate_to: "{{ item }}"
  with_items: "{{ servers }}"
```
```typescript
// After: Xec
import { $, parallel } from '@xec-sh/core';

const servers = ['deploy@web-1', 'deploy@web-2'];
await parallel(servers.map(host => $.ssh(host)`deploy.sh`));
```

### De zx para Xec {#from-zx-to-xec}
```javascript
// Before: zx (local only)
await $`deploy.sh`;

// After: Xec (anywhere) — target local, SSH, Docker or Kubernetes with the
// same chain, e.g. an SSH host:
await $.ssh('deploy@web-1')`deploy.sh`;
```

## Comparação de Performance {#performance-comparison}

Meça as ferramentas comparando o mesmo comando, target, política de reuso de conexão e volume
de saída. Este projeto não publica aqui um benchmark reproduzível de memória ou latência
entre ferramentas. O pool de conexões pode reduzir o custo de configuração repetida de SSH; ele não
torna comandos arbitrários mais rápidos, e ferramentas de deploy têm semânticas diferentes.

## Resumo {#summary}

O Xec preenche um nicho único no ecossistema de ferramentas de automação:

- **Para Desenvolvedores**: Sintaxe natural de TypeScript/JavaScript
- **Para DevOps**: Execução unificada em múltiplos ambientes
- **Para Equipes**: Segurança de tipos e manutenibilidade
- **Para Escala**: Pool de conexões e paralelismo

Escolha o Xec quando precisar de uma abordagem moderna e com segurança de tipos para execução de comandos em múltiplos ambientes, com a flexibilidade da programação imperativa e a conveniência da configuração declarativa.

## Documentação Relacionada {#related-documentation}

- [Quando Usar o Xec](./when-to-use.md) - Casos de uso detalhados
- [Guias de Migração](../migration/from-shell-scripts.md) - Migrando de outras ferramentas
- [Início Rápido](./quick-start.md) - Primeiros passos com o Xec
- [Exemplos](../recipes/index.md) - Exemplos do mundo real
