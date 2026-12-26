---
sidebar_position: 1
title: "Przegląd celów"
description: "Jedno API wykonawcze dla lokalnych powłok, hostów SSH, kontenerów Docker i podów Kubernetes"
slug: "/pl/docs/targets/overview"
locale: "pl"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Przegląd celów {#targets-overview}

Cel (target) to miejsce, w którym uruchamiane jest polecenie. Xec dostarcza cztery wbudowane cele: maszynę lokalną, hosty SSH, kontenery Docker oraz pody Kubernetes. Wszystkie cztery kryją się za tym samym API opartym na literałach szablonowych, dzięki czemu kod uruchamiający polecenie nie zmienia się, gdy zmienia się miejsce jego wykonania.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Każdy cel jest zaimplementowany jako adapter w `@xec-sh/core`. Adaptery są ładowane leniwie — skrypt, który nigdy nie dotyka Kubernetes, nigdy nie ponosi kosztu ładowania adaptera Kubernetes.

## Cztery cele {#the-four-targets}

### [Lokalny](./local/overview.md) {#local}

Domyślny cel. Polecenia działają na maszynie wykonującej skrypt za pośrednictwem wspólnego API `node:child_process` w Node, Bun oraz Deno — bez wymaganej konfiguracji. Ta sekcja obejmuje [wybór powłoki](./local/shell-config.md) oraz [rozwiązywanie problemów](./local/troubleshooting.md) podczas wykonania lokalnego.

### [SSH](./ssh/overview.md) {#ssh}

Polecenia działają na zdalnych hostach poprzez pule połączeń zarządzane przez `@xec-sh/ssh`. Ta sekcja obejmuje [konfigurację połączenia](./ssh/connection-config.md), [uwierzytelnianie](./ssh/authentication.md), [sudo i bezpieczeństwo](./ssh/sudo-security.md), [tunelowanie](./ssh/tunneling.md) oraz [operacje wsadowe](./ssh/batch-operations.md) na wielu hostach.

### [Docker](./docker/overview.md) {#docker}

Polecenia działają wewnątrz kontenerów poprzez wywoływanie lokalnego CLI `docker` — zarówno przez `exec` w działającym kontenerze, jak i efemeryczne `run` z obrazu. Ta sekcja obejmuje [API cyklu życia kontenerów](./docker/container-lifecycle.md), [integrację z Compose](./docker/compose-integration.md), [wolumeny](./docker/volume-management.md) oraz [sieć](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Polecenia działają wewnątrz podów poprzez `kubectl exec`, z adresowaniem przestrzeni nazw, kontenera oraz kontekstu kubeconfig. Ta sekcja obejmuje [wykonywanie poleceń w podach](./kubernetes/pod-execution.md), [pody wielokontenerowe](./kubernetes/multi-container.md), [przekazywanie portów](./kubernetes/port-forwarding.md), [strumieniowanie logów](./kubernetes/log-streaming.md) oraz [operacje na plikach](./kubernetes/file-operations.md).

## Co pozostaje takie samo w różnych celach {#what-stays-the-same-across-targets}

Każdy cel zwraca ten sam obiekt `ExecutionResult` — `stdout`, `stderr`, `exitCode` oraz `ok` — i w razie niepowodzenia rzuca wyjątek w taki sam sposób, chyba że jawnie z tego zrezygnujesz:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Każdy kontekst celu akceptuje tę samą łańcuchową konfigurację przed uruchomieniem polecenia:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Wartości interpolowane do szablonu są bezpiecznie cytowane (escapowane) dla powłoki danego celu w każdym adapterze. `$.transfer.copy` przenosi pliki między celami lokalnymi, SSH oraz Docker (Kubernetes ma własne [operacje na plikach](./kubernetes/file-operations.md) zbudowane w oparciu o `kubectl cp`). Ponieważ powierzchnia API jest jednolita, funkcja przyjmująca silnik działa bez zmian na każdym z czterech celów — przewodnik [Praca w wielu środowiskach](../guides/infrastructure/multi-environment.md) opiera się właśnie na tym, omawiając wdrożenia na wielu hostach, ponawianie prób i potoki międzycelowe.

## Cele w CLI {#targets-in-the-cli}

Skrypty wybierają cel w kodzie, jak powyżej. CLI wybiera cel z pliku `.xec/config.yaml`, gdzie nazwane cele przechowują szczegóły połączenia:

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

[Konfiguracja celów](../configuration/targets/overview.md) opisuje pełny schemat YAML dla każdego typu celu.
