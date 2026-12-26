---
title: "Cele Kubernetes"
description: "Konfigurowanie celów podów Kubernetes do wykonywania poleceń w klastrze"
slug: "/pl/docs/configuration/targets/kubernetes-targets"
locale: "pl"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Cele Kubernetes {#kubernetes-targets}

Cele Kubernetes uruchamiają polecenia wewnątrz podów za pomocą `kubectl exec`. Zadeklaruj je w sekcji `targets.pods` w `.xec/config.yaml`; odwołuj się do nich jako `pods.<name>`.

## Podstawowa konfiguracja {#basic-configuration}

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

Narzędzie `kubectl` musi być zainstalowane i uwierzytelnione względem klastra.

## Dokumentacja pól {#reference}

Pola przekazywane przez CLI do adaptera Kubernetes:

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

Wartość `pod` rozpoczynająca się od `-l` jest rozwiązywana do pierwszego poda pasującego do selektora etykiet przed uruchomieniem wywołania exec:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Inne klucze w definicji poda (`selector`, `timeout`, `shell`, limity buforów dla danego celu) są akceptowane przez parser, ale nie są przekazywane do połączenia.

## Jawne nazywanie klastra {#naming-a-cluster-explicitly}

Bez pola `context` cel należy do aktualnie wybranego `kubectl config current-context` — cel nazwany `production` może po cichu uruchomić się na środowisku staging. Cele produkcyjne powinny jawnie nazywać swój klaster:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Zmienne środowiskowe {#environment-variables}

Pole `env` jest stosowane do każdego polecenia wykonywanego na danym celu:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Przykłady {#examples}

### Migracja bazy danych {#database-migration}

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

### Debugowanie konkretnego poda {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Rozwiązywanie problemów {#troubleshooting}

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

Typowe błędy:

- **Nie znaleziono poda** — nazwa poda jest nieaktualna (pody są zastępowane przy każdym wdrożeniu) lub selektor do niczego nie pasuje. Preferuj selektory `-l` zamiast dosłownych nazw podów.
- **Niewłaściwy klaster** — nie ustawiono `context`, a `current-context` wskazuje na inny klaster.
- **Nie znaleziono kontenera** — pod ma kilka kontenerów, a `container:` nie wskazuje żadnego z nich. Wyświetl je za pomocą `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Następne kroki {#next-steps}

- [Cele SSH](./ssh-targets.md) - Konfiguracja hostów zdalnych
- [Cele Docker](./docker-targets.md) - Konfiguracja kontenerów

## Zobacz też {#see-also}

- [Wykonywanie w Kubernetes](../../targets/kubernetes/overview.md) - Adapter Kubernetes i API podów
- [Polecenie in](../../commands/built-in/in.md) - Uruchamianie poleceń w podach
- [Polecenie forward](../../commands/built-in/forward.md) - Przekierowanie portów
- [Polecenie logs](../../commands/built-in/logs.md) - Strumieniowanie logów
