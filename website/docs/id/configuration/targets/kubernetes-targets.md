---
title: "Target Kubernetes"
description: "Mengonfigurasi target pod Kubernetes untuk eksekusi klaster"
slug: "/id/docs/configuration/targets/kubernetes-targets"
locale: "id"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Target Kubernetes {#kubernetes-targets}

Target Kubernetes menjalankan perintah di dalam pod melalui `kubectl exec`. Deklarasikan di bawah `targets.pods` dalam `.xec/config.yaml`; rujuk sebagai `pods.<name>`.

## Konfigurasi Dasar {#basic-configuration}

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

`kubectl` harus terinstal dan terautentikasi terhadap klaster.

## Referensi {#reference}

Bidang yang diteruskan CLI ke adapter Kubernetes:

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

Nilai `pod` yang dimulai dengan `-l` akan diselesaikan ke pod pertama yang cocok dengan pemilih label sebelum panggilan exec dijalankan:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Kunci lain di bawah entri pod (`selector`, `timeout`, `shell`, batas buffer per target) diterima oleh pengurai tetapi tidak diteruskan ke koneksi.

## Menamai Klaster Secara Eksplisit {#naming-a-cluster-explicitly}

Tanpa `context`, target termasuk dalam konteks apa pun yang kebetulan menjadi `kubectl config current-context` — target bertuliskan `production` dapat berjalan secara diam-diam terhadap staging. Target produksi harus menyebutkan nama klasternya:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Variabel Lingkungan {#environment-variables}

`env` diterapkan pada setiap perintah yang dijalankan pada target:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Contoh {#examples}

### Migrasi Basis Data {#database-migration}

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

### Men-debug Pod Tertentu {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Pemecahan Masalah {#troubleshooting}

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

Kegagalan umum:

- **Pod tidak ditemukan** — nama pod sudah usang (pod diganti pada setiap deployment) atau pemilih tidak cocok dengan apa pun. Gunakan pemilih `-l` daripada nama pod literal.
- **Klaster salah** — `context` tidak diatur dan `current-context` mengarah ke tempat lain.
- **Kontainer tidak ditemukan** — pod memiliki beberapa kontainer dan `container:` tidak menyebutkan salah satunya. Daftar kontainer dapat dilihat dengan `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Langkah Selanjutnya {#next-steps}

- [Target SSH](./ssh-targets.md) - Konfigurasi host jarak jauh
- [Target Docker](./docker-targets.md) - Konfigurasi kontainer

## Lihat Juga {#see-also}

- [Eksekusi Kubernetes](../../targets/kubernetes/overview.md) - Adapter Kubernetes dan API pod
- [Perintah in](../../commands/built-in/in.md) - Menjalankan perintah di dalam pod
- [Perintah forward](../../commands/built-in/forward.md) - Penerusan port
- [Perintah logs](../../commands/built-in/logs.md) - Pengaliran log
