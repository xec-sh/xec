---
title: "Alvos Kubernetes"
description: "Configurando alvos de pods Kubernetes para execução em cluster"
slug: "/pt-br/docs/configuration/targets/kubernetes-targets"
locale: "pt-br"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Alvos Kubernetes {#kubernetes-targets}

Alvos Kubernetes executam comandos dentro de pods via `kubectl exec`. Declare-os em `targets.pods` no arquivo `.xec/config.yaml`; referencie-os como `pods.<name>`.

## Configuração básica {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

`kubectl` deve estar instalado e autenticado no cluster.

## Referência {#reference}

Campos que a CLI encaminha ao adaptador Kubernetes:

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

Um valor de `pod` que começa com `-l` é resolvido para o primeiro pod correspondente ao seletor de rótulos antes que a chamada exec seja executada:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Outras chaves sob uma entrada de pod (`selector`, `timeout`, `shell`, limites de buffer por alvo) são aceitas pelo parser, mas não são encaminhadas para a conexão.

## Nomeando um cluster explicitamente {#naming-a-cluster-explicitly}

Sem `context`, um alvo pertence a qualquer que seja o `kubectl config current-context` no momento — um alvo chamado `production` pode ser executado silenciosamente contra homologação. Alvos de produção devem nomear seu cluster:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Variáveis de ambiente {#environment-variables}

`env` é aplicado a cada comando executado no alvo:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Exemplos {#examples}

### Migração de banco de dados {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### Depurando um pod específico {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Solução de problemas {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

Falhas comuns:

- **Pod não encontrado** — o nome do pod está desatualizado (pods são substituídos a cada implantação) ou o seletor não corresponde a nada. Prefira seletores `-l` a nomes literais de pod.
- **Cluster incorreto** — nenhum `context` definido e `current-context` aponta para outro lugar.
- **Contêiner não encontrado** — o pod possui vários contêineres e `container:` não nomeia nenhum deles. Liste-os com `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Próximos passos {#next-steps}

- [Alvos SSH](./ssh-targets.md) - Configuração de hosts remotos
- [Alvos Docker](./docker-targets.md) - Configuração de contêineres

## Veja também {#see-also}

- [Execução Kubernetes](../../targets/kubernetes/overview.md) - O adaptador Kubernetes e a API de pods
- [Comando in](../../commands/built-in/in.md) - Executando comandos em pods
- [Comando forward](../../commands/built-in/forward.md) - Encaminhamento de portas
- [Comando logs](../../commands/built-in/logs.md) - Streaming de logs
