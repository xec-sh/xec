---
title: "SSH Adaptörü"
description: "Xec SSH API'si, sahiplik kuralları ve eksiksiz kullanım kılavuzlarına bağlantılar."
slug: "/tr/docs/core/execution-engine/adapters/ssh-adapter"
locale: "tr"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH Adaptörü {#ssh-adapter}

Komutlar, dosya aktarımı ve tüneller için bir SSH hedefi kullanın. Adaptör komut oluşturma, çıktı teslimi ve çalıştırma sonuçlarının sahibidir; @xec-sh/ssh ise ana bilgisayar güveni, havuzlanmış bağlantılar ve kanal yaşam sürelerinin sahibidir. Yayımlanan 0.13.0 sınırı, yinelenen düşük seviyeli mekanizmaları Core'dan kaldırır.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Sahiplik ve sonuç |
| --- | --- |
| `$.ssh(target)` | Çağrılabilir hedef bağlamı; yapılandırma yöntemleri hedefi ve SSH yardımcılarını korur. |
| `uploadFile`, `downloadFile` | İptal, hareketsizlik sınırları ve tutulan bir havuz kirası (pool lease) ile SFTP aktarımı. |
| `uploadDirectory`, `downloadDirectory` | Gizli dosyalar ve boş dizinler dahil sınırlı eşzamanlı kopyalar; eksik aktarımları reddeder. |
| `tunnel`, `reverseTunnel` | Açık hedef, kapatma onayı, `closed` sözü (promise) ve tutulan bağlantı kirası. |
| `@xec-sh/ssh` içinden `SSHClient` | Kanallar, SFTP, özel kimlik doğrulama, alt sistemler ve yönlendirme için gelişmiş istemci. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Genel Xec sözleşmeleri; ek aktarım tipi bağımlılığı yoktur. |

Kesintiye uğrayan bir komutun sonucu belirsiz olabilir. Xec bu durumu raporlar ve komutu otomatik olarak yeniden yürütmez. Bir aktarım kısmi bir hedef bırakabilir. Kurtarma tasarlamadan önce [Güvenilirlik ve sahiplik](../../../targets/ssh/reliability.md) sayfasına bakın.

- [Hedef genel bakış](../../../targets/ssh/overview.md): komutlar, dosya işlemleri ve olaylar.
- [Bağlantı yapılandırması](../../../targets/ssh/connection-config.md): havuz yaşam süresi ve zaman aşımları.
- [Kimlik doğrulama](../../../targets/ssh/authentication.md): anahtarlar, ajanlar ve ana bilgisayar doğrulaması.
- [Etkileşimli kabuklar](../../../targets/ssh/interactive-shell.md): PTY, yeniden boyutlandırma ve iptal.
- [Tüneller](../../../targets/ssh/tunneling.md): yerel ve ters yönlendirme.
- [Toplu işlemler](../../../targets/ssh/batch-operations.md): çoklu hedefler ve eşzamanlılık.
- [Sudo güvenliği](../../../targets/ssh/sudo-security.md): yetki yükseltme ve kimlik bilgisi teslimi.
