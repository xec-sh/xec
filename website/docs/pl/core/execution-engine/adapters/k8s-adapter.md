---
title: "Adapter Kubernetes"
description: "Wykonywanie poleceń w podach Kubernetes za pośrednictwem kubectl"
slug: "/pl/docs/core/execution-engine/adapters/k8s-adapter"
locale: "pl"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adapter Kubernetes {#kubernetes-adapter}

Adapter Kubernetes umożliwia wykonywanie poleceń w istniejących podach Kubernetes oraz oferuje przekierowanie portów, dostęp do logów i kopiowanie plików zbudowane na bazie `kubectl`.

## Przegląd {#overview}

Adapter Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) wywołuje `kubectl` w podprocesie i zapewnia:

- **Wykonywanie poleceń w podzie**, w tym w konkretnym kontenerze w podzie wielokontenerowym
- **Przekierowanie portów** do poda
- **Pobieranie i strumieniowanie logów**
- **Kopiowanie plików** do i z poda (przez `kubectl cp`)
- **Kierowanie do przestrzeni nazw i kontekstu**

Nie tworzy, nie łata ani nie usuwa zasobów klastra — żadnych podów, obiektów Job, ConfigMap, Secret czy Namespace. Wszystko tutaj celuje w poda, który już istnieje; utworzenie go wykracza poza ten zakres, tak samo jak adapter SSH nie aprowizuje hosta, z którym się łączy.

## Podstawowe użycie {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` zwraca `K8sExecutionContext` z tym samym łańcuchowym API, które ma każdy inny cel (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` itd.) — krok napisany dla celu K8s działa tak samo jak w przypadku SSH, Dockera czy wykonania lokalnego.

## Konfiguracja poda {#pod-configuration}

### Praca z istniejącymi podami {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` akceptuje również `context` (określający kontekst klastra — bez niego używany jest bieżący wynik `kubectl config current-context`) oraz `kubeconfig` (ścieżkę do konkretnego pliku kubeconfig):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Przestrzeń nazw i kontekst {#namespace-and-context}

Nie ma API do zarządzania przestrzeniami nazw (`createNamespace`, `deleteNamespace` i tym podobne nie istnieją) — `namespace` w celu wybiera wyłącznie przestrzeń nazw, w której `kubectl` szuka wskazanego poda:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Przenoszenie danych między podami {#moving-data-between-pods}

Nie ma dedykowanej metody kopiowania między przestrzeniami nazw; przechwyć wyjście i podstaw je do kolejnego polecenia, tak jak zrobiłbyś to lokalnie:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Przekierowanie portów {#port-forwarding}

Przekierowanie portów jest metodą na obiekcie **poda**, dostępną przez `.pod(name)` — nie istnieje `$.k8s.portForward(...)`; `k8s` jest metodą, a nie przestrzenią nazw, a przekierowanie nie jest udostępniane bezpośrednio na kontekście:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` udostępnia `.localPort`, `.remotePort`, `.isOpen` oraz `.close()`. Aby przekierować więcej niż jeden port w tym samym podzie, otwórz kolejne przekierowania — nie ma wariantu zbiorczego ani wieloportowego.

## Logi {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Strumieniowanie logów {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Logi z wielu podów {#logs-across-several-pods}

Nie ma wywołania agregującego logi na podstawie etykiet. Wylistuj pasujące pody bezpośrednio przez `kubectl`, a następnie odczytaj każdy z nich:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

Istnieją również `KubernetesAdapter.getPodFromSelector(selector, namespace?)` oraz `.isPodReady(pod, namespace?)`, które realizują jednopolową wersję tego mechanizmu (pierwsze dopasowanie dla selektora etykiet oraz sprawdzenie gotowości), dostępną przez `($.getAdapter('kubernetes'))` po rzutowaniu na `KubernetesAdapter`, ale przy pracy z więcej niż jednym podem prostsze jest użycie `kubectl get pods`.

## Operacje na plikach {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Nie ma opcji kompresji — `copyTo`/`copyFrom` uruchamiają `kubectl cp` dokładnie tak, jak działa ono w wierszu poleceń. Są to wywołania natywne dla poda; jednolity interfejs międzycelowy wywołuje to samo `kubectl cp` przez `$.k8s(pod).transfer.upload(local, remote)` i `.download(remote, local)`, które przekazują przestrzeń nazw, kontener oraz kontekst klastra celu. Jedynie gramatyka URL metody `$.transfer.copy()` nie obsługuje Kubernetesa — obsługuje ona wyłącznie ścieżki lokalne/SSH/Docker.

## Pody wielokontenerowe {#multi-container-pods}

Kontener poboczny (sidecar) — proxy sieci usługowej takie jak Istio, agent logów czy dowolny inny kontener działający obok głównego kontenera w tym samym podzie — jest osiągany tak samo jak każdy inny kontener: podaj jego nazwę jawnie.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Nie ma dedykowanego wywołania „wylistuj kontenery w tym podzie” — odczytaj je bezpośrednio z `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Obsługa błędów {#error-handling}

Niepowodzenia rzucają `KubernetesError` lub `CommandError`, oba dziedziczące po `ExecutionError`, z polem `kind` pozwalającym rozróżniać przypadki zamiast konkretnego kodu błędu:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Szczegóły implementacji {#implementation-details}

Adapter Kubernetes jest zaimplementowany w:
- `packages/core/src/adapters/kubernetes/index.ts` — główny adapter, wywołania `kubectl`, przekierowanie portów, strumieniowanie logów, kopiowanie plików
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, płynny interfejs pokazywany na całej tej stronie
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — parsowanie celów i funkcje pomocnicze

## Zobacz także {#see-also}

- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Docker](/pl/docs/core/execution-engine/adapters/docker-adapter)
- [Strumieniowanie](/pl/docs/core/execution-engine/features/streaming)
