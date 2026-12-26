---
sidebar_position: 1
title: "Hedeflere Genel Bakış"
description: "Yerel kabuklar, SSH konakları, Docker konteynerleri ve Kubernetes pod'ları genelinde tek bir yürütme API'si"
slug: "/tr/docs/targets/overview"
locale: "tr"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Hedeflere Genel Bakış {#targets-overview}

Hedef, bir komutun çalıştığı yerdir. Xec dört hedefle birlikte gelir: yerel makine, SSH konakları, Docker konteynerleri ve Kubernetes pod'ları. Dördü de aynı şablon değişmezi API'sinin arkasında yer alır; böylece bir komutu çalıştıran kod, çalıştığı yer değiştiğinde değişmez.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Her hedef, `@xec-sh/core` içinde bir bağdaştırıcı olarak uygulanır. Bağdaştırıcılar tembel (lazy) olarak yüklenir — Kubernetes'e hiç dokunmayan bir betik, Kubernetes bağdaştırıcısının maliyetini hiçbir zaman ödemez.

## Dört hedef {#the-four-targets}

### [Yerel](./local/overview.md) {#local}

Varsayılan hedeftir. Komutlar, Node, Bun ve Deno üzerinde paylaşılan `node:child_process` API'si aracılığıyla betiği yürüten makinede çalışır — yapılandırma gerekmez. Bu bölüm, yerel yürütmenin [kabuk seçimini](./local/shell-config.md) ve [sorun gidermesini](./local/troubleshooting.md) kapsar.

### [SSH](./ssh/overview.md) {#ssh}

Komutlar, `@xec-sh/ssh` tarafından sahip olunan havuzlanmış bağlantılar üzerinden uzak konaklarda çalışır. Bu bölüm [bağlantı yapılandırmasını](./ssh/connection-config.md), [kimlik doğrulamayı](./ssh/authentication.md), [sudo ve güvenliği](./ssh/sudo-security.md), [tünellemeyi](./ssh/tunneling.md) ve birçok konakta [toplu işlemleri](./ssh/batch-operations.md) kapsar.

### [Docker](./docker/overview.md) {#docker}

Komutlar, yerel `docker` CLI'nize kabuk çağrısı yaparak konteynerlerin içinde çalışır — çalışan bir konteynerde `exec` veya bir görüntüden geçici bir `run`. Bu bölüm [konteyner yaşam döngüsü API'sini](./docker/container-lifecycle.md), [Compose entegrasyonunu](./docker/compose-integration.md), [birimleri](./docker/volume-management.md) ve [ağ yapılandırmasını](./docker/networking.md) kapsar.

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Komutlar, ad alanı, konteyner ve kubeconfig bağlamı hedeflemesiyle `kubectl exec` aracılığıyla pod'ların içinde çalışır. Bu bölüm [pod yürütmeyi](./kubernetes/pod-execution.md), [çoklu konteyner pod'larını](./kubernetes/multi-container.md), [port yönlendirmeyi](./kubernetes/port-forwarding.md), [günlük akışını](./kubernetes/log-streaming.md) ve [dosya işlemlerini](./kubernetes/file-operations.md) kapsar.

## Hedefler arasında aynı kalanlar {#what-stays-the-same-across-targets}

Her hedef aynı `ExecutionResult` sonucunu döndürür — `stdout`, `stderr`, `exitCode` ve `ok` — ve siz vazgeçmediğiniz sürece hata durumunda aynı şekilde hata fırlatır:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Her hedef bağlamı, komut çalışmadan önce aynı zincirlenebilir yapılandırmayı kabul eder:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Şablona enterpole edilen değerler, her bağdaştırıcıda hedefin kabuğu için kaçışlanır. `$.transfer.copy` dosyaları yerel, SSH ve Docker hedefleri arasında taşır (Kubernetes'in `kubectl cp` üzerine kurulu kendi [dosya işlemleri](./kubernetes/file-operations.md) vardır). Yüzey tekdüze olduğu için, bir motor alan fonksiyon dördünden herhangi birine karşı değişmeden çalışır — [Ortamlar arasında çalışma](../guides/infrastructure/multi-environment.md) tam da bunun üzerine inşa edilerek çok konaklı dağıtımları, yeniden denemeleri ve hedefler arası ardışık düzenleri kapsar.

## CLI'da hedefler {#targets-in-the-cli}

Betikler yukarıdaki gibi kodda bir hedef seçer. CLI ise hedefi, adlandırılmış hedeflerin bağlantı ayrıntılarını taşıdığı `.xec/config.yaml` dosyasından seçer:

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

[Hedefler Yapılandırması](../configuration/targets/overview.md) her hedef türü için tam YAML şemasını belgeler.
