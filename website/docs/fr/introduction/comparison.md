---
title: "Comparaison avec d'autres outils"
description: "Comment Xec se compare aux outils similaires et quand utiliser chacun d'eux"
slug: "/fr/docs/introduction/comparison"
locale: "fr"
canonicalId: "introduction/comparison"
canonicalSha256: "fc29a1a78b4c55e0"
---

# Comparaison avec d'autres outils {#comparison-with-other-tools}

Comprendre comment Xec se compare aux autres outils vous aide à choisir la solution adaptée à vos besoins.

## Matrice de comparaison rapide {#quick-comparison-matrix}

Choisissez par responsabilité plutôt qu'en comptant les cases cochées. Xec fournit une exécution typée et une orchestration ; il peut appeler un outil existant sans prendre en charge le modèle d'état de cet outil.

| Responsabilité | Rôle de Xec | Outil complémentaire |
| --- | --- | --- |
| Scripts et commandes de projet | Exécution TypeScript, cibles, CLI dynamique et invites Kit | Shell natif pour les petites commandes locales |
| Graphe de build de paquets et réutilisation d'artefacts | Coordonner les vérifications et invoquer la commande de build du dépôt | [Turbo](https://turborepo.com/docs/crafting-your-repository/caching) calcule l'empreinte des entrées et restaure les sorties mises en cache |
| Configuration d'hôtes | Exécuter des workflows opérationnels typés et une vérification explicite | [Ansible](https://docs.ansible.com/ansible/latest/getting_started/index.html) gère l'état désiré via des inventaires et des modules |
| Provisionnement d'infrastructure | Invoquer les étapes de planification/application et les vérifications propres à l'application | [Terraform](https://developer.hashicorp.com/terraform/intro) détient l'état des ressources et les plans de provisionnement |
| Conteneurs et pods | Fournir une exécution/des résultats cohérents, ainsi que des API de transfert et de redirection | Docker et Kubernetes conservent la responsabilité de l'état des conteneurs et du cluster |
| Cycle de vie applicatif | Exécuter les hooks de déploiement et inspecter leur résultat | Un superviseur de processus ou une plateforme gère les services de longue durée |

La matrice `Pipeline` de Xec déploie les paramètres sur l'exécuteur courant. Elle ne provisionne pas de systèmes d'exploitation et n'installe pas de versions de Node. Son champ `cache` est réservé ; utilisez le cache d'artefacts de l'outil de build. La mise en cache des résultats de commande est disponible séparément dans Core et nécessite une politique d'invalidation appropriée.

## Comparaisons détaillées {#detailed-comparisons}

## Xec vs scripts SSH/Shell {#xec-vs-sshshell-scripts}

### Scripts Shell traditionnels {#traditional-shell-scripts}
```bash
# Shell script
ssh user@server1 "cd /app && git pull && npm install"
ssh user@server2 "cd /app && git pull && npm install"
docker exec container1 "python manage.py migrate"
```

### Approche Xec {#xec-approach}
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

**Quand utiliser des scripts Shell :**
- Tâches simples et ponctuelles
- Systèmes sans Node.js
- Dépendances minimales requises

**Quand utiliser Xec :**
- Workflows complexes multi-environnements
- Besoin de gestion d'erreurs et de nouvelles tentatives
- Sûreté du typage et prise en charge par l'IDE souhaitées
- Pool de connexions nécessaire

## Xec vs Ansible {#xec-vs-ansible}

### Playbook Ansible {#ansible-playbook}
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

### Équivalent Xec {#xec-equivalent}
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

Ansible contrôle normalement les hôtes gérés depuis son nœud de contrôle ; il ne nécessite pas d'agent Ansible installé en permanence.

**Quand utiliser Ansible :**
- Gestion de configuration à grande échelle
- Opérations idempotentes requises
- Gestion d'inventaires complexes
- Équipe préférant une approche YAML/déclarative

**Quand utiliser Xec :**
- Automatisation centrée sur les développeurs
- Équipes TypeScript/JavaScript
- Workflows de déploiement plus simples
- Exécution plus rapide sans surcharge d'agent

## Xec vs Terraform {#xec-vs-terraform}

### Configuration Terraform {#terraform-configuration}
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

### Approche Xec {#xec-approach-1}
```typescript
// Xec script
await $.ssh('server')`
  cd /app
  git pull
  docker-compose up -d
`;
```

**Quand utiliser Terraform :**
- Provisionnement d'infrastructure
- Gestion des ressources cloud
- État d'infrastructure déclaratif
- Déploiements multi-cloud

**Quand utiliser Xec :**
- Déploiement et automatisation d'applications
- Workflows d'exécution de commandes
- Configuration post-provisionnement
- Automatisation impérative de tâches

## Xec vs CLI Docker/Kubernetes {#xec-vs-dockerkubernetes-cli}

### Commandes CLI traditionnelles {#traditional-cli-commands}
```bash
# Docker commands
docker exec app-container npm run migrate
docker logs -f app-container

# Kubernetes commands
kubectl exec -it app-pod -- npm run migrate
kubectl logs -f app-pod
```

### Approche unifiée Xec {#xec-unified-approach}
```typescript
// Xec - same API for both
await $.docker({ container: 'app-container' })`npm run migrate`;
await $.k8s('app-pod')`npm run migrate`;

// Fetch logs from both
const dockerLogs = await $.docker().container('app-container').logs();
const k8sLogs = await $.k8s().pod('app-pod').logs();
```

**Quand utiliser les CLI natives :**
- Commandes simples et ponctuelles
- Sessions de débogage interactives
- Gestion directe du cluster

**Quand utiliser Xec :**
- Opérations multi-conteneurs/pods
- Workflows automatisés
- Cohérence multi-environnements
- Traitement programmatique des journaux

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

**Quand utiliser zx/shelljs :**
- Automatisation uniquement locale
- Scripting shell simple en JS
- Configuration minimale requise

**Quand utiliser Xec :**
- Exécution multi-environnements nécessaire
- Intégration SSH/Docker/K8s requise
- Pool de connexions et fonctionnalités avancées
- Workflows de déploiement en entreprise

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

**Quand utiliser Fabric :**
- Équipes basées sur Python
- Infrastructure Fabric existante
- Automatisation spécifique à Python

**Quand utiliser Xec :**
- Équipes JavaScript/TypeScript
- Modèles async/await modernes
- Exigences de sûreté du typage
- Exécution multi-environnements

## Xec vs GitHub Actions / CI/CD {#xec-vs-github-actions--cicd}

### GitHub Actions {#github-actions}

Laissez le workflow sélectionner l'événement, l'agent d'exécution, les permissions et la matrice. Un job propre au fournisseur, tel que le téléversement d'un artefact, peut rester entièrement dans le workflow. Si plusieurs jobs répètent la même séquence de tests, déplacez cette séquence dans une [tâche de projet](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).

### Xec en CI/CD {#xec-in-cicd}

Après [l'installation verrouillée](../recipes/integration/github-actions.md#complete-cicd-workflow),
exécutez les mêmes vérifications que les développeurs utilisent localement.

```yaml
- name: Check the project
  run: pnpm exec xec run ci
```

Utilisez une [commande de projet](../guides/automation/workflow-design.md) lorsque l'opérateur doit choisir une entrée ou inspecter un rapport structuré. Conservez les validations et la liaison des identifiants de production dans un job protégé.

## Xec vs Make {#xec-vs-make}

### Makefile {#makefile}
```makefile
deploy:
	ssh server1 'cd /app && git pull && npm install'
	ssh server2 'cd /app && git pull && npm install'
	docker exec container 'npm run migrate'
```

### Tâche Xec {#xec-task}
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

**Quand utiliser Make :**
- Projets C/C++
- Orchestration simple de commandes
- Environnements POSIX uniquement

**Quand utiliser Xec :**
- Projets JavaScript/TypeScript
- Tâches complexes multi-environnements
- Besoin de logique de programmation
- Exécution asynchrone moderne

## Matrice de décision {#decision-matrix}

### Choisissez Xec lorsque vous avez besoin de : {#choose-xec-when-you-need}

✅ **Exécution multi-environnements** - Local, SSH, Docker, Kubernetes
✅ **TypeScript/JavaScript** - Prise en charge native du langage
✅ **Sûreté du typage** - IntelliSense complet et vérification des types
✅ **Pool de connexions** - Réutilisation efficace des connexions SSH
✅ **Modèles asynchrones modernes** - Promesses, async/await, streaming
✅ **API unifiée** - Même code pour tous les environnements
✅ **Expérience développeur** - Excellente prise en charge IDE et débogage

### Envisagez des alternatives lorsque : {#consider-alternatives-when}

❌ **Provisionnement d'infrastructure** - Utilisez Terraform/Pulumi
❌ **Gestion de configuration** - Utilisez Ansible/Puppet/Chef
❌ **Écosystème Python** - Utilisez Fabric/Invoke
❌ **Scripts locaux simples** - Utilisez des scripts shell ou zx
❌ **Kubernetes uniquement** - Utilisez Helm/Kustomize
❌ **CI/CD uniquement** - Utilisez les fonctionnalités CI/CD natives

## Parcours de migration {#migration-paths}

### Des scripts Shell vers Xec {#from-shell-scripts-to-xec}
```bash
# Before: shell script
ssh user@server "deploy.sh"

# After: Xec
await $.ssh('server')`deploy.sh`;
```

### D'Ansible vers Xec {#from-ansible-to-xec}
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

### De zx vers Xec {#from-zx-to-xec}
```javascript
// Before: zx (local only)
await $`deploy.sh`;

// After: Xec (anywhere) — target local, SSH, Docker or Kubernetes with the
// same chain, e.g. an SSH host:
await $.ssh('deploy@web-1')`deploy.sh`;
```

## Comparaison des performances {#performance-comparison}

Mesurez les outils avec la même commande, la même cible, la même politique de réutilisation des connexions et le même volume de sortie. Ce projet ne publie pas ici de banc d'essai reproductible comparant la mémoire ou la latence entre outils. Le pool de connexions peut réduire le coût d'établissement répété de connexions SSH ; il n'accélère pas les commandes arbitraires, et les outils de déploiement ont des sémantiques différentes.

## Résumé {#summary}

Xec occupe un créneau unique dans l'écosystème des outils d'automatisation :

- **Pour les développeurs** : syntaxe TypeScript/JavaScript naturelle
- **Pour le DevOps** : exécution unifiée multi-environnements
- **Pour les équipes** : sûreté du typage et maintenabilité
- **À l'échelle** : pool de connexions et parallélisme

Choisissez Xec lorsque vous avez besoin d'une approche moderne et sûre au niveau du typage pour l'exécution de commandes multi-environnements, combinant la souplesse de la programmation impérative et la commodité d'une configuration déclarative.

## Documentation connexe {#related-documentation}

- [Quand utiliser Xec](./when-to-use.md) - Cas d'usage détaillés
- [Guides de migration](../migration/from-shell-scripts.md) - Migrer depuis d'autres outils
- [Démarrage rapide](./quick-start.md) - Premiers pas avec Xec
- [Exemples](../recipes/index.md) - Exemples concrets
