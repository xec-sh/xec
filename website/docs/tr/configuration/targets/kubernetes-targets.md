---
title: "Kubernetes Hedefleri"
description: "Küme yürütmesi için Kubernetes pod hedeflerini yapılandırma"
slug: "/tr/docs/configuration/targets/kubernetes-targets"
locale: "tr"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes Hedefleri {#kubernetes-targets}

Kubernetes hedefleri, komutları `kubectl exec` aracılığıyla pod'ların içinde çalıştırır. Bunları `.xec/config.yaml` içindeki `targets.pods` altında bildirin; `pods.<name>` olarak başvurun.

## Temel Yapılandırma {#basic-configuration}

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

`kubectl` kurulu ve kümeye karşı kimliği doğrulanmış olmalıdır.

## Referans {#reference}

CLI'nin Kubernetes bağdaştırıcısına ilettiği alanlar:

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

`-l` ile başlayan bir `pod` değeri, exec çağrısı çalışmadan önce etiket seçiciyle eşleşen ilk pod'a çözümlenir:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Bir pod girdisinin altındaki diğer anahtarlar (`selector`, `timeout`, `shell`, hedef başına arabellek sınırları) ayrıştırıcı tarafından kabul edilir ancak bağlantıya iletilmez.

## Bir Kümeyi Açıkça Adlandırma {#naming-a-cluster-explicitly}

`context` olmadan bir hedef, o sırada `kubectl config current-context` ne ise ona ait olur — `production` diyen bir hedef sessizce staging ortamına karşı çalışabilir. Üretim hedefleri kümelerini adlandırmalıdır:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Ortam Değişkenleri {#environment-variables}

`env`, hedefte çalıştırılan her komuta uygulanır:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Örnekler {#examples}

### Veritabanı Geçişi {#database-migration}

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

### Belirli Bir Pod'da Hata Ayıklama {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Sorun Giderme {#troubleshooting}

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

Yaygın hatalar:

- **Pod bulunamadı** — pod adı eskimiştir (pod'lar her dağıtımda yenilenir) veya seçici hiçbir şeyle eşleşmez. Sabit pod adları yerine `-l` seçicilerini tercih edin.
- **Yanlış küme** — `context` ayarlanmamıştır ve `current-context` başka bir yeri işaret etmektedir.
- **Kapsayıcı bulunamadı** — pod'un birden fazla kapsayıcısı vardır ve `container:` bunların hiçbirini adlandırmaz. Bunları `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'` ile listeleyin.

## Sonraki Adımlar {#next-steps}

- [SSH Hedefleri](./ssh-targets.md) - Uzak ana bilgisayar yapılandırması
- [Docker Hedefleri](./docker-targets.md) - Kapsayıcı yapılandırması

## Ayrıca Bkz. {#see-also}

- [Kubernetes Yürütme](../../targets/kubernetes/overview.md) - Kubernetes bağdaştırıcısı ve pod API'si
- [in Komutu](../../commands/built-in/in.md) - Pod'larda komut çalıştırma
- [forward Komutu](../../commands/built-in/forward.md) - Bağlantı noktası yönlendirme
- [logs Komutu](../../commands/built-in/logs.md) - Günlük akışı
