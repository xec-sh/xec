---
sidebar_position: 1
title: "Aperçu des cibles"
description: "Une API d'exécution unique pour les shells locaux, les hôtes SSH, les conteneurs Docker et les pods Kubernetes"
slug: "/fr/docs/targets/overview"
locale: "fr"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Aperçu des cibles {#targets-overview}

Une cible est l'endroit où une commande s'exécute. Xec en fournit quatre : la machine locale, les hôtes SSH, les conteneurs Docker et les pods Kubernetes. Toutes quatre reposent sur la même API de gabarits littéraux (template literals), si bien que le code qui exécute une commande ne change pas lorsque l'endroit où elle s'exécute change.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Chaque cible est implémentée sous forme d'adaptateur dans `@xec-sh/core`. Les adaptateurs sont chargés de manière paresseuse — un script qui ne touche jamais à Kubernetes ne paie jamais le coût de l'adaptateur Kubernetes.

## Les quatre cibles {#the-four-targets}

### [Local](./local/overview.md) {#local}

La cible par défaut. Les commandes s'exécutent sur la machine exécutant le script via l'API partagée `node:child_process` sous Node, Bun et Deno — aucune configuration requise. La section couvre la [sélection du shell](./local/shell-config.md) et le [dépannage](./local/troubleshooting.md) de l'exécution locale.

### [SSH](./ssh/overview.md) {#ssh}

Les commandes s'exécutent sur des hôtes distants via des connexions regroupées en pool gérées par `@xec-sh/ssh`. La section couvre la [configuration de connexion](./ssh/connection-config.md), l'[authentification](./ssh/authentication.md), [sudo et la sécurité](./ssh/sudo-security.md), le [tunneling](./ssh/tunneling.md) et les [opérations par lots](./ssh/batch-operations.md) sur de nombreux hôtes.

### [Docker](./docker/overview.md) {#docker}

Les commandes s'exécutent à l'intérieur de conteneurs en appelant votre CLI `docker` locale — soit avec `exec` dans un conteneur en cours d'exécution, soit avec un `run` éphémère à partir d'une image. La section couvre l'[API de cycle de vie des conteneurs](./docker/container-lifecycle.md), l'[intégration Compose](./docker/compose-integration.md), les [volumes](./docker/volume-management.md) et le [réseau](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Les commandes s'exécutent à l'intérieur de pods via `kubectl exec`, avec ciblage par espace de noms, conteneur et contexte kubeconfig. La section couvre l'[exécution dans les pods](./kubernetes/pod-execution.md), les [pods multi-conteneurs](./kubernetes/multi-container.md), la [redirection de ports](./kubernetes/port-forwarding.md), le [streaming de journaux](./kubernetes/log-streaming.md) et les [opérations sur les fichiers](./kubernetes/file-operations.md).

## Ce qui reste identique entre les cibles {#what-stays-the-same-across-targets}

Chaque cible retourne le même `ExecutionResult` — `stdout`, `stderr`, `exitCode` et `ok` — et lève une erreur de la même manière en cas d'échec, sauf si vous vous y opposez :

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Chaque contexte cible accepte la même configuration chaînable avant l'exécution de la commande :

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Les valeurs interpolées dans le gabarit sont échappées pour le shell de la cible sur chaque adaptateur. `$.transfer.copy` déplace des fichiers entre les cibles locales, SSH et Docker (Kubernetes dispose de ses propres [opérations sur les fichiers](./kubernetes/file-operations.md) basées sur `kubectl cp`). Comme l'interface est uniforme, une fonction qui reçoit un moteur s'exécute sans modification sur n'importe laquelle des quatre — [Travailler entre environnements](../guides/infrastructure/multi-environment.md) s'appuie précisément sur cela pour couvrir les déploiements multi-hôtes, les nouvelles tentatives et les pipelines inter-cibles.

## Les cibles dans la CLI {#targets-in-the-cli}

Les scripts choisissent une cible dans le code, comme ci-dessus. La CLI en choisit une depuis `.xec/config.yaml`, où les cibles nommées contiennent les détails de connexion :

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[Configuration des cibles](../configuration/targets/overview.md) documente le schéma YAML complet pour chaque type de cible.
